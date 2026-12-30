import { Prisma } from "../../generated/prisma/client.js";
import { accessPolicy } from "@build-control/contracts/access";
import { permits, type Role } from "../access/matrix.js";
import type { Identity } from "../access/service.js";

type Tx = Prisma.TransactionClient;
type Resource = {
  id: string;
  name: string;
  projectId: string | null;
  project: string | null;
  additional: boolean;
  foreman?: string | null;
};
type Grant = Resource & { policies: unknown };

// Apply the board scope and time-bound acceptance denials, in one
// read of all grants. A director's tenant-wide grant never expands another role.
export async function workResources(
  tx: Tx,
  actor: Identity,
  tenantId: string,
  role: Exclude<Role, "WH">,
  member: string,
  asOf: Date,
): Promise<{ resources: Resource[]; denied: string[] }> {
  const crew = role === "BRG";
  const kind = crew ? "crew" : "project";
  const rows = await tx.$queryRaw<Grant[]>(Prisma.sql`
 SELECT r.id,r.name,r.project_id AS "projectId",r.project, r.additional, coalesce(grant_row.policies,'[]'::jsonb) policies
 ${
   role === "DIR"
     ? Prisma.sql`, (SELECT u.display_name FROM project_foreman pf
    JOIN iam_membership m ON m.tenant_id=pf.tenant_id AND m.id=pf.membership_id
    JOIN iam_user u ON u.id=m.user_id
    WHERE pf.tenant_id=${tenantId}::uuid AND pf.project_id=r.id) AS foreman`
     : Prisma.empty
 }
 FROM (${
   crew
     ? Prisma.sql`SELECT b.id,b.label AS name,NULL::uuid AS project_id,NULL::text AS project,false AS additional,false AS direct
    FROM project_brigade b WHERE b.tenant_id=${tenantId}::uuid AND b.leader_id=${member}::uuid`
     : Prisma.sql`SELECT p.id,p.name,p.id AS project_id,p.name AS project,(${role === "ENG"} AND f.membership_id IS NULL) AS additional,
    (${role === "DIR"} OR f.membership_id IS NOT NULL) AS direct
    FROM project p LEFT JOIN project_foreman f ON f.tenant_id=p.tenant_id AND f.project_id=p.id AND f.membership_id=${member}::uuid
    WHERE p.tenant_id=${tenantId}::uuid AND p.status='ACTIVE'`
 }) r
 LEFT JOIN access_assignment grant_row ON grant_row.tenant_id=${tenantId}::uuid AND grant_row.membership_id=${member}::uuid
 AND grant_row.active AND grant_row.resource_id=r.id AND grant_row.kind=${kind}
 WHERE r.direct OR EXISTS(SELECT 1 FROM access_assignment own WHERE own.tenant_id=${tenantId}::uuid AND own.membership_id=${member}::uuid AND own.active AND own.kind=${kind} AND own.resource_id=r.id AND own.role::text=${role})
 ORDER BY r.name,r.id`);
  const accepted = new Map<string, Resource>();
  const excluded = new Set<string>();
  for (const { policies, ...resource } of rows) {
    const scoped = {
      tenantId,
      kind: crew ? ("crew" as const) : ("project" as const),
      id: resource.id,
    };
    const denied = accessPolicy
      .array()
      .parse(policies)
      .some(
        (p) =>
          p.subject === "scope" &&
          p.action === "acceptWork" &&
          p.effect === "deny" &&
          Date.parse(p.from) <= asOf.getTime() &&
          asOf.getTime() < Date.parse(p.until),
      );
    if (denied) excluded.add(resource.id);
    if (
      permits(
        { tenantId, actorId: actor.actorId, role, scopes: [scoped] },
        "assignCrews",
        crew ? "read" : "execute",
        {
          tenantId,
          scopes: [scoped],
          conditions: new Set(),
          explicitlyDenied: false,
          policyAllows: false,
        },
      )
    )
      accepted.set(resource.id, resource);
  }
  return {
    resources: Array.from(accepted.values()),
    denied: Array.from(excluded),
  };
}

// p is the scoped project, z the submission event. The queue and the
// inspection list must agree on independence and temporary denials.
export function visibleSubmission(
  role: Exclude<Role, "WH">,
  actor: Identity,
  denied: string[],
) {
  const reviewable = denied.length
    ? Prisma.sql`p.id NOT IN (${Prisma.join(denied.map((x) => Prisma.sql`${x}::uuid`))})`
    : Prisma.sql`true`;
  return Prisma.sql`${role !== "ENG"} OR (${reviewable} AND z.actor_id<>${actor.actorId}::uuid AND p.id IN (SELECT f.project_id FROM project_foreman f JOIN iam_membership m ON m.tenant_id=f.tenant_id AND m.id=f.membership_id WHERE f.tenant_id=p.tenant_id AND m.user_id=${actor.actorId}::uuid))`;
}

export async function workSummary(
  tx: Tx,
  t: string,
  actor: Identity,
  role: Exclude<Role, "WH">,
  resources: { id: string }[],
  denied: string[],
  page?: { after: string | null },
) {
  if (!resources.length) return [];
  const ids = Prisma.join(resources.map((r) => Prisma.sql`${r.id}::uuid`));
  // A handed-over segment with nothing retained is no longer an assignment for
  // progress. Re-submissions supersede the returned record, never its quantity.
  return tx.$queryRaw<{ id: string }[]>(Prisma.sql`
 SELECT x.id, p.id AS "projectId",p.name AS project,b.id AS "crewId",b.label AS crew,
 ${
   page
     ? Prisma.sql`w.id AS "workTypeId", x.line_id AS "lineId", concat_ws(' / ',block.label,f.label,z.label) AS zone, e.state,
 trim_scale(x.accepted)::text AS accepted,trim_scale(x.retained)::text AS quantity,u.symbol AS unit,`
     : Prisma.empty
 }
 w.label AS work,w.label_ky AS "workKy",x.segment,x.retained=x.accepted AS completed, x.deadline::text,
 CASE WHEN x.retained>x.accepted THEN e.obstacle END AS obstacle,
 (SELECT count(*)::int FROM defect_journal j WHERE j.tenant_id=x.tenant_id AND j.project_id=x.project_id AND j.assignment_id=x.id AND j.status IN ('OPEN','CHECK')) AS defects,
 coalesce(q.checks,'[]'::jsonb) AS checks
 FROM project_assignment_balance x
 JOIN project p ON p.tenant_id=x.tenant_id AND p.id=x.project_id AND p.status='ACTIVE'
 JOIN project_brigade b ON b.tenant_id=x.tenant_id AND b.id=x.brigade_id
 JOIN project_plan_line l ON l.tenant_id=x.tenant_id AND l.project_id=x.project_id AND l.id=x.line_id
 JOIN project_work_type w ON w.tenant_id=x.tenant_id AND w.id=l.work_type_id
 JOIN catalog_measurement_unit u ON u.tenant_id=x.tenant_id AND u.id=l.unit_id
 ${
   page
     ? Prisma.sql`JOIN project_zone z ON z.tenant_id=l.tenant_id AND z.project_id=l.project_id AND z.id=l.zone_id
 JOIN project_floor f ON f.tenant_id=z.tenant_id AND f.project_id=z.project_id AND f.id=z.floor_id
 JOIN project_block block ON block.tenant_id=f.tenant_id AND block.project_id=f.project_id AND block.id=f.block_id`
     : Prisma.empty
 }
 CROSS JOIN LATERAL (SELECT obstacle,state FROM project_assignment_event WHERE tenant_id=x.tenant_id AND project_id=x.project_id AND assignment_id=x.id ORDER BY version DESC LIMIT 1)e
 LEFT JOIN LATERAL (
 SELECT jsonb_agg(jsonb_build_object('kind',v.kind,'id',v.id,'name',v.name,'quantity',trim_scale(v.quantity)::text,'unit',v.unit,
 'at',to_char(v.created AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) ORDER BY v.created,v.id) checks
 FROM (
 SELECT 'ACCEPT' AS kind,a.id,NULL::text AS name,a.quantity,u.symbol AS unit,z.occurred_at AS created
 FROM work_review_queue a JOIN project_assignment_event z ON z.tenant_id=a.tenant_id AND z.id=a.id
 WHERE a.tenant_id=x.tenant_id AND a.project_id=x.project_id AND a.assignment_id=x.id AND a.review_id IS NULL AND a.correction_id IS NULL
 AND (${visibleSubmission(role, actor, denied)})
 UNION ALL
 SELECT 'EXTRA',r.id,r.reason,r.quantity,u.symbol,z.occurred_at
 FROM extra_request r JOIN project_assignment_event z ON z.tenant_id=r.tenant_id AND z.id=r.id
 WHERE r.tenant_id=x.tenant_id AND r.assignment_id=x.id AND r.project_id=x.project_id
 AND (${role !== "DIR"} OR z.actor_id<>${actor.actorId}::uuid)
 AND NOT EXISTS(SELECT 1 FROM extra_decision d WHERE d.tenant_id=r.tenant_id AND d.request_id=r.id)
 UNION ALL
 SELECT CASE WHEN c.last_kind='CLARIFY' THEN 'CLARIFY' ELSE 'EXPENSE' END,c.id,m.name,c.remaining,mu.symbol,c.created_at
 FROM consumption_balance c JOIN catalog_material m ON m.tenant_id=c.tenant_id AND m.id=c.material_id
 JOIN catalog_measurement_unit mu ON mu.tenant_id=m.tenant_id AND mu.id=m.unit_id
 WHERE c.tenant_id=x.tenant_id AND c.assignment_id=x.id AND c.project_id=x.project_id AND c.remaining>0 AND ${role !== "DIR"}
 AND (${role === "BRG"} OR (c.author_id<>${actor.actorId}::uuid AND EXISTS(SELECT 1 FROM project_foreman f JOIN iam_membership k ON k.tenant_id=f.tenant_id AND k.id=f.membership_id WHERE f.tenant_id=p.tenant_id AND f.project_id=p.id AND k.user_id=${actor.actorId}::uuid)))
 ) v) q ON TRUE
 WHERE x.tenant_id=${t}::uuid AND x.retained>0 AND ${role === "BRG" ? Prisma.sql`x.brigade_id` : Prisma.sql`x.project_id`} IN (${ids})
 ${page ? Prisma.sql`AND (${page.after}::uuid IS NULL OR x.id>${page.after}::uuid) ORDER BY x.id LIMIT 51` : Prisma.sql`ORDER BY x.deadline,x.id`}`);
}

export function openSubmissions(
  tenant: string,
  project: string,
  actor: Identity,
) {
  return Prisma.sql`SELECT a.id,w.label AS name,w.label_ky AS "nameKy",concat_ws(' · ',b.label,x.segment) AS detail,
 trim_scale(a.quantity)::text AS amount,u.symbol AS unit,'READY' AS status
 FROM work_review_queue a JOIN project_assignment_event z ON z.tenant_id=a.tenant_id AND z.id=a.id
 JOIN project_assignment_balance x ON x.tenant_id=a.tenant_id AND x.project_id=a.project_id AND x.id=a.assignment_id
 JOIN project p ON p.tenant_id=x.tenant_id AND p.id=x.project_id
 JOIN project_brigade b ON b.tenant_id=x.tenant_id AND b.id=x.brigade_id
 JOIN project_plan_line l ON l.tenant_id=x.tenant_id AND l.project_id=x.project_id AND l.id=x.line_id
 JOIN project_work_type w ON w.tenant_id=l.tenant_id AND w.id=l.work_type_id
 JOIN catalog_measurement_unit u ON u.tenant_id=l.tenant_id AND u.id=l.unit_id
 WHERE a.tenant_id=${tenant}::uuid AND a.project_id=${project}::uuid AND a.review_id IS NULL AND a.correction_id IS NULL
 AND x.retained>0 AND (${visibleSubmission("ENG", actor, [])})`;
}
