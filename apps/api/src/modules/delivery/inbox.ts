import { Prisma } from "../../generated/prisma/client.js";
import { deliveryResponse } from "@build-control/contracts/access";
import { memberships, type Identity } from "../access/service.js";
import { scope } from "../transfers/custody.js";
import { CommandError } from "../../common/command.js";
import type { Role } from "../access/matrix.js";
import { closureList, closureNotices } from "../projects/closure.js";
import { home } from "./home.js";
import { warehouseNotices } from "./warehouse-notices.js";
type Tx = Prisma.TransactionClient;
export async function inbox(
  tx: Tx,
  actor: Identity,
  t: string,
  viewAs?: Role,
  withHome = false,
) {
  const available = await memberships(tx, actor, t);
  const roles = viewAs ? available.filter((m) => m.role === viewAs) : available;
  const member = roles[0];
  if (!member) throw new CommandError(403, "FORBIDDEN");
  const director = roles.some((m) => m.role === "DIR");
  const allowed = Prisma.join(
    roles.map((m) => scope(m, "a")),
    " OR ",
  );
  const local = roles.filter((m) => m.role === "WH" || m.role === "ENG");
  const reviewer = local.length
    ? Prisma.join(
        local.map((m) => scope(m, "a")),
        " OR ",
      )
    : Prisma.sql`false`;
  const engineer = roles.some((m) => m.role === "ENG");
  const keeper = viewAs === "WH";
  const items =
    await tx.$queryRaw`WITH places AS (SELECT a.*,(${reviewer}) reviewer FROM stock_location a WHERE a.tenant_id=${t}::uuid AND a.active AND (${allowed})),
 signals AS (SELECT * FROM notice_signal WHERE tenant_id=${t}::uuid),
 initial(case_id,kind,version,overdue,urgent,subject,project_id,warehouse_id,due) AS (
 SELECT r.id,'DEMAND',e.version,coalesce((e.evidence->>'replyBy')::date,r.due)<(now() AT TIME ZONE 'Asia/Bishkek')::date,false,
 CASE WHEN e.evidence->>'replyBy' IS NULL THEN p.name ELSE concat_ws(' · ',p.name,b.label,e.reason) END,r.project_id,r.warehouse_id,coalesce((e.evidence->>'replyBy')::date,r.due)
 FROM supply_request r JOIN supply_current e ON e.tenant_id=r.tenant_id AND e.request_id=r.id JOIN project p ON p.tenant_id=r.tenant_id AND p.id=r.project_id
 JOIN project_brigade b ON b.tenant_id=r.tenant_id AND b.id=r.recipient_id
 JOIN signals n ON n.case_id=r.id AND n.kind='DEMAND' AND n.version=e.version
 WHERE r.tenant_id=${t}::uuid AND e.state='REVIEW' AND
 CASE WHEN e.evidence->>'replyBy' IS NOT NULL THEN ${engineer} AND e.actor_id<>${actor.actorId}::uuid AND
 (EXISTS(SELECT 1 FROM access_assignment x WHERE x.tenant_id=r.tenant_id AND x.membership_id=${member.id}::uuid AND x.role='ENG' AND x.active AND x.resource_id=r.project_id)
 OR EXISTS(SELECT 1 FROM project_foreman f WHERE f.tenant_id=r.tenant_id AND f.membership_id=${member.id}::uuid AND f.project_id=r.project_id))
 ELSE ${director} AND r.author_id<>${actor.actorId}::uuid AND NOT EXISTS(SELECT 1 FROM supply_event h WHERE h.tenant_id=r.tenant_id AND h.request_id=r.id AND h.actor_id=${actor.actorId}::uuid AND h.state='REVIEW' AND h.evidence->>'replyBy' IS NULL) END
 UNION ALL
 SELECT s.id,'TRANSFER',s.version,false,false,concat_ws(' · ',a.name,s.document),a.project_id,a.warehouse_id,NULL
 FROM custody_state s JOIN places a ON a.tenant_id=s.tenant_id AND a.id=s.from_id JOIN signals n ON n.case_id=s.id AND n.kind='TRANSFER'
 LEFT JOIN supply_reservable x ON x.tenant_id=s.tenant_id AND x.id=s.line_id
 WHERE ${member.id}::uuid NOT IN(s.sender_id,s.recipient_id) AND (s.line_id IS NULL OR (x.state='APPROVED' AND x.shortage>=s.quantity)) AND s.approval='DIR' AND ${director} AND NOT (s.canceled OR s.approved OR s.shipped)
 UNION ALL
 SELECT c.id,n.kind,c.version,false,false,concat_ws(' · ',a.name,c.document),a.project_id,a.warehouse_id,NULL
 FROM stock_case_state c JOIN places a ON a.tenant_id=c.tenant_id AND a.id=c.location_id JOIN signals n ON n.case_id=c.id AND n.version=c.version
 WHERE (n.kind='CASE' AND c.stage='ESCALATED' AND a.holder_id<>${member.id}::uuid AND ${director} AND ${actor.actorId}::uuid NOT IN (c.holder_id,c.reporter_id,c.investigator))
 OR (n.kind='RESOLVED' AND c.stage='CLOSED' AND ${director} AND c.resolution IN ('FOUND','RELOCATE','QUARANTINE'))
 UNION ALL
 SELECT c.id,'CASE',c.version,false,false,concat_ws(' · ',a.name,c.document),a.project_id,a.warehouse_id,NULL FROM stock_case_state c JOIN places a ON a.tenant_id=c.tenant_id AND a.id=c.location_id
 WHERE a.reviewer AND c.stage IN ('OPEN','INVESTIGATING','RESOLUTION_APPROVED')
 UNION ALL
 -- Safety is evaluated on every read, even if delivery has not yet run.
 SELECT b.asset_id,CASE WHEN tech.condition IN ('FAULT','FAILED') THEN 'SAFETY' ELSE 'INSPECTION' END,tech.version,tech.overdue,true,concat_ws(' · ',a.name,m.name,e.inventory_number),a.project_id,a.warehouse_id,tech.due
 FROM inventory_balance b JOIN places a ON a.tenant_id=b.tenant_id AND a.id=b.location_id
 JOIN equipment_condition tech ON tech.tenant_id=b.tenant_id AND tech.asset_id=b.asset_id
 JOIN equipment_asset e ON e.tenant_id=b.tenant_id AND e.asset_id=b.asset_id
 JOIN catalog_material m ON m.tenant_id=b.tenant_id AND m.id=b.material_id
 WHERE b.physical>0 AND (tech.condition IN ('FAULT','FAILED') OR tech.overdue)
 UNION ALL
 SELECT r.id,'RETURN_REQUEST',r.loan_version,false,false,concat_ws(' · ',m.name,e.inventory_number,l.document,r.reason),a.project_id,a.warehouse_id,r.requested
 FROM equipment_return_message r JOIN equipment_loan l ON l.tenant_id=r.tenant_id AND l.id=r.loan_id
 JOIN places a ON a.tenant_id=l.tenant_id AND a.id=l.location_id JOIN catalog_material m ON m.tenant_id=l.tenant_id AND m.id=l.material_id
 LEFT JOIN equipment_asset e ON e.tenant_id=l.tenant_id AND e.asset_id=l.asset_id
 WHERE r.current_request AND a.holder_id=${member.id}::uuid AND ${roles.some((m) => m.role === "BRG")}
 UNION ALL
 SELECT l.id,'LATE_RETURN',l.version,true,false,concat_ws(' · ',a.name,m.name,l.document),a.project_id,a.warehouse_id,l.due
 FROM equipment_loan l JOIN places a ON a.tenant_id=l.tenant_id AND a.id=l.location_id JOIN catalog_material m ON m.tenant_id=l.tenant_id AND m.id=l.material_id
 WHERE (a.reviewer OR a.holder_id=${member.id}::uuid) AND l.remaining>0 AND l.due<(now() AT TIME ZONE 'Asia/Bishkek')::date
 UNION ALL
 SELECT c.warehouse_id,'COUNT',c.version,c.due<(now() AT TIME ZONE 'Asia/Bishkek')::date,false,w.name,w.project_id,w.id,c.due FROM count_state c JOIN storage_warehouse w ON w.tenant_id=c.tenant_id AND w.id=c.warehouse_id
 WHERE c.tenant_id=${t}::uuid AND c.session_id IS NULL AND c.due<=(now() AT TIME ZONE 'Asia/Bishkek')::date
 AND EXISTS(SELECT 1 FROM places a WHERE a.warehouse_id=c.warehouse_id AND a.reviewer)
 UNION ALL
 SELECT r.id,'EXPENSE',r.version,false,false,concat_ws(' · ',a.name,m.name),a.project_id,a.warehouse_id,NULL
 FROM consumption_balance r JOIN places a ON a.tenant_id=r.tenant_id AND a.id=r.location_id JOIN catalog_material m ON m.tenant_id=r.tenant_id AND m.id=r.material_id
 WHERE ${director} AND r.remaining=0 AND r.excess>0 AND NOT r.resolved AND r.author_id<>${actor.actorId}::uuid AND NOT EXISTS(SELECT 1 FROM consumption_event e WHERE e.tenant_id=r.tenant_id AND e.report_id=r.id AND e.actor_id=${actor.actorId}::uuid)
 ${closureNotices(t, actor.actorId, roles)}
 ), notices AS (SELECT initial.*,NULL::jsonb context FROM initial
 ${keeper ? warehouseNotices(t, member.id) : Prisma.empty}
 )
 SELECT n.case_id AS "caseId",n.kind,n.version,n.overdue,n.urgent,n.subject,${viewAs ? Prisma.sql`n.project_id AS "projectId",n.warehouse_id AS "warehouseId",n.due::text AS due,p.name AS project,` : Prisma.empty}${keeper ? Prisma.sql`w.name AS warehouse,n.context,` : Prisma.empty}r.id IS NOT NULL AS read
 FROM notices n ${keeper ? Prisma.sql`LEFT JOIN storage_warehouse w ON w.tenant_id=${t}::uuid AND w.id=n.warehouse_id` : Prisma.empty} LEFT JOIN project p ON p.tenant_id=${t}::uuid AND p.id=n.project_id LEFT JOIN notice_read r ON r.tenant_id=${t}::uuid AND r.actor_id=${actor.actorId}::uuid AND r.kind=n.kind AND r.case_id=n.case_id AND r.version=n.version AND r.overdue=n.overdue
 ORDER BY n.urgent DESC,n.overdue DESC,r.id IS NOT NULL,n.kind,n.case_id`;
  return deliveryResponse.options[0].parse({
    action: "INBOX",
    actorId: actor.actorId,
    tenantId: t,
    director,
    items,
    ...(keeper
      ? {
          asOf: (
            await tx.$queryRaw<
              { at: Date }[]
            >`SELECT transaction_timestamp() AS at`
          )[0]?.at.toISOString(),
        }
      : {}),
    ...(viewAs &&
    ((viewAs === "DIR" && withHome) ||
      ((viewAs === "WH" || viewAs === "ENG") && !withHome))
      ? { closures: await closureList(tx, t, actor.actorId, viewAs, member.id) }
      : {}),
    ...(withHome ? { home: await home(tx, actor, t, member) } : {}),
  });
}
