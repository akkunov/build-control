import { Prisma } from "../../generated/prisma/client.js";
import { CommandError } from "../../common/command.js";
import { lockActors, memberships, type Identity } from "../access/service.js";
import type { Member } from "./project.js";

type Tx = Prisma.TransactionClient;
type Origin = "ENG" | "WH";
type Role = Origin | "DIR";
const sql = Prisma.sql;

// All callers join the current project as p and its latest closure event as r.
function assigned(role: Origin, member: string) {
  return role === "ENG"
    ? sql`(
    EXISTS(SELECT 1 FROM project_foreman f WHERE f.tenant_id=p.tenant_id AND f.project_id=p.id AND f.membership_id=${member}::uuid)
    OR EXISTS(SELECT 1 FROM access_assignment x WHERE x.tenant_id=p.tenant_id AND x.kind='project' AND x.role='ENG' AND x.resource_id=p.id AND x.membership_id=${member}::uuid AND x.active)
  )`
    : sql`EXISTS(SELECT 1 FROM storage_warehouse w JOIN access_assignment x ON x.tenant_id=w.tenant_id AND x.resource_id=w.id
    WHERE w.tenant_id=p.tenant_id AND w.project_id=p.id AND x.kind='warehouse' AND x.role='WH' AND x.membership_id=${member}::uuid AND x.active)`;
}
function independent(actor: string) {
  return sql`NOT EXISTS(SELECT 1 FROM project_event h WHERE h.tenant_id=r.tenant_id AND h.project_id=r.project_id
    AND h.version>=r.request_version AND h.kind IN ('REQUEST_CLOSURE','ANSWER_CLOSURE') AND h.actor_id=${actor}::uuid)`;
}
export async function closureWriter(
  tx: Tx,
  actor: Identity,
  t: string,
  p: string,
  origin: Origin,
): Promise<Member> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
  await lockActors(tx, [actor.actorId]);
  const m = (await memberships(tx, actor, t)).find((x) => x.role === origin);
  if (!m) throw new CommandError(403, "FORBIDDEN");
  const [visible] = await tx.$queryRaw<
    unknown[]
  >`SELECT 1 FROM project p WHERE p.tenant_id=${t}::uuid AND p.id=${p}::uuid AND ${assigned(origin, m.id)}`;
  if (!visible) throw new CommandError(403, "FORBIDDEN");
  return { membershipId: m.id, tenantId: t, active: true, roles: [origin] };
}

export async function reviewState(tx: Tx, t: string, p: string, actor: string) {
  const [r] = await tx.$queryRaw<
    {
      kind: string;
      origin: Origin;
      requestVersion: number;
      actorId: string;
      canDecide: boolean;
    }[]
  >`
  SELECT r.kind,r.origin,r.request_version AS "requestVersion",r.actor_id AS "actorId",${independent(actor)} AS "canDecide"
  FROM project_closure_review r WHERE r.tenant_id=${t}::uuid AND r.project_id=${p}::uuid AND r.kind NOT IN ('REJECT_CLOSURE','CLOSE_PROJECT')`;
  return r;
}

export async function closureDiscussion(
  tx: Tx,
  t: string,
  p: string,
  actor: string,
) {
  const current = await reviewState(tx, t, p, actor);
  const messages =
    await tx.$queryRaw`SELECT e.kind,e.version,e.detail->>'actor' AS name,
  (e.occurred_at AT TIME ZONE 'Asia/Bishkek')::date::text AS day,e.detail->>'reason' AS reason,
  e.detail->>'replyBy' AS "replyBy",e.detail->>'origin' AS origin
  FROM project_closure_review r JOIN project_event e ON e.tenant_id=r.tenant_id AND e.project_id=r.project_id
  WHERE r.tenant_id=${t}::uuid AND r.project_id=${p}::uuid AND e.version>=r.request_version
  AND e.kind IN ('REQUEST_CLOSURE','ASK_CLOSURE','ANSWER_CLOSURE','REJECT_CLOSURE') ORDER BY e.version`;
  return { canDecide: current?.canDecide ?? true, messages };
}

export async function closureList(
  tx: Tx,
  t: string,
  actor: string,
  role: Role,
  member: string,
) {
  const projects =
    role === "DIR"
      ? sql`r.version IS NOT NULL`
      : sql`(p.status='ACTIVE' OR (p.status='CLOSED' AND r.kind='CLOSE_PROJECT' AND r.origin=${role})) AND ${assigned(role, member)}
 AND (r.version IS NULL OR r.origin=${role} OR r.kind='REJECT_CLOSURE')`;
  const visible = role === "DIR" ? sql`true` : sql`r.origin=${role}`;
  return tx.$queryRaw`SELECT p.id,p.name,p.version,CASE WHEN ${visible} THEN r.kind END AS kind,
 CASE WHEN ${visible} THEN (r.occurred_at AT TIME ZONE 'Asia/Bishkek')::date::text END AS day,
 CASE WHEN ${visible} THEN r.reply_by::text END AS "replyBy",CASE WHEN ${visible} THEN r.reason END AS reason,
 (${role === "DIR"} AND ${independent(actor)}) AS "canDecide"
 FROM project p LEFT JOIN project_closure_review r ON r.tenant_id=p.tenant_id AND r.project_id=p.id
 WHERE p.tenant_id=${t}::uuid AND ${projects} ORDER BY p.name,p.id`;
}

// Role and assignments are re-evaluated on every inbox query and READ command.
export function closureNotices(
  t: string,
  actor: string,
  roles: { role: string; id: string }[],
) {
  const branches = roles.flatMap(({ role, id }) =>
    role === "DIR"
      ? [
          sql`(r.kind IN ('REQUEST_CLOSURE','ANSWER_CLOSURE') AND ${independent(actor)})`,
        ]
      : role === "ENG" || role === "WH"
        ? [
            sql`(r.origin=${role} AND ${assigned(role, id)} AND r.kind IN ('ASK_CLOSURE','REJECT_CLOSURE','CLOSE_PROJECT') AND r.actor_id<>${actor}::uuid)`,
          ]
        : [],
  );
  if (!branches.length) return Prisma.empty;
  return sql`UNION ALL
 SELECT p.id,'CLOSURE',r.version,coalesce(r.reply_by<(now() AT TIME ZONE 'Asia/Bishkek')::date,false),false,
 concat_ws(' · ',p.name,r.reason),p.id,NULL::uuid,r.reply_by
 FROM project p JOIN project_closure_review r ON r.tenant_id=p.tenant_id AND r.project_id=p.id
 WHERE p.tenant_id=${t}::uuid AND (${Prisma.join(branches, " OR ")})`;
}
