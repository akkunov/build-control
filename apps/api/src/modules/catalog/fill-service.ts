import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import {
  fillCommand,
  fillQuery,
  fillReceipt,
} from "@build-control/contracts/access";
import {
  projectDirector,
  projectViewer,
  type Identity,
} from "../access/service.js";
import { CommandError, executeCommand } from "../../common/command.js";
import {
  existingWorkTypes,
  insertWorkTypes,
  requireWorkProject,
} from "../projects/work-import.js";
import { existingUnits } from "./library-units.js";
import {
  fingerprint,
  planFill,
  type Request,
  type Existing,
  type Addition,
} from "./fill.js";

type Tx = Prisma.TransactionClient;
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}

async function compare(tx: Tx, data: Request) {
  const t = data.tenantId;
  const work = data.target.kind === "WORKS";
  const units = await existingUnits(tx, t);
  const categories = work
    ? []
    : await tx.$queryRaw<
        Existing["categories"]
      >`SELECT id,name FROM catalog_category WHERE tenant_id=${t}::uuid ORDER BY id`;
  const entries = work
    ? await existingWorkTypes(tx, t)
    : await tx.$queryRaw<Existing["entries"]>`
 SELECT m.id,source_code AS code,name AS label,e.payload->>'labelKy' AS "labelKy",e.payload->>'label' AS original,active,m.version
 FROM catalog_material m LEFT JOIN catalog_event e ON e.tenant_id=m.tenant_id AND e.target_id=m.id AND e.version=1 AND e.kind='CREATE'
 WHERE m.tenant_id=${t}::uuid ORDER BY m.id`;
  return planFill(data, { units, categories, entries }) ?? invalid();
}
export async function previewFill(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
) {
  const parsed = fillQuery.safeParse(input);
  if (!parsed.success) invalid();
  const { tenantId: t, target } = parsed.data;
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, identity, t)).director)
        throw new CommandError(403, "FORBIDDEN");
      if (target.kind === "WORKS")
        await requireWorkProject(tx, t, target.projectId, false);
      return (await compare(tx, parsed.data)).preview;
    },
    { isolationLevel: "RepeatableRead" },
  );
}

function prepare(data: Request, additions: readonly Addition[]) {
  const units = new Map<
    string,
    { id: string; symbol: string; scale: number }
  >();
  const categories = new Map<string, { id: string; name: string }>();
  const rows = additions.map(({ row, unitId, categoryId }) => {
    const {
      symbol,
      scale,
      category,
      code,
      label,
      labelKy,
      usageType,
      trackingMode,
    } = row;
    if (scale === null) invalid();
    if (!unitId) {
      const unit = units.get(symbol) ?? { id: randomUUID(), symbol, scale };
      units.set(symbol, unit);
      unitId = unit.id;
    }
    if (!categoryId && data.target.kind === "MATERIALS") {
      const group = categories.get(category) ?? {
        id: randomUUID(),
        name: category,
      };
      categories.set(category, group);
      categoryId = group.id;
    }
    const name = data.language === "ky" && labelKy ? labelKy : label;
    return {
      id: randomUUID(),
      factId: randomUUID(),
      unitId,
      categoryId,
      name,
      code,
      label,
      labelKy,
      category,
      usageType,
      trackingMode,
    };
  });
  return {
    units: [...units.values()],
    categories: [...categories.values()],
    rows,
  };
}

type Batch = ReturnType<typeof prepare>;
async function insertReferences(
  tx: Tx,
  t: string,
  importId: string,
  { units, categories }: Batch,
) {
  if (units.length) {
    const n = await tx.$executeRaw`
  WITH created AS (
    INSERT INTO catalog_measurement_unit(tenant_id,id,symbol,scale)
    SELECT ${t}::uuid,id,symbol,scale FROM jsonb_to_recordset(${JSON.stringify(units)}::jsonb) AS u(id uuid,symbol text,scale smallint)
    ON CONFLICT DO NOTHING RETURNING *
  ) INSERT INTO catalog_event(tenant_id,id,target_id,version,kind,payload)
    SELECT tenant_id,gen_random_uuid(),id,1,'UNIT',to_jsonb(c)||jsonb_build_object('importId',${importId}::uuid) FROM created c`;
    if (n !== units.length) conflict();
  }
  if (categories.length) {
    const n = await tx.$executeRaw`
  WITH created AS (
    INSERT INTO catalog_category(tenant_id,id,name)
    SELECT ${t}::uuid,id,name FROM jsonb_to_recordset(${JSON.stringify(categories)}::jsonb) AS g(id uuid,name text)
    ON CONFLICT DO NOTHING RETURNING *
  ) INSERT INTO catalog_event(tenant_id,id,target_id,version,kind,payload)
    SELECT tenant_id,gen_random_uuid(),id,1,'CATEGORY',to_jsonb(c)||jsonb_build_object('importId',${importId}::uuid) FROM created c`;
    if (n !== categories.length) conflict();
  }
}

async function insertMaterials(
  tx: Tx,
  t: string,
  importId: string,
  rows: Batch["rows"],
) {
  const n = await tx.$executeRaw`
 WITH incoming AS MATERIALIZED (
   SELECT * FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS r(id uuid,"factId" uuid,"categoryId" uuid,"unitId" uuid,name text,"usageType" text,"trackingMode" text,code text,label text,"labelKy" text)
 ), created AS (
   INSERT INTO catalog_material(tenant_id,id,name,category_id,unit_id,usage_type,tracking_mode,source_code)
   SELECT ${t}::uuid,id,name,"categoryId","unitId","usageType","trackingMode",code FROM incoming ON CONFLICT DO NOTHING RETURNING id
 ) INSERT INTO catalog_event(tenant_id,id,target_id,version,kind,payload)
 SELECT ${t}::uuid,r."factId",c.id,1,'CREATE',to_jsonb(r)||jsonb_build_object('importId',${importId}::uuid)
 FROM created c JOIN incoming r USING(id)`;
  if (n !== rows.length) conflict();
}

export async function applyFill(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = fillCommand.safeParse(input);
  if (!parsed.success) invalid();
  const { commandKey, digest, ...data } = parsed.data;
  const { tenantId: t, target } = data;
  const work = target.kind === "WORKS";
  return executeCommand(db, {
    tenantId: t,
    actorId: identity.actorId,
    commandKey,
    correlationId,
    scopeId: work ? target.projectId : t,
    operation: work ? "plans.write" : "catalog.write",
    payload: { kind: "FILL", request: fingerprint(data), digest },
    parseResult: (v) => fillReceipt.parse(v),
    authorize: async (tx) => {
      await projectDirector(tx, identity, t, null);
      if (work) await requireWorkProject(tx, t, target.projectId, true);
      return "DIR";
    },
    apply: async (tx) => {
      const plan = await compare(tx, data);
      if (plan.preview.digest !== digest) conflict();
      const batch = prepare(data, plan.additions);
      const importId = batch.rows[0]?.factId ?? invalid();
      await insertReferences(tx, t, importId, batch);
      // Limit individual statements while preserving one atomic command and receipt.
      for (let i = 0; i < batch.rows.length; i += 400) {
        const rows = batch.rows.slice(i, i + 400);
        if (work)
          await insertWorkTypes(tx, t, identity.actorId, importId, rows);
        else await insertMaterials(tx, t, importId, rows);
      }
      return { factId: importId, result: { ...plan.totals, version: 1 } };
    },
  });
}
