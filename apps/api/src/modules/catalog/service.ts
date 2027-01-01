import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client.js";
import {
  catalogCommand,
  catalogPage,
  catalogReceipt,
  catalogQuery,
} from "@build-control/contracts/access";
import {
  projectDirector,
  projectViewer,
  type Identity,
} from "../access/service.js";
import {
  executeCommand,
  checkVersion,
  CommandError,
} from "../../common/command.js";
import { isPiece } from "./quantity.js";
import { adoptItem } from "./library-service.js";
import { byCode } from "./library/index.js";

function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function missing(): never {
  throw new CommandError(404, "TARGET_UNAVAILABLE");
}
export async function readCatalog(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
) {
  const parsed = catalogQuery.safeParse(input);
  if (!parsed.success) invalid();
  const { tenantId: t, after, pageSize = 100 } = parsed.data;
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, identity, t)).director)
        throw new CommandError(403, "FORBIDDEN");
      const categories =
        await tx.$queryRaw`SELECT id,name FROM catalog_category WHERE tenant_id=${t}::uuid ORDER BY name,id`;
      const units = await tx.$queryRaw<
        { id: string; symbol: string; scale: number }[]
      >`SELECT id,symbol,scale FROM catalog_measurement_unit WHERE tenant_id=${t}::uuid ORDER BY symbol,id`;
      const rows = await tx.$queryRaw<
        {
          id: string;
          sourceCode: string | null;
          ru: string | null;
          ky: string | null;
        }[]
      >`SELECT m.id,name,category_id AS "categoryId",unit_id AS "unitId",usage_type AS "usageType",tracking_mode AS "trackingMode",active,m.version,source_code AS "sourceCode",e.payload->>'label' AS ru,e.payload->>'labelKy' AS ky
      FROM catalog_material m LEFT JOIN catalog_event e ON e.tenant_id=m.tenant_id AND e.target_id=m.id AND e.version=1 AND e.kind='CREATE'
      WHERE m.tenant_id=${t}::uuid AND (${after ?? null}::uuid IS NULL OR m.id>${after ?? null}::uuid) ORDER BY m.id LIMIT ${pageSize + 1}`;
      return catalogPage.parse({
        categories,
        units: units.map((u) => (isPiece(u.symbol) ? { ...u, scale: 0 } : u)),
        materials: rows.slice(0, pageSize).map(({ ru, ky, ...row }) => {
          const names = row.sourceCode
            ? byCode.get(row.sourceCode)?.names
            : undefined;
          return {
            ...row,
            aliases: [names?.ru ?? ru, names?.ky ?? ky].filter(Boolean),
          };
        }),
        next: rows.length > pageSize ? rows[pageSize - 1]?.id : null,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export async function writeCatalog(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = catalogCommand.safeParse(input);
  if (!parsed.success) invalid();
  const data = parsed.data;
  const { tenantId: t, commandKey, kind } = data;
  const id = "id" in data ? data.id : randomUUID();
  return executeCommand(db, {
    tenantId: t,
    actorId: identity.actorId,
    commandKey,
    scopeId: id,
    operation: "catalog.write",
    correlationId,
    payload: data,
    parseResult: (v) => catalogReceipt.parse(v),
    authorize: async (tx) => {
      await projectDirector(tx, identity, t, null);
      return "DIR";
    },
    apply: async (tx) => {
      if (data.kind === "ADOPT") return adoptItem(tx, id, data);
      let version = 1;
      if ("categoryId" in data) {
        const [category] = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM catalog_category WHERE tenant_id=${t}::uuid AND id=${data.categoryId}::uuid`;
        if (!category) missing();
      }
      if (data.kind === "CATEGORY") {
        const n =
          await tx.$executeRaw`INSERT INTO catalog_category(tenant_id,id,name) VALUES(${t}::uuid,${id}::uuid,${data.name}) ON CONFLICT DO NOTHING`;
        if (!n) invalid();
      } else if (data.kind === "UNIT") {
        if (isPiece(data.symbol) && data.scale !== 0) invalid();
        const n =
          await tx.$executeRaw`INSERT INTO catalog_measurement_unit(tenant_id,id,symbol,scale) VALUES(${t}::uuid,${id}::uuid,${data.symbol},${data.scale}::smallint) ON CONFLICT DO NOTHING`;
        if (!n) invalid();
      } else if (data.kind === "CREATE") {
        const n =
          await tx.$executeRaw`INSERT INTO catalog_material(tenant_id,id,name,category_id,unit_id,usage_type,tracking_mode)
SELECT tenant_id,${id}::uuid,${data.name},${data.categoryId}::uuid,id,${data.usageType},${data.trackingMode}
FROM catalog_measurement_unit WHERE tenant_id=${t}::uuid AND id=${data.unitId}::uuid`;
        if (!n) missing();
      } else {
        const [old] = await tx.$queryRaw<
          { version: number; active: boolean }[]
        >`SELECT version,active FROM catalog_material WHERE tenant_id=${t}::uuid AND id=${id}::uuid FOR UPDATE`;
        if (!old) missing();
        checkVersion(old.version, data.expectedVersion);
        version = old.version + 1;
        if (data.kind === "EDIT") {
          if (!old.active) invalid();
          await tx.$executeRaw`UPDATE catalog_material SET name=${data.name},category_id=${data.categoryId}::uuid,version=version+1 WHERE tenant_id=${t}::uuid AND id=${id}::uuid`;
        } else {
          if (old.active === data.active) invalid();
          if (!data.active) {
            const [ref] = await tx.$queryRaw<
              { kind: string }[]
            >`SELECT kind FROM catalog_material_reference WHERE tenant_id=${t}::uuid AND material_id=${id}::uuid
            UNION ALL SELECT 'REPLENISHMENT' FROM replenishment_pending WHERE tenant_id=${t}::uuid AND material_id=${id}::uuid LIMIT 1`;
            if (ref) throw new CommandError(409, "NODE_IN_USE");
          }
          await tx.$executeRaw`UPDATE catalog_material SET active=${data.active},version=version+1 WHERE tenant_id=${t}::uuid AND id=${id}::uuid`;
        }
      }
      const factId = randomUUID();
      await tx.$executeRaw`INSERT INTO catalog_event(tenant_id,id,target_id,version,kind,payload) VALUES(${t}::uuid,${factId}::uuid,${id}::uuid,${version},${kind},${JSON.stringify(data)}::jsonb)`;
      return { factId, result: { id, version } };
    },
  });
}
