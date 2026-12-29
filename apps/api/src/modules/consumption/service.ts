import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  type brigadeCommand,
  consumptionQuery,
  consumptionPage,
  consumptionReview,
  consumptionResult,
  consumptionReceipt,
  consumptionCommand,
} from "@build-control/contracts/access";
import {
  executeCommand,
  CommandError,
  checkVersion,
} from "../../common/command.js";
import { memberships, lockActors, type Identity } from "../access/service.js";
import { recordInventory, inventoryDocument } from "../inventory/ledger.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";
type Tx = Prisma.TransactionClient;
type Submission = Extract<z.infer<typeof brigadeCommand>, { kind: "SUBMIT" }>;
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
function scope(role: string, member: string) {
  if (role === "DIR") return Prisma.sql`TRUE`;
  if (role === "ENG")
    return Prisma.sql`EXISTS(SELECT 1 FROM project_foreman f WHERE f.tenant_id=x.tenant_id AND f.project_id=x.project_id AND f.membership_id=${member}::uuid)`;
  if (role === "BRG")
    return Prisma.sql`EXISTS(SELECT 1 FROM project_brigade b JOIN access_assignment a ON a.tenant_id=b.tenant_id AND a.resource_id=b.id AND a.role='BRG' AND a.active AND a.kind='crew' AND a.membership_id=b.leader_id WHERE b.tenant_id=x.tenant_id AND b.id=x.brigade_id AND b.leader_id=${member}::uuid)`;
  return Prisma.sql`FALSE`;
}
export async function checkCustody(tx: Tx, actor: Identity, d: Submission) {
  const brg = (await memberships(tx, actor, d.tenantId)).find(
    (r) => r.role === "BRG",
  );
  if (!brg) deny();
  for (const line of d.consumption ?? []) {
    const [row] = await tx.$queryRaw<
      unknown[]
    >`SELECT id FROM stock_location WHERE tenant_id=${d.tenantId}::uuid AND id=${line.locationId}::uuid AND project_id=${d.projectId}::uuid AND brigade_id=${d.brigadeId}::uuid AND kind='BRIGADE' AND active AND holder_id=${brg.id}::uuid`;
    if (!row) deny();
  }
}
export async function submitConsumption(
  tx: Tx,
  actor: Identity,
  d: Submission,
  submission: string,
  correlationId: string,
) {
  const { tenantId: t, projectId: p, assignmentId: work } = d;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${t}::uuid::text,68300))`;
  for (const line of d.consumption ?? []) {
    const {
      materialId: m,
      locationId: l,
      quantity: q,
      sourceId: source,
    } = line;
    const [row] = await tx.$queryRaw<
      (Basis & {
        unit: string;
        version: number;
        free: boolean;
        norm: string | null;
        limit: string | null;
        above: boolean;
      })[]
    >`SELECT u.symbol,u.scale,c.tracking_mode AS "trackingMode",c.unit_id AS unit,coalesce(v.version,0) AS version,coalesce(v.physical-v.held,0)>=${q}::numeric AS free,n.id AS norm,trim_scale(lim.cap)::text AS "limit",${q}::numeric>lim.cap AS above
 FROM project_assignment x JOIN catalog_material c ON c.tenant_id=x.tenant_id AND c.id=${m}::uuid AND c.active AND c.usage_type='CONSUMABLE'
 JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id
 LEFT JOIN inventory_balance v ON v.tenant_id=c.tenant_id AND v.material_id=c.id AND v.location_id=${l}::uuid AND v.asset_id IS NULL
 LEFT JOIN assignment_material_norm a ON a.tenant_id=x.tenant_id AND a.project_id=x.project_id AND a.assignment_id=x.id AND a.material_id=c.id
 LEFT JOIN material_norm n ON n.tenant_id=a.tenant_id AND n.id=a.norm_id
 CROSS JOIN LATERAL(SELECT CASE WHEN ${!!d.correctionOf}::boolean THEN 0 WHEN n.id IS NOT NULL THEN greatest(0,n.rate*${d.quantity}::numeric-coalesce((SELECT sum(quantity) FROM consumption_report r WHERE r.tenant_id=x.tenant_id AND r.submission_id=${submission}::uuid AND r.material_id=c.id AND r.allocation_id IS NOT NULL),0)) END AS cap)lim
 WHERE x.tenant_id=${t}::uuid AND x.project_id=${p}::uuid AND x.id=${work}::uuid AND x.brigade_id=${d.brigadeId}::uuid FOR UPDATE OF c`;
    if (
      !row ||
      !validQuantity(q, row) ||
      ((row.above || row.limit === null) && !line.reason)
    )
      invalid();
    const [prior] = source
      ? await tx.$queryRaw<
          { hold: string; enough: boolean }[]
        >`SELECT hold_id AS hold,remaining>=${q}::numeric AS enough FROM brigade_segment WHERE tenant_id=${t}::uuid AND location_id=${l}::uuid AND material_id=${m}::uuid AND assignment_id=${work}::uuid AND id=${source}::uuid AND kind NOT IN ('EXPENSE','REQUEST')`
      : [];
    if (source && !prior) deny();
    const id = randomUUID();
    let allocation: string | null = null;
    if (prior ? prior.enough : row.free) {
      allocation = randomUUID();
      const base = {
        from: l,
        to: null,
        toVersion: 0,
        materialId: m,
        unitId: row.unit,
        assetId: null,
        quantity: q,
      };
      let version = row.version;
      const lines = [
        ...(prior
          ? [
              {
                ...base,
                kind: "RELEASE",
                lineId: randomUUID(),
                holdId: prior.hold,
                fromVersion: version++,
              },
            ]
          : []),
        { ...base, kind: "HOLD", lineId: randomUUID(), fromVersion: version++ },
      ];
      const doc = inventoryDocument.parse({
        tenantId: t,
        sourceId: id,
        commandKey: d.commandKey,
        reference: submission,
        effectiveAt: new Date().toISOString(),
        lines,
      });
      const facts = (await recordInventory(tx, actor, doc, correlationId))
        .result.lines;
      await tx.$executeRaw`INSERT INTO brigade_allocation(tenant_id,id,project_id,location_id,material_id,assignment_id,kind,quantity,actor_id,source_id,hold_id,release_id,version)
 VALUES(${t}::uuid,${allocation}::uuid,${p}::uuid,${l}::uuid,${m}::uuid,${work}::uuid,'EXPENSE',${q}::numeric,${actor.actorId}::uuid,${source}::uuid,${facts.at(-1)?.factId}::uuid,${prior ? facts[0]?.factId : null}::uuid,${version}::int)`;
    }
    await tx.$executeRaw`INSERT INTO consumption_report(tenant_id,id,project_id,assignment_id,submission_id,location_id,material_id,source_id,allocation_id,author_id,quantity,norm_id,allowance,reason,repeat_work)
 VALUES(${t}::uuid,${id}::uuid,${p}::uuid,${work}::uuid,${submission}::uuid,${l}::uuid,${m}::uuid,${source}::uuid,${allocation}::uuid,${actor.actorId}::uuid,${q}::numeric,${row.norm}::uuid,${row.limit}::numeric,${line.reason},${!!d.correctionOf})`;
  }
}
const from = Prisma.sql`FROM consumption_balance r JOIN project_assignment x ON x.tenant_id=r.tenant_id AND x.project_id=r.project_id AND x.id=r.assignment_id`;
export async function readConsumption(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const q = consumptionQuery.safeParse(input);
  if (!q.success) invalid();
  const t = q.data.tenantId;
  return db.$transaction(
    async (tx) => {
      const role = q.data.viewRole;
      const roles = (await memberships(tx, actor, t)).filter(
        (m) => !role || m.role === role,
      );

      if (!roles.some((r) => ["DIR", "ENG", "BRG"].includes(r.role))) deny();
      const reports =
        await tx.$queryRaw`SELECT r.id,r.assignment_id AS "assignmentId",r.submission_id AS "submissionId",x.segment AS work,m.name AS material,u.symbol AS unit,r.quantity::text,r.version,trim_scale(r.posted)::text AS posted,trim_scale(r.remaining)::text AS remaining,trim_scale(r.excess)::text AS excess,trim_scale(r.allowance)::text AS allowance,trim_scale(r.released)::text AS released,r.reason,r.note,r.repeat_work AS repeat,r.allocation_id IS NULL AS disputed,r.resolved,coalesce(r.last_kind='CLARIFY',false) AS clarification
 ${from} JOIN catalog_material m ON m.tenant_id=r.tenant_id AND m.id=r.material_id JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 WHERE r.tenant_id=${t}::uuid AND (${q.data.assignmentId ?? null}::uuid IS NULL OR r.assignment_id=${q.data.assignmentId ?? null}::uuid) AND (${Prisma.join(
   roles.map((a) => scope(a.role, a.id)),
   " OR ",
 )}) ORDER BY r.created_at DESC,r.id`;
      return consumptionPage.parse({ reports });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
async function review(
  db: PrismaClient,
  actor: Identity,
  t: string,
  d: z.infer<typeof consumptionReview>,
  correlationId: string,
  batch: boolean,
) {
  const role = d.kind === "RESOLVE" ? "DIR" : "ENG";
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    scopeId: d.reportId,
    operation: "consumption." + d.kind,
    commandKey: d.commandKey,
    correlationId,
    payload: d,
    parseResult: (v) => consumptionResult.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [actor.actorId]);
      const member = (await memberships(tx, actor, t)).find(
        (r) => r.role === role,
      );
      if (!member) deny();
      const [ok] = await tx.$queryRaw<
        unknown[]
      >`SELECT r.id ${from} JOIN project p ON p.tenant_id=x.tenant_id AND p.id=x.project_id AND p.status='ACTIVE'
 WHERE r.tenant_id=${t}::uuid AND r.id=${d.reportId}::uuid AND r.author_id<>${actor.actorId}::uuid AND ${scope(role, member.id)} FOR UPDATE OF p`;
      if (!ok) deny();
      return role;
    },
    apply: async (tx) => {
      const quantity = "quantity" in d ? d.quantity : "0";
      const [row] = await tx.$queryRaw<
        (Basis & {
          version: number;
          available: boolean;
          ordinary: boolean;
          hold: string | null;
          unit: string;
          material: string;
          location: string;
          stockVersion: number;
          open: boolean;
          resolvable: boolean;
        })[]
      >`SELECT r.version,r.remaining>=${quantity}::numeric AS available,r.remaining>0 AS open,r.allowance>=r.quantity AND NOT r.repeat_work AND coalesce(r.last_kind<>'CLARIFY',true) AS ordinary,r.remaining=0 AND r.excess>0 AND NOT r.resolved AND NOT EXISTS(SELECT 1 FROM consumption_event e WHERE e.tenant_id=r.tenant_id AND e.report_id=r.id AND e.actor_id=${actor.actorId}::uuid) AS resolvable,
 a.hold_id AS hold,r.location_id AS location,r.material_id AS material,c.unit_id AS unit,c.tracking_mode AS "trackingMode",u.symbol,u.scale,v.version AS "stockVersion"
 FROM consumption_balance r LEFT JOIN brigade_allocation a ON a.tenant_id=r.tenant_id AND a.id=r.allocation_id
 JOIN catalog_material c ON c.tenant_id=r.tenant_id AND c.id=r.material_id JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id
 JOIN inventory_balance v ON v.tenant_id=r.tenant_id AND v.location_id=r.location_id AND v.material_id=r.material_id AND v.asset_id IS NULL
 WHERE r.tenant_id=${t}::uuid AND r.id=${d.reportId}::uuid FOR UPDATE OF c`;
      if (!row) deny();
      checkVersion(row.version, d.expectedVersion);
      if (batch && (d.kind !== "VERIFY" || !row.ordinary)) invalid();
      if (d.kind === "RESOLVE" ? !row.resolvable : !row.open) conflict();
      const id = randomUUID(),
        version = row.version + 1;
      let release: string | null = null,
        fact: string | null = null;
      if ("quantity" in d) {
        if (!row.hold || !row.available || !validQuantity(quantity, row))
          invalid();
        const line = {
          from: row.location,
          to: null,
          toVersion: 0,
          quantity,
          materialId: row.material,
          unitId: row.unit,
          assetId: null,
        };
        const doc = inventoryDocument.parse({
          tenantId: t,
          commandKey: d.commandKey,
          sourceId: id,
          reference: d.reportId,
          effectiveAt: new Date().toISOString(),
          lines: [
            {
              ...line,
              kind: "RELEASE",
              holdId: row.hold,
              lineId: randomUUID(),
              fromVersion: row.stockVersion,
            },
            ...(d.kind === "VERIFY"
              ? [
                  {
                    ...line,
                    kind: "CONSUMPTION",
                    lineId: randomUUID(),
                    fromVersion: row.stockVersion + 1,
                  },
                ]
              : []),
          ],
        });
        const facts = (await recordInventory(tx, actor, doc, correlationId))
          .result.lines;
        release = facts[0]?.factId ?? null;
        fact = facts[1]?.factId ?? null;
      }
      await tx.$executeRaw`INSERT INTO consumption_event(tenant_id,id,report_id,version,kind,actor_id,quantity,reason,release_id,fact_id) VALUES(${t}::uuid,${id}::uuid,${d.reportId}::uuid,${version}::int,${d.kind},${actor.actorId}::uuid,${quantity}::numeric,${"reason" in d ? d.reason : null},${release}::uuid,${fact}::uuid)`;
      const [result] = await tx.$queryRaw<
        unknown[]
      >`SELECT ${id}::uuid AS id,version,trim_scale(posted)::text AS posted,trim_scale(remaining)::text AS remaining,trim_scale(excess)::text AS excess FROM consumption_balance WHERE tenant_id=${t}::uuid AND id=${d.reportId}::uuid`;
      return { factId: id, result: consumptionResult.parse(result) };
    },
  });
}
export async function writeConsumption(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  // Validate the envelope once. A malformed quantity cannot invalidate its neighbours.
  const parsed = consumptionCommand
    .extend({
      items: z.array(z.object({ reportId: z.uuid() }).passthrough()).min(1),
    })
    .safeParse(input);
  if (!parsed.success) invalid();
  const { tenantId, items } = parsed.data,
    results = [];
  for (const raw of items) {
    const checked = consumptionReview.safeParse(raw);
    if (!checked.success) {
      results.push({
        ok: false,
        reportId: raw.reportId,
        code: "INVALID_REQUEST",
      });
      continue;
    }
    const item = checked.data;
    try {
      results.push({
        ok: true,
        reportId: item.reportId,
        result: await review(
          db,
          actor,
          tenantId,
          item,
          correlationId,
          items.length > 1,
        ),
      });
    } catch (e) {
      if (!(e instanceof CommandError) && items.length === 1) throw e;
      results.push({
        ok: false,
        reportId: item.reportId,
        code: e instanceof CommandError ? e.code : "OPERATION_FAILED",
      });
    }
  }
  return consumptionReceipt.parse({ results });
}
