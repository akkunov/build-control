import { brigadePage } from "@build-control/contracts/access";
import { Prisma } from "../../generated/prisma/client.js";
import { CommandError } from "../../common/command.js";
import { memberships, type Identity } from "../access/service.js";
import { workResources, workSummary } from "./home.js";

type Row = { id: string };
type Tx = Prisma.TransactionClient;
const sql = Prisma.sql;

// Independent projections share one stable ID boundary. A full stream must
// never cause a shorter stream to skip records beyond the returned cursor.
function boundary(streams: Row[][]) {
  const cutoff = streams
    .flatMap((rows) => (rows.length > 50 && rows[49] ? [rows[49].id] : []))
    .sort()[0];
  return cutoff ?? null;
}

export async function readWorkIndex(
  tx: Tx,
  actor: Identity,
  tenant: string,
  role: "DIR" | "ENG" | "BRG",
  after: string | null,
) {
  const member = (await memberships(tx, actor, tenant)).find(
    (m) => m.role === role,
  );
  if (!member) throw new CommandError(403, "FORBIDDEN");
  const [{ now }] = await tx.$queryRaw<
    [{ now: Date }]
  >`SELECT transaction_timestamp() AS now`;
  const { resources, denied } = await workResources(
    tx,
    actor,
    tenant,
    role,
    member.id,
    now,
  );
  const tasks = await workSummary(tx, tenant, actor, role, resources, denied, {
    after,
  });
  const projectIds =
    role !== "BRG" && resources.length
      ? Prisma.join(resources.map((r) => sql`${r.id}::uuid`))
      : null;
  const sites = projectIds
    ? await tx.$queryRaw<Row[]>(sql`
 SELECT p.id,p.name,p.address,
 (SELECT count(*)::int FROM project_block b WHERE b.tenant_id=p.tenant_id AND b.project_id=p.id) AS blocks,
 (SELECT count(*)::int FROM project_floor f WHERE f.tenant_id=p.tenant_id AND f.project_id=p.id) AS floors
 FROM project p WHERE p.tenant_id=${tenant}::uuid AND p.id IN (${projectIds})
 AND (${after}::uuid IS NULL OR p.id>${after}::uuid) ORDER BY p.id LIMIT 51`)
    : [];
  const extra = new Set(resources.filter((r) => r.additional).map((r) => r.id));
  const plans = projectIds
    ? await tx.$queryRaw<Row[]>(sql`
 SELECT l.id,l.project_id AS "projectId",concat_ws(' / ',b.label,f.label,z.label) AS zone,w.label AS work,w.label_ky AS "workKy",
 u.symbol AS unit,r.deadline::text AS deadline,trim_scale(r.quantity)::text AS quantity, trim_scale(a.accepted)::text AS accepted,
 trim_scale(r.quantity-a.accepted-(SELECT coalesce(sum(x.retained-x.accepted),0) FROM project_assignment_balance x WHERE x.tenant_id=l.tenant_id AND x.project_id=l.project_id AND x.line_id=l.id))::text AS remaining
 FROM project_plan_line l
 JOIN project_work_type w ON w.tenant_id=l.tenant_id AND w.id=l.work_type_id AND w.active
 JOIN catalog_measurement_unit u ON u.tenant_id=l.tenant_id AND u.id=l.unit_id
 JOIN project_zone z ON z.tenant_id=l.tenant_id AND z.project_id=l.project_id AND z.id=l.zone_id
 JOIN project_floor f ON f.tenant_id=z.tenant_id AND f.project_id=z.project_id AND f.id=z.floor_id
 JOIN project_block b ON b.tenant_id=f.tenant_id AND b.project_id=f.project_id AND b.id=f.block_id
 JOIN project_plan_acceptance a ON a.tenant_id=l.tenant_id AND a.project_id=l.project_id AND a.line_id=l.id
 CROSS JOIN LATERAL (SELECT quantity,deadline FROM project_plan_revision WHERE tenant_id=l.tenant_id AND project_id=l.project_id AND line_id=l.id ORDER BY revision DESC LIMIT 1) r
 WHERE l.tenant_id=${tenant}::uuid AND l.project_id IN (${projectIds}) AND (${after}::uuid IS NULL OR l.id>${after}::uuid) ORDER BY l.id LIMIT 51`)
    : [];
  const crews =
    role === "DIR" || projectIds
      ? await tx.$queryRaw<Row[]>(sql`
 SELECT b.id,b.label,u.display_name AS leader,(m.is_active AND u.is_active AND EXISTS(SELECT 1 FROM access_assignment g WHERE g.tenant_id=b.tenant_id AND g.membership_id=b.leader_id AND g.role='BRG' AND g.kind='crew' AND g.active AND g.resource_id=b.id)) AS enabled
 FROM project_brigade b JOIN iam_membership m ON m.tenant_id=b.tenant_id AND m.id=b.leader_id JOIN iam_user u ON u.id=m.user_id
 WHERE b.tenant_id=${tenant}::uuid AND (${after}::uuid IS NULL OR b.id>${after}::uuid)
 ${role === "ENG" && projectIds ? sql`AND EXISTS(SELECT 1 FROM project_assignment_balance x WHERE x.tenant_id=b.tenant_id AND x.brigade_id=b.id AND x.project_id IN (${projectIds}) AND x.retained>0)` : Prisma.empty}
 ORDER BY b.id LIMIT 51`)
      : [];
  const next = boundary([tasks, crews, plans, sites]);
  const keep = (x: Row) => !next || x.id <= next;
  return brigadePage.parse({
    tasks: [],
    lines: [],
    events: [],
    crews: crews.filter(keep),
    index: {
      role,
      asOf: now.toISOString(),
      next,
      tasks: tasks.filter(keep),
      plans: plans.filter(keep),
      sites: sites
        .filter(keep)
        .map((r) => ({ ...r, additional: extra.has(r.id) })),
    },
  });
}
