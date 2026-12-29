import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  allocationsCommand,
  allocationsPage,
  allocationsQuery,
  allocationsReceipt,
} from "@build-control/contracts/access";
import {
  CommandError,
  checkVersion,
  executeCommand,
} from "../../common/command.js";
import { memberships, lockActors, type Identity } from "../access/service.js";
import { inventoryDocument, recordInventory } from "../inventory/ledger.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
function insufficient(): never {
  throw new CommandError(422, "INVALID_QUANTITY");
}
function scope(role: string, id: string) {
  if (role === "DIR") return Prisma.sql`TRUE`;
  if (role === "BRG")
    return Prisma.sql`(l.holder_id=${id}::uuid AND b.leader_id=l.holder_id AND EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=l.tenant_id AND a.membership_id=l.holder_id AND a.active AND a.role='BRG' AND a.kind='crew' AND a.resource_id=b.id))`;
  if (role === "ENG")
    return Prisma.sql`(EXISTS(SELECT 1 FROM project_foreman f WHERE f.tenant_id=l.tenant_id AND f.project_id=l.project_id AND f.membership_id=${id}::uuid) OR EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=l.tenant_id AND a.membership_id=${id}::uuid AND a.active AND a.role='ENG' AND a.kind='project' AND a.resource_id=l.project_id))`;
  return Prisma.sql`FALSE`;
}
const custody = Prisma.sql`FROM stock_location l JOIN project_brigade b ON b.tenant_id=l.tenant_id AND b.id=l.brigade_id JOIN project p ON p.tenant_id=l.tenant_id AND p.id=l.project_id`;
export async function readAllocations(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const q = allocationsQuery.safeParse(input);
  if (!q.success) invalid();
  const t = q.data.tenantId;
  return db.$transaction(
    async (tx) => {
      const roles = (await memberships(tx, actor, t)).filter(
        (m) =>
          ["DIR", "ENG", "BRG"].includes(m.role) &&
          (!q.data.viewRole || m.role === q.data.viewRole),
      );
      if (!roles.length) deny();
      const positions =
        await tx.$queryRaw`SELECT l.tenant_id AS "tenantId",l.project_id AS "projectId",l.id AS "locationId",v.material_id AS "materialId",v.asset_id AS "assetId",v.version,v.physical::text,trim_scale(CASE WHEN EXISTS(SELECT 1 FROM equipment_condition tech WHERE tech.tenant_id=v.tenant_id AND tech.asset_id=v.asset_id AND tech.blocked) THEN 0 ELSE v.physical-v.held END)::text AS available,m.name AS material,u.symbol AS unit,m.usage_type='CONSUMABLE' AS consumable,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'assignmentId',s.assignment_id,'work',s.segment,'quantity',trim_scale(s.remaining)::text,'state',CASE s.kind WHEN 'REQUEST' THEN 'PENDING' WHEN 'EXPENSE' THEN 'EXPENSE' ELSE 'ALLOCATED' END) ORDER BY s.created_at,s.id) FROM brigade_segment s WHERE s.tenant_id=l.tenant_id AND s.location_id=l.id AND s.material_id=v.material_id AND s.asset_id IS NOT DISTINCT FROM v.asset_id AND s.remaining>0),'[]') AS segments,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'name',x.segment,'rate',n.rate::text) ORDER BY x.segment,x.id) FROM project_assignment_balance x LEFT JOIN assignment_material_norm a ON a.tenant_id=x.tenant_id AND a.project_id=x.project_id AND a.assignment_id=x.id AND a.material_id=v.material_id LEFT JOIN material_norm n ON n.tenant_id=a.tenant_id AND n.id=a.norm_id WHERE x.tenant_id=l.tenant_id AND x.project_id=l.project_id AND x.brigade_id=b.id AND x.retained>x.accepted),'[]') AS works
 ${custody} JOIN inventory_balance v ON v.tenant_id=l.tenant_id AND v.location_id=l.id JOIN catalog_material m ON m.tenant_id=l.tenant_id AND m.id=v.material_id JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 WHERE l.tenant_id=${t}::uuid AND l.kind='BRIGADE' AND l.active AND (${Prisma.join(
   roles.map((r) => scope(r.role, r.id)),
   " OR ",
 )}) ORDER BY l.id,v.material_id,v.asset_id`;
      return allocationsPage.parse({ positions });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
const expense = allocationsCommand.options[2].extend({
  kind: z.literal("EXPENSE"),
});
type Command = z.infer<typeof allocationsCommand> | z.infer<typeof expense>;
export async function writeAllocations(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = allocationsCommand.safeParse(input);
  if (!parsed.success) invalid();
  return apply(db, actor, parsed.data, correlationId);
}
// Internal hand-off to the expense document owner (DEV-09.6).
export async function holdForExpense(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = expense.safeParse(input);
  if (!parsed.success) invalid();
  return apply(db, actor, parsed.data, correlationId);
}
async function apply(
  db: PrismaClient,
  actor: Identity,
  d: Command,
  correlationId: string,
) {
  const {
    tenantId: t,
    projectId: p,
    locationId: l,
    materialId: m,
    assetId: asset,
  } = d;
  const review = "requestId" in d,
    role = review || d.kind === "FINISH" ? "ENG" : "BRG";
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    operation: "allocation." + d.kind,
    scopeId: l,
    commandKey: d.commandKey,
    payload: d,
    correlationId,
    parseResult: (v) => allocationsReceipt.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [actor.actorId]);
      const member = (await memberships(tx, actor, t)).find(
        (r) => r.role === role,
      );
      if (!member) deny();
      const [ok] = await tx.$queryRaw<
        unknown[]
      >`SELECT l.id ${custody} WHERE l.tenant_id=${t}::uuid AND l.id=${l}::uuid AND l.project_id=${p}::uuid AND l.active AND l.kind='BRIGADE' AND p.status='ACTIVE' AND ${scope(role, member.id)} FOR UPDATE OF p`;
      if (!ok) deny();
      return role;
    },
    apply: async (tx) => {
      const [basis] = await tx.$queryRaw<
        (Basis & { version: number; unit: string; brigade: string })[]
      >`SELECT v.version,u.symbol,u.scale,c.tracking_mode AS "trackingMode",u.id AS unit,l.brigade_id AS brigade FROM inventory_balance v JOIN stock_location l ON l.tenant_id=v.tenant_id AND l.id=v.location_id JOIN catalog_material c ON c.tenant_id=v.tenant_id AND c.id=v.material_id JOIN catalog_measurement_unit u ON u.tenant_id=c.tenant_id AND u.id=c.unit_id WHERE v.tenant_id=${t}::uuid AND v.location_id=${l}::uuid AND v.material_id=${m}::uuid AND v.asset_id IS NOT DISTINCT FROM ${asset}::uuid FOR UPDATE OF c,l`;
      if (!basis) deny();
      checkVersion(basis.version, d.expectedVersion);
      const segments = Prisma.sql`FROM brigade_segment WHERE tenant_id=${t}::uuid AND location_id=${l}::uuid AND material_id=${m}::uuid AND asset_id IS NOT DISTINCT FROM ${asset}::uuid`;
      const [request] = review
        ? await tx.$queryRaw<
            {
              work: string;
              source: string | null;
              qty: string;
              author: string;
            }[]
          >`SELECT assignment_id AS work,source_id AS source,quantity::text AS qty,actor_id AS author ${segments} AND id=${d.requestId}::uuid AND kind='REQUEST'`
        : [];
      if (review && (!request || request.author === actor.actorId)) deny();
      const qty = review ? request?.qty : d.quantity;
      if (
        !qty ||
        !validQuantity(qty, basis) ||
        (asset && !/^1(?:\.0+)?$/.test(qty))
      )
        insufficient();
      const source = "sourceId" in d ? d.sourceId : (request?.source ?? null);
      const [prior] = source
        ? await tx.$queryRaw<
            { work: string; hold: string }[]
          >`SELECT assignment_id AS work,hold_id AS hold ${segments} AND id=${source}::uuid AND kind NOT IN ('REQUEST','EXPENSE') AND remaining>=${qty}::numeric`
        : [];
      if (source && !prior && d.kind !== "REJECT") conflict();
      // A review can exceed planned demand, never the free physical balance.
      if (!source && d.kind !== "REJECT") {
        const [free] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM inventory_balance WHERE tenant_id=${t}::uuid AND location_id=${l}::uuid AND material_id=${m}::uuid AND asset_id IS NOT DISTINCT FROM ${asset}::uuid AND physical-held>=${qty}::numeric`;
        if (!free) insufficient();
      }
      if (d.kind === "FINISH") {
        if (!prior) conflict();
        const [completed] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM project_assignment_balance x WHERE x.tenant_id=${t}::uuid AND x.project_id=${p}::uuid AND x.brigade_id=${basis.brigade}::uuid AND x.id=${prior.work}::uuid AND x.retained=x.accepted AND NOT EXISTS (SELECT 1 FROM brigade_segment pending WHERE pending.tenant_id=x.tenant_id AND pending.assignment_id=x.id AND pending.kind IN ('EXPENSE','REQUEST') AND pending.remaining>0)`;
        if (!completed) conflict();
      }
      const work =
        d.kind === "FINISH"
          ? (d.nextAssignmentId ?? prior?.work)
          : "assignmentId" in d
            ? d.assignmentId
            : (request?.work ?? prior?.work);
      if (!work) deny();
      let kind: Command["kind"] | "REQUEST" =
        d.kind === "FINISH"
          ? d.nextAssignmentId
            ? "REASSIGN"
            : "RELEASE"
          : d.kind;
      if (["ALLOCATE", "REASSIGN", "APPROVE"].includes(kind)) {
        if (prior?.work === work) invalid();
        const [limit] = await tx.$queryRaw<
          { within: boolean }[]
        >`SELECT coalesce(n.quantity>=tot.used+${qty}::numeric AND least(n.quantity,x.retained*mn.rate*(1+mn.reserve*0.01))>=tot.own+${qty}::numeric,false) AS within
 FROM project_assignment_balance x LEFT JOIN assignment_material_norm pin ON pin.tenant_id=x.tenant_id AND pin.project_id=x.project_id AND pin.assignment_id=x.id AND pin.material_id=${m}::uuid
 LEFT JOIN LATERAL(SELECT quantity,norm_id FROM material_need WHERE tenant_id=x.tenant_id AND project_id=x.project_id AND line_id=x.line_id AND material_id=${m}::uuid AND (pin.norm_id IS NULL OR norm_id=pin.norm_id) AND plan_revision=(SELECT max(revision) FROM project_plan_revision WHERE tenant_id=x.tenant_id AND project_id=x.project_id AND line_id=x.line_id) ORDER BY created_at DESC,id DESC LIMIT 1)n ON true
 LEFT JOIN material_norm mn ON mn.tenant_id=x.tenant_id AND mn.id=n.norm_id
 CROSS JOIN LATERAL(SELECT coalesce(sum(remaining-CASE WHEN id=${source}::uuid THEN ${qty}::numeric ELSE 0 END),0) AS used,coalesce(sum(remaining) FILTER(WHERE assignment_id=x.id),0) AS own FROM brigade_segment WHERE tenant_id=x.tenant_id AND project_id=x.project_id AND material_id=${m}::uuid AND line_id=x.line_id AND kind<>'REQUEST')tot
 WHERE x.tenant_id=${t}::uuid AND x.project_id=${p}::uuid AND x.id=${work}::uuid AND x.brigade_id=${basis.brigade}::uuid AND x.retained>x.accepted`;
        if (!limit) deny();
        if (!limit.within && d.kind === "FINISH") invalid();
        if (!limit.within && !review) kind = "REQUEST";
      }
      const id = randomUUID(),
        lines = [];
      let version = basis.version;
      if (kind !== "REQUEST" && kind !== "REJECT") {
        const line = {
          from: l,
          to: null,
          toVersion: 0,
          quantity: qty,
          materialId: m,
          assetId: asset,
          unitId: basis.unit,
        };
        if (prior)
          lines.push({
            ...line,
            kind: "RELEASE",
            lineId: randomUUID(),
            holdId: prior.hold,
            fromVersion: version++,
          });
        if (kind !== "RELEASE")
          lines.push({
            ...line,
            kind: "HOLD",
            lineId: randomUUID(),
            fromVersion: version++,
          });
      }
      let hold: string | null = null,
        release: string | null = null;
      if (lines.length) {
        const doc = inventoryDocument.parse({
          tenantId: t,
          commandKey: d.commandKey,
          sourceId: id,
          reference: work,
          effectiveAt: new Date().toISOString(),
          lines,
        });
        const facts = (await recordInventory(tx, actor, doc, correlationId))
          .result.lines;
        if (prior) release = facts[0]?.factId ?? null;
        if (kind !== "RELEASE") hold = facts.at(-1)?.factId ?? null;
      }
      await tx.$executeRaw`INSERT INTO brigade_allocation(tenant_id,id,project_id,location_id,material_id,asset_id,assignment_id,kind,quantity,actor_id,source_id,request_id,reason,hold_id,release_id,version) VALUES(${t}::uuid,${id}::uuid,${p}::uuid,${l}::uuid,${m}::uuid,${asset}::uuid,${work}::uuid,${kind},${qty}::numeric,${actor.actorId}::uuid,${source}::uuid,${review ? d.requestId : null}::uuid,${"reason" in d ? d.reason : null},${hold}::uuid,${release}::uuid,${version}::int)`;
      const state =
        kind === "REQUEST"
          ? "PENDING"
          : kind === "REJECT"
            ? "REJECTED"
            : kind === "EXPENSE"
              ? "EXPENSE"
              : kind === "RELEASE"
                ? "RELEASED"
                : "ALLOCATED";
      return {
        factId: id,
        result: allocationsReceipt.parse({ id, version, state }),
      };
    },
  });
}
