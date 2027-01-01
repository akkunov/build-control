import type { z } from "zod";
import {
  workLibraryQuery,
  workLibraryPage,
  type planCommand,
} from "@build-control/contracts/access";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { CommandError } from "../../common/command.js";
import { projectViewer, type Identity } from "../access/service.js";
import {
  existingUnits,
  workUnit,
  createWorkUnit,
} from "../catalog/library-units.js";
import {
  groups,
  works,
  edition,
  filterWorks,
  byCode,
} from "./work-library/index.js";

type Tx = Prisma.TransactionClient;
type Adopt = Extract<z.infer<typeof planCommand>, { kind: "ADOPT_WORK" }>;
type Template = (typeof works)[number];
const limit = 20;
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}

// Use the registry's database normalization, including uncoded legacy records.
// Compare both translations, as old cards could use either in the only label.
async function collisions(tx: Tx, t: string, rows: readonly Template[]) {
  const keys = rows.map(({ code, label, labelKy }) => ({
    code,
    ru: label,
    ky: labelKy,
  }));
  const hits = await tx.$queryRaw<{ code: string; known: boolean | null }[]>`
    SELECT k.code,bool_or(w.active) FILTER(WHERE work_key(w.code)=work_key(k.code)) AS known
    FROM jsonb_to_recordset(${JSON.stringify(keys)}::jsonb) AS k(code text,ru text,ky text)
    JOIN project_work_type w ON w.tenant_id=${t}::uuid AND (
       work_key(w.code)=work_key(k.code)
       OR work_key(w.label) IN (work_key(k.ru),work_key(k.ky))
       OR work_key(w.label_ky) IN (work_key(k.ru),work_key(k.ky)))
    GROUP BY k.code`;
  return new Map(hits.map((h) => [h.code, h.known]));
}

export async function readWorkLibrary(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
) {
  const parsed = workLibraryQuery.safeParse(input);
  if (!parsed.success) return invalid();
  const { tenantId: t, projectId: p, language, category, after } = parsed.data;
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, identity, t)).director)
        throw new CommandError(403, "FORBIDDEN");
      const [allowed] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${p}::uuid AND status IN ('DRAFT','ACTIVE')`;
      if (!allowed) throw new CommandError(404, "TARGET_UNAVAILABLE");
      if (category && !groups.some((g) => g.code === category)) invalid();
      const rows = filterWorks(parsed.data);
      const offset = after ? rows.findIndex((r) => r.code === after) + 1 : 0;
      if (after && !offset) invalid();
      const page = rows.slice(offset, offset + limit);
      const present = await collisions(tx, t, page);
      const units = await existingUnits(tx, t);
      return workLibraryPage.parse({
        edition,
        size: works.length,
        total: rows.length,
        categories: groups.map((g) => ({
          code: g.code,
          name: g[language],
          count: g.rows.length,
        })),
        items: page.map(({ code, label, labelKy, group, unit }) => {
          const { unitId, symbol, scale, conflict } = workUnit(unit, units);
          const known = present.get(code);
          return {
            code,
            label,
            labelKy,
            category: group[language],
            unitId,
            symbol,
            scale,
            state:
              known === true
                ? "EXISTS"
                : known === false
                  ? "INACTIVE"
                  : known === null
                    ? "CONFLICT"
                    : conflict
                      ? "UNIT_CONFLICT"
                      : "AVAILABLE",
          };
        }),
        next: offset + limit < rows.length ? page.at(-1)?.code : null,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}

// The caller has already locked the tenant and authorized a live director.
// Reuse the usual WORK insertion, version history, audit and outbox transaction.
export async function resolveWork(
  tx: Tx,
  data: Adopt,
): Promise<Extract<z.infer<typeof planCommand>, { kind: "WORK" }>> {
  const { code, tenantId, language, projectId, commandKey } = data;
  if (data.edition !== edition) conflict();
  const row = byCode.get(code);
  if (!row) return invalid();
  if ((await collisions(tx, tenantId, [row])).has(code)) conflict();
  const unit = workUnit(row.unit, await existingUnits(tx, tenantId));
  if (unit.conflict || unit.unitId !== data.expectedUnitId) conflict();
  const unitId = unit.unitId ?? (await createWorkUnit(tx, data, row.unit));
  return {
    kind: "WORK",
    tenantId,
    projectId,
    commandKey,
    code,
    unitId,
    label: row.label,
    labelKy: row.labelKy,
    category: row.group[language],
  };
}
