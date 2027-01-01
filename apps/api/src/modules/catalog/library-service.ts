import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  libraryPage,
  libraryQuery,
  type catalogCommand,
} from "@build-control/contracts/access";
import { CommandError } from "../../common/command.js";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { projectViewer, type Identity } from "../access/service.js";
import {
  items,
  byCode,
  sections,
  filterLibrary,
  edition,
  normalizeLabel,
} from "./library/index.js";
import { units } from "./library/model.js";
import { isPiece } from "./quantity.js";

type Tx = Prisma.TransactionClient;
type Adopt = Extract<z.infer<typeof catalogCommand>, { kind: "ADOPT" }>;
const limit = 20;
const symbolKey = (s: string) =>
  isPiece(s.trim()) ? "шт" : normalizeLabel(s).replace(/\.$/, "");
function existingUnits(tx: Tx, t: string) {
  return tx.$queryRaw<
    { id: string; symbol: string; scale: number }[]
  >`SELECT id,symbol,scale FROM catalog_measurement_unit WHERE tenant_id=${t}::uuid ORDER BY symbol,id`;
}

export async function readLibrary(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
) {
  const parsed = libraryQuery.safeParse(input);
  if (!parsed.success) throw new CommandError(422, "INVALID_REQUEST");
  const { tenantId: t, language, after } = parsed.data;
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, identity, t)).director)
        throw new CommandError(403, "FORBIDDEN");
      const rows = filterLibrary(parsed.data);
      const offset = after ? rows.findIndex((r) => r.code === after) + 1 : 0;
      if (after && !offset) throw new CommandError(422, "INVALID_REQUEST");
      const page = rows.slice(offset, offset + limit);
      const existing = await tx.$queryRaw<
        { source_code: string }[]
      >`SELECT source_code FROM catalog_material
   WHERE tenant_id=${t}::uuid AND source_code=ANY(${page.map((row) => row.code)}::text[])`;
      const used = new Set(existing.map((r) => r.source_code));
      const known = new Set(
        (await existingUnits(tx, t)).map((u) => symbolKey(u.symbol)),
      );
      function describe(unit: (typeof units)[keyof typeof units]) {
        return { name: unit[language], symbol: unit.symbol, scale: unit.scale };
      }
      return libraryPage.parse({
        edition,
        total: rows.length,
        size: items.length,
        categories: sections.map((s) => ({
          name: s[language],
          code: s.code,
          kind: s.kind,
          count: s.items.reduce(
            (n, f) => n + (f[4]?.split(" ").length ?? 1),
            0,
          ),
        })),
        units: Object.values(units).map((unit) => ({
          ...describe(unit),
          present: known.has(symbolKey(unit.symbol)),
        })),
        items: page.map((row) => ({
          code: row.code,
          name: row.names[language],
          category: row.section.code,
          unit: describe(row.unit),
          usageType: row.usageType,
          trackingMode: row.trackingMode,
          present: used.has(row.code),
        })),
        next: offset + limit < rows.length ? page.at(-1)?.code : null,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}

function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}

// Called under the existing director/tenant lock in the catalog command.
// Never overwrite archived, edited or independently created cards.
export async function adoptItem(tx: Tx, id: string, data: Adopt) {
  const { tenantId: t, code, language } = data;
  if (data.edition !== edition) conflict();
  const row = byCode.get(code);
  if (!row) throw new CommandError(422, "INVALID_REQUEST");
  const { names, section, unit, usageType, trackingMode } = row;
  const [duplicate] = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM catalog_material
   WHERE tenant_id=${t}::uuid AND (source_code=${code} OR lower(btrim(name)) IN (lower(${names.ru}),lower(${names.ky}))) LIMIT 1`;
  if (duplicate) conflict();
  const equivalents = (await existingUnits(tx, t)).filter(
    (u) => symbolKey(u.symbol) === symbolKey(unit.symbol),
  );
  // A work plan can use fractional "шт" alongside an integral "шт." for stock.
  // Reuse only the single compatible unit, without changing either definition.
  const matches = equivalents.filter((u) => u.scale === unit.scale);
  if (equivalents.length && matches.length !== 1) conflict();
  const categories = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM catalog_category WHERE tenant_id=${t}::uuid
    AND lower(btrim(name)) IN (lower(${section.ru}),lower(${section.ky}))`;
  if (categories.length > 1) conflict();
  const categoryId = categories[0]?.id ?? randomUUID();
  const unitId = matches[0]?.id ?? randomUUID();
  async function record(
    target: string,
    kind: "UNIT" | "CATEGORY" | "CREATE",
    value: object,
  ) {
    const factId = randomUUID();
    const payload = { ...data, kind, ...value };
    await tx.$executeRaw`INSERT INTO catalog_event(tenant_id,id,target_id,version,kind,payload)
   VALUES(${t}::uuid,${factId}::uuid,${target}::uuid,1,${kind},${JSON.stringify(payload)}::jsonb)`;
    return factId;
  }
  if (!matches.length) {
    const { symbol, scale } = unit;
    const n =
      await tx.$executeRaw`INSERT INTO catalog_measurement_unit(tenant_id,id,symbol,scale)
     VALUES(${t}::uuid,${unitId}::uuid,${symbol},${scale}::smallint) ON CONFLICT DO NOTHING`;
    if (!n) conflict();
    await record(unitId, "UNIT", { symbol, scale });
  }
  if (!categories.length) {
    const name = section[language];
    const n =
      await tx.$executeRaw`INSERT INTO catalog_category(tenant_id,id,name)
     VALUES(${t}::uuid,${categoryId}::uuid,${name}) ON CONFLICT DO NOTHING`;
    if (!n) conflict();
    await record(categoryId, "CATEGORY", { name });
  }
  const name = names[language];
  const added =
    await tx.$executeRaw`INSERT INTO catalog_material(tenant_id,id,name,category_id,unit_id,usage_type,tracking_mode,source_code)
 VALUES(${t}::uuid,${id}::uuid,${name},${categoryId}::uuid,${unitId}::uuid,${usageType},${trackingMode},${code}) ON CONFLICT DO NOTHING`;
  if (!added) conflict();
  const factId = await record(id, "CREATE", {
    name,
    categoryId,
    unitId,
    usageType,
    trackingMode,
  });
  return { factId, result: { id, version: 1 } };
}
