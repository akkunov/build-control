import { holdList } from "../reservations/service.js";
import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  requestsPage,
  requestsQuery,
  requestsCommand,
  requestsReceipt,
} from "@build-control/contracts/access";
import {
  lockActors,
  memberships,
  commitDemand,
  type Identity,
} from "../access/service.js";
import {
  executeCommand,
  checkVersion,
  CommandError,
} from "../../common/command.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";

type Tx = Prisma.TransactionClient;
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function denied(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
type Item = {
  id: string;
  requestId: string;
  material: string;
  category: string;
  basis: string;
  unit: string;
  name: string;
  quantity: string;
  planned: string;
  covered: string;
  remaining: string;
  extra: string;
  reserved: string;
  damaged: string;
  lost: string;
  pendingLoss: string;
  disputes: number;
  shortage: string;
  deliveries: unknown;
  holds: unknown;
  transit: string;
  received: string;
  outstanding: string;
  current: boolean;
};
async function items(tx: Tx, t: string, ids: string[]) {
  if (!ids.length) return [];
  // The plan cap is shared by all revisions. Assignment coverage is counted only
  // against that assignment. Reserved units are already part of outstanding.
  return tx.$queryRaw<
    Item[]
  >`SELECT b.id,b.request_id AS "requestId",b.material_id AS material,m.category_id AS category,coalesce(b.assignment_id,b.plan_line) AS basis,u.symbol AS unit,m.name,
coalesce((SELECT jsonb_agg(jsonb_build_object('id',v.id,'document',v.document,'sender',actor.display_name,'carrier',v.carrier,'remaining',trim_scale(v.remaining)::text,'shipped',trim_scale(v.shipped)::text,'received',trim_scale(v.received)::text) ORDER BY v.document) FROM supply_transfer v JOIN iam_user actor ON actor.id=v.sender_id WHERE v.tenant_id=b.tenant_id AND v.line_id=b.id),'[]') AS deliveries,
coalesce(xfer.damaged,0)::text AS damaged,coalesce(xfer.lost,0)::text AS lost,coalesce(xfer.pending,0)::text AS "pendingLoss",coalesce(xfer.disputes,0) AS disputes, ${holdList},trim_scale(b.shortage)::text AS shortage,b.quantity::text,b.outstanding::text,b.reserved::text,b.transit::text,b.received::text,
 trim_scale(v.cap)::text AS planned,trim_scale(s.covered)::text AS covered,
 trim_scale(a.remaining)::text AS remaining,trim_scale(greatest(0,b.quantity-a.remaining))::text AS extra,
 (m.active AND n.plan_revision=pr.revision AND n.id=latest.id AND (b.assignment_id IS NULL OR (x.retained>0 AND x.brigade_id=r.recipient_id AND (pinned.norm_id IS NULL OR pinned.norm_id=n.norm_id)))) AS current
 FROM supply_reservable b LEFT JOIN supply_losses xfer ON xfer.tenant_id=b.tenant_id AND xfer.line_id=b.id JOIN supply_request r ON r.tenant_id=b.tenant_id AND r.id=b.request_id
 JOIN material_need n ON n.tenant_id=b.tenant_id AND n.id=b.need_id
 JOIN catalog_material m ON m.tenant_id=b.tenant_id AND m.id=b.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=b.tenant_id AND u.id=b.unit_id
 LEFT JOIN project_assignment_balance x ON x.tenant_id=b.tenant_id AND x.project_id=b.project_id AND x.id=b.assignment_id
 LEFT JOIN assignment_material_norm pinned ON pinned.tenant_id=b.tenant_id AND pinned.project_id=b.project_id AND pinned.assignment_id=b.assignment_id AND pinned.material_id=b.material_id
 LEFT JOIN material_norm mn ON mn.tenant_id=b.tenant_id AND mn.id=n.norm_id
 CROSS JOIN LATERAL (SELECT revision FROM project_plan_revision WHERE tenant_id=b.tenant_id AND project_id=b.project_id AND line_id=b.plan_line ORDER BY revision DESC LIMIT 1) pr
 CROSS JOIN LATERAL (SELECT id FROM material_need WHERE tenant_id=b.tenant_id AND project_id=b.project_id AND line_id=b.plan_line AND material_id=b.material_id AND (pinned.norm_id IS NULL OR norm_id=pinned.norm_id) ORDER BY created_at DESC,id DESC LIMIT 1) latest
 CROSS JOIN LATERAL (SELECT least(b.planned,x.retained*mn.rate*(1+mn.reserve*0.01)) AS cap) v
 CROSS JOIN LATERAL (SELECT coalesce(sum(outstanding+transit+usable+consumed) FILTER(WHERE assignment_id IS NOT DISTINCT FROM b.assignment_id),0) AS covered,coalesce(sum(outstanding+transit+usable+consumed),0) AS total
 FROM supply_balance other WHERE other.tenant_id=b.tenant_id AND other.project_id=b.project_id AND other.plan_line=b.plan_line AND other.material_id=b.material_id AND other.request_id<>b.request_id) s
 CROSS JOIN LATERAL (SELECT greatest(0,least(v.cap-s.covered,b.planned-s.total)) AS remaining) a
 WHERE b.tenant_id=${t}::uuid AND b.request_id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY b.material_id,b.id`;
}
// Use the same assignment, site and warehouse constraints as SUBMIT.
// Only send the current material need for each eligible assignment.
async function requestChoices(
  tx: Tx,
  t: string,
  member: string,
  role: "DIR" | "ENG" | "BRG",
) {
  return tx.$queryRaw`SELECT x.project_id AS "projectId",p.name AS project,b.id AS "recipientId",b.label AS crew,x.id AS "assignmentId",x.segment AS work,
 n.id AS "needId",m.name AS material,m.usage_type='RETURNABLE' AS returnable,m.unit_id AS "unitId",u.symbol AS unit,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',w.id,'name',w.name) ORDER BY w.name,w.id) FROM storage_warehouse w WHERE w.tenant_id=x.tenant_id AND (w.project_id IS NULL OR w.project_id=x.project_id)),'[]') AS warehouses
 FROM project_assignment_balance x JOIN project p ON p.tenant_id=x.tenant_id AND p.id=x.project_id AND p.status='ACTIVE'
 JOIN project_brigade b ON b.tenant_id=x.tenant_id AND b.id=x.brigade_id
 JOIN LATERAL (SELECT DISTINCT ON (n.material_id) n.id,n.material_id FROM material_need n
 WHERE n.tenant_id=x.tenant_id AND n.project_id=x.project_id AND n.line_id=x.line_id
 AND NOT EXISTS(SELECT 1 FROM assignment_material_norm a WHERE a.tenant_id=x.tenant_id AND a.assignment_id=x.id AND a.project_id=x.project_id AND a.material_id=n.material_id AND a.norm_id IS DISTINCT FROM n.norm_id)
 ORDER BY n.material_id,n.created_at DESC,n.id DESC) n ON TRUE
 JOIN catalog_material m ON m.tenant_id=x.tenant_id AND m.id=n.material_id AND m.active
 JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 WHERE x.tenant_id=${t}::uuid AND x.retained>0 AND (
 ${role}::text='DIR' OR (${role}::text='ENG' AND EXISTS(SELECT 1 FROM project_foreman f WHERE f.tenant_id=x.tenant_id AND f.project_id=x.project_id AND f.membership_id=${member}::uuid))
 OR EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=x.tenant_id AND a.membership_id=${member}::uuid AND a.active AND a.role::text=${role} AND
 ((a.role='ENG' AND a.resource_id=x.project_id) OR (a.role='BRG' AND a.resource_id=b.id AND b.leader_id=a.membership_id))))
 ORDER BY p.name,b.label,x.segment,m.name,x.id,n.id`;
}
export async function readRequests(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const q = requestsQuery.safeParse(input);
  if (!q.success) invalid();
  const t = q.data.tenantId;
  return db.$transaction(
    async (tx) => {
      const role = q.data.viewRole;
      const roles = (await memberships(tx, actor, t)).filter(
        (m) => !role || m.role === role,
      );
      if (role && !roles.length) denied();
      const dir = roles.some((r) => r.role === "DIR");
      const engineer = roles.find((m) => m.role === "ENG")?.id;
      // A combined BRG/ENG account can have engineering access on a different site.
      const canDiscuss = Prisma.sql`(${dir} OR EXISTS(SELECT 1 FROM project_foreman f WHERE f.tenant_id=r.tenant_id AND f.project_id=r.project_id AND f.membership_id=${engineer ?? null}::uuid)
        OR EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=r.tenant_id AND a.membership_id=${engineer ?? null}::uuid AND a.active AND a.role='ENG' AND a.resource_id=r.project_id))`;
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`SELECT r.id,p.name AS project,b.label AS recipient,w.name AS warehouse,u.display_name AS author,r.reason,
 CASE WHEN e.state='REVIEW' AND e.version>2 AND NOT ${canDiscuss} THEN '' ELSE e.reason END AS decision,r.due::text,r.priority,e.version,e.state,
 CASE WHEN ${canDiscuss} THEN e.evidence->>'replyBy' END AS "replyBy", (e.created_at AT TIME ZONE 'Asia/Bishkek')::date::text AS "decidedOn",
 coalesce((SELECT jsonb_agg(jsonb_build_object('author',m.display_name,'text',v.reason,'day',(v.created_at AT TIME ZONE 'Asia/Bishkek')::date::text,'version',v.version,'replyBy',v.evidence->>'replyBy') ORDER BY v.version)
 FROM supply_event v JOIN iam_user m ON m.id=v.actor_id
 WHERE v.tenant_id=r.tenant_id AND v.request_id=r.id AND v.state='REVIEW' AND v.version>2 AND ${canDiscuss}), '[]'::jsonb) dialogue,
 (${dir} AND e.state='REVIEW' AND e.evidence->>'replyBy' IS NULL AND r.author_id<>${actor.actorId}::uuid AND NOT EXISTS(SELECT 1 FROM supply_event h WHERE h.tenant_id=r.tenant_id AND h.request_id=r.id AND h.actor_id=${actor.actorId}::uuid AND h.state='REVIEW' AND h.evidence->>'replyBy' IS NULL)) AS "canDecide"
 FROM supply_request r JOIN supply_current e ON e.tenant_id=r.tenant_id AND e.request_id=r.id
 JOIN project p ON p.tenant_id=r.tenant_id AND p.id=r.project_id JOIN project_brigade b ON b.tenant_id=r.tenant_id AND b.id=r.recipient_id
 JOIN storage_warehouse w ON w.tenant_id=r.tenant_id AND w.id=r.warehouse_id JOIN iam_user u ON u.id=r.author_id
 WHERE r.tenant_id=${t}::uuid AND (CASE WHEN ${dir} THEN EXISTS(SELECT 1 FROM supply_event h WHERE h.tenant_id=r.tenant_id AND h.request_id=r.id AND h.state='REVIEW')
 ELSE EXISTS(SELECT 1 FROM project_foreman f WHERE f.tenant_id=r.tenant_id AND f.project_id=r.project_id AND f.membership_id=${roles.find((x) => x.role === "ENG")?.id ?? null}::uuid) OR EXISTS(SELECT 1 FROM access_assignment a JOIN iam_membership k ON k.tenant_id=a.tenant_id AND k.id=a.membership_id JOIN iam_membership_role mr ON mr.tenant_id=k.tenant_id AND mr.membership_id=k.id AND mr.role=a.role WHERE a.tenant_id=r.tenant_id AND k.user_id=${actor.actorId}::uuid AND (${role ?? null}::text IS NULL OR a.role::text=${role ?? null}::text) AND a.active AND ((a.role='ENG' AND a.resource_id=r.project_id) OR (a.role='BRG' AND a.resource_id=b.id AND b.leader_id=k.id))) END)
 ORDER BY (e.state='REVIEW') DESC,e.created_at DESC,r.id`;
      const lines = await items(
        tx,
        t,
        rows.map((r) => r.id),
      );
      return requestsPage.parse({
        ...(role
          ? { choices: await requestChoices(tx, t, roles[0]!.id, role) }
          : {}),
        requests: rows.map((r) => ({
          ...r,
          lines: lines
            .filter((l) => l.requestId === r.id)
            .map(
              ({
                name,
                unit,
                quantity,
                planned,
                covered,
                remaining,
                extra,
                outstanding,
                reserved,
                shortage,
                damaged,
                lost,
                pendingLoss,
                disputes,
                deliveries,
                holds,
                transit,
                received,
              }) => ({
                name,
                unit,
                quantity,
                planned,
                covered,
                remaining,
                extra,
                outstanding,
                reserved,
                shortage,
                damaged,
                lost,
                pendingLoss,
                disputes,
                deliveries: dir ? deliveries : [],
                holds: dir ? holds : [],
                transit,
                received,
              }),
            ),
        })),
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
type State = ReturnType<typeof requestsReceipt.parse>["state"];
type Header = {
  projectId: string;
  recipientId: string;
  version: number;
  state: State;
  author: string;
  reviewer: string;
  involved: boolean;
  waiting: boolean;
  evidence: unknown;
};
export async function writeRequests(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = requestsCommand.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data,
    t = d.tenantId,
    id = d.kind === "SUBMIT" ? randomUUID() : d.id;
  let header: Header | undefined;
  let acting: "DIR" | "ENG" | "BRG" = "DIR";
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    scopeId: id,
    commandKey: d.commandKey,
    operation: "supply." + d.kind,
    correlationId,
    payload: d,
    parseResult: (v) => requestsReceipt.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [actor.actorId]);
      const roles = await memberships(tx, actor, t);
      if (d.kind !== "SUBMIT") {
        [header] = await tx.$queryRaw<
          Header[]
        >`SELECT r.project_id AS "projectId",r.recipient_id AS "recipientId",r.author_id AS author,c.actor_id AS reviewer,c.version,c.state,c.evidence,c.evidence->>'replyBy' IS NOT NULL AS waiting,
 EXISTS(SELECT 1 FROM supply_event h WHERE h.tenant_id=r.tenant_id AND h.request_id=r.id AND h.actor_id=${actor.actorId}::uuid AND h.state='REVIEW' AND h.evidence->>'replyBy' IS NULL) AS involved FROM supply_request r JOIN supply_current c ON c.tenant_id=r.tenant_id AND c.request_id=r.id WHERE r.tenant_id=${t}::uuid AND r.id=${id}::uuid`;
        if (!header) denied();
      }
      const p = d.kind === "SUBMIT" ? d.projectId : header?.projectId,
        b = d.kind === "SUBMIT" ? d.recipientId : header?.recipientId;
      if (!p || !b) denied();
      const grants = await tx.$queryRaw<
        { role: string }[]
      >`SELECT a.role::text FROM access_assignment a JOIN project_brigade b ON b.tenant_id=a.tenant_id AND b.id=${b}::uuid WHERE a.tenant_id=${t}::uuid AND a.membership_id=${roles[0]?.id}::uuid AND a.active AND ((a.role='ENG' AND a.resource_id=${p}::uuid) OR (a.role='BRG' AND a.resource_id=b.id AND b.leader_id=a.membership_id)) UNION ALL SELECT 'ENG' FROM project_foreman WHERE tenant_id=${t}::uuid AND project_id=${p}::uuid AND membership_id=${roles[0]?.id}::uuid`;
      const has = (role: string) =>
        roles.some((r) => r.role === role) &&
        (role === "DIR" || grants.some((g) => g.role === role));
      if (d.kind === "CHECK" || d.kind === "ANSWER") {
        if (!has("ENG")) denied();
        acting = "ENG";
      } else if (d.kind === "SUBMIT") {
        acting = has("ENG")
          ? "ENG"
          : has("BRG")
            ? "BRG"
            : has("DIR")
              ? "DIR"
              : denied();
      } else if (d.kind === "CANCEL" && has("ENG")) acting = "ENG";
      else if (!has("DIR")) denied();
      return acting;
    },
    apply: async (tx) => {
      const projectId = d.kind === "SUBMIT" ? d.projectId : header?.projectId;
      if (!projectId) invalid();
      const [project] = await tx.$queryRaw<
        unknown[]
      >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${projectId}::uuid AND status='ACTIVE' FOR UPDATE`;
      if (!project) conflict();
      let state: State = "SUBMITTED";
      const version = d.kind === "SUBMIT" ? 1 : d.expectedVersion + 1;
      if (d.kind === "SUBMIT") {
        const [target] = await tx.$queryRaw<
          unknown[]
        >`SELECT w.id FROM storage_warehouse w WHERE w.tenant_id=${t}::uuid AND w.id=${d.warehouseId}::uuid AND (w.project_id IS NULL OR w.project_id=${projectId}::uuid)
AND EXISTS(SELECT 1 FROM project_assignment_balance x WHERE x.tenant_id=w.tenant_id AND x.project_id=${projectId}::uuid AND x.brigade_id=${d.recipientId}::uuid AND x.retained>0 AND (${d.assignmentId}::uuid IS NULL OR x.id=${d.assignmentId}::uuid))`;
        if (!target) invalid();
        await tx.$executeRaw`INSERT INTO supply_request(tenant_id,id,project_id,assignment_id,recipient_id,warehouse_id,due,priority,reason,author_id) VALUES(${t}::uuid,${id}::uuid,${projectId}::uuid,${d.assignmentId}::uuid,${d.recipientId}::uuid,${d.warehouseId}::uuid,${d.due}::date,${d.priority},${d.reason},${actor.actorId}::uuid)`;
        for (const line of d.lines) {
          const [m] = await tx.$queryRaw<
            (Basis & { id: string })[]
          >`SELECT m.id,m.tracking_mode AS "trackingMode",u.scale,u.symbol FROM material_need n JOIN catalog_material m ON m.tenant_id=n.tenant_id AND m.id=n.material_id JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id WHERE n.tenant_id=${t}::uuid AND n.id=${line.needId}::uuid AND n.project_id=${projectId}::uuid AND m.active AND m.unit_id=${line.unitId}::uuid AND (${d.assignmentId}::uuid IS NULL OR EXISTS(SELECT 1 FROM project_assignment x WHERE x.tenant_id=n.tenant_id AND x.project_id=n.project_id AND x.id=${d.assignmentId}::uuid AND x.line_id=n.line_id)) FOR UPDATE OF m`;
          if (!m || !validQuantity(line.quantity, m)) invalid();
          const added =
            await tx.$executeRaw`INSERT INTO supply_line VALUES(${t}::uuid,${id}::uuid,${randomUUID()}::uuid,${line.needId}::uuid,${m.id}::uuid,${line.unitId}::uuid,${line.quantity}::numeric) ON CONFLICT DO NOTHING`;
          if (!added) invalid();
        }
      }
      const lines = await items(tx, t, [id]);
      const evidence = lines.map((l) => ({
        id: l.id,
        remaining: l.remaining,
        extra: l.extra,
        covered: l.covered,
      }));
      if (d.kind !== "SUBMIT") {
        if (!header || !lines.length) conflict();
        checkVersion(header.version, d.expectedVersion);
        if (d.kind === "CHECK") {
          if (header.state !== "SUBMITTED") conflict();
          if (lines.some((l) => !l.current)) state = "NEEDS_REVISION";
          else if (lines.some((l) => l.extra !== "0")) state = "REVIEW";
          else {
            await tx.$executeRaw`SAVEPOINT supply_policy`;
            try {
              for (const l of lines)
                await commitDemand(
                  tx,
                  actor,
                  {
                    tenantId: t,
                    conditions: new Set(),
                    explicitlyDenied: false,
                    scopes: [{ kind: "project", id: projectId, tenantId: t }],
                  },
                  {
                    action: "approveDemand",
                    basis: l.basis,
                    material: l.material,
                    category: l.category,
                    unit: l.unit,
                    quantity: l.quantity,
                    baseline: l.planned,
                    crossProject: false,
                  },
                  l.id,
                );
              state = "APPROVED";
            } catch (error) {
              if (
                !(error instanceof CommandError) ||
                !["POLICY_DENIED", "FORBIDDEN", "INVALID_QUANTITY"].includes(
                  error.code,
                )
              )
                throw error;
              await tx.$executeRaw`ROLLBACK TO SAVEPOINT supply_policy`;
              state = "REVIEW";
            }
            await tx.$executeRaw`RELEASE SAVEPOINT supply_policy`;
          }
        } else if (d.kind === "ANSWER") {
          if (header.state !== "REVIEW" || !header.waiting) conflict();
          if (header.reviewer === actor.actorId) denied();
          // Record the response without granting approval or changing commitments.
          state = "REVIEW";
        } else if (d.kind === "CANCEL") {
          if (
            !["SUBMITTED", "APPROVED", "REVIEW", "NEEDS_REVISION"].includes(
              header.state,
            ) ||
            (header.state === "APPROVED" &&
              !lines.some((l) => /[1-9]/.test(l.outstanding))) ||
            lines.some((l) => /[1-9]/.test(l.reserved))
          )
            conflict();
          state = "CANCELED_REMAINDER";
        } else {
          if (header.state !== "REVIEW" || header.waiting) conflict();
          if (header.author === actor.actorId || header.involved) denied();
          if (d.kind === "ASK") {
            const [date] = await tx.$queryRaw<
              { valid: boolean }[]
            >`SELECT ${d.replyBy}::date >= (now() AT TIME ZONE 'Asia/Bishkek')::date AS valid`;
            if (!date?.valid) invalid();
            state = "REVIEW";
          } else if (d.kind === "CONFIRM") {
            if (lines.some((l) => !l.current)) conflict();
            const [match] = await tx.$queryRaw<
              { ok: boolean }[]
            >`SELECT ${JSON.stringify(header.evidence)}::jsonb=${JSON.stringify(evidence)}::jsonb AS ok`;
            if (!match?.ok) conflict();
            state = "APPROVED";
          } else state = d.kind === "REJECT" ? "REJECTED" : "NEEDS_REVISION";
        }
      }
      // A question holds the request in review. RETURN would release its catalogue references.
      const record =
        d.kind === "ASK" ? { replyBy: d.replyBy, lines: evidence } : evidence;
      const factId = randomUUID();
      await tx.$executeRaw`INSERT INTO supply_event(tenant_id,request_id,id,actor_id,version,reason,state,evidence) VALUES(${t}::uuid,${id}::uuid,${factId}::uuid,${actor.actorId}::uuid,${version}::int,${d.reason},${state},${JSON.stringify(record)}::jsonb)`;
      return { factId, result: { id, version, state } };
    },
  });
}
