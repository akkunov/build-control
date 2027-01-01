import { Prisma } from "../../generated/prisma/client.js";

// Only explicitly listed business operations enter the director journal.
// Personal notifications, attachment metadata and report contents are private.
export function sources(tenant: string, cutoff: string) {
  return Prisma.sql`
WITH base AS MATERIALIZED (
 SELECT a.id, a.tenant_id t, a.scope_id s, a.fact_id f, a.operation,
        split_part(a.operation,'.',1) family, split_part(a.operation,'.',2) verb,
        a.occurred_at stamp, a.version, a.correlation_id correlation,
        a.actor_role "actorRole", m.id "membershipId", u.display_name actor,
        a.result->>'state' state, a.result->>'outcome' outcome,
        CASE WHEN a.operation IN ('norms.SAVE_PLAN','norms.REPLENISH','norms.CONSOLIDATE') THEN a.result->>'saved' END saved,
        CASE WHEN a.operation IN ('plans.write','catalog.write') THEN a.result->>'added' END imported,
        CASE WHEN a.operation='plans.write' THEN (a.result->>'id')::uuid END line
 FROM command_audit a
 JOIN iam_membership m ON (m.tenant_id,m.user_id)=(a.tenant_id,a.actor_id)
 JOIN iam_user u ON u.id=m.user_id
 WHERE a.tenant_id=${tenant}::uuid AND a.occurred_at<=${cutoff}::timestamptz
 AND (a.operation IN ('access.assignment','projects.write','projects.close','plans.write',
 'brigades.write','delivery.EXPORT','catalog.write','inventory.post','storage.write')
 OR split_part(a.operation,'.',1) IN ('supply','transfer','equipment','storage','reservation',
 'consumption','allocation','stock','custody','norms'))
), facts AS (
 SELECT a.id, a.stamp, a.s "scopeId", a.f "factId", a.operation, a.version,
 a.correlation,a."actorRole",a."membershipId",coalesce(p.detail->>'actor',a.actor) actor,
 CASE WHEN a.family='access' THEN 'settings'
      WHEN a.family='projects' THEN 'projects'
      WHEN a.family IN ('plans','norms') THEN 'work'
      WHEN a.family='brigades' THEN 'crews'
      WHEN a.family IN ('supply','stock') THEN 'approvals'
      WHEN a.family='delivery' THEN 'reports' ELSE 'storage' END section,
 CASE WHEN x.id IS NOT NULL THEN CASE WHEN x.payload->>'active'='false' THEN 'REVOKE'
        WHEN xp.payload->>'active'='true' THEN 'CHANGE_ACCESS' ELSE 'GRANT' END
      WHEN p.id IS NOT NULL THEN p.kind WHEN a.outcome='EXCESS' THEN 'EXCESS'
      WHEN a.operation='norms.APPROVE' THEN 'NORM_APPROVAL'
      WHEN a.imported IS NOT NULL THEN CASE WHEN a.family='plans' THEN 'WORK_IMPORT' ELSE 'CATALOG_IMPORT' END
      WHEN w.id IS NOT NULL THEN 'WORK'
      WHEN rev.line_id IS NOT NULL THEN CASE WHEN rev.revision=1 THEN 'APPROVE_PLAN' ELSE 'REVISE' END
      WHEN a.family='plans' THEN 'UNIT'
      WHEN br.id IS NOT NULL THEN 'CREATE_BRIGADE'
      WHEN extra.id IS NOT NULL THEN 'REQUEST_EXTRA' WHEN decision.id IS NOT NULL THEN 'DECIDE_EXTRA'
      WHEN wr.id IS NOT NULL THEN 'REVIEW'
      WHEN ws.id IS NOT NULL THEN 'PRESENT'
      WHEN ae.obstacle IS NOT NULL THEN 'OBSTACLE'
      WHEN ae.id IS NOT NULL THEN ae.state
      WHEN a.family='inventory' THEN 'POST'
      ELSE coalesce(st.kind,cat.kind,a.verb) END action,
 coalesce(a.state,a.outcome,sd.kind) state,
 coalesce(a.family='stock' OR a.outcome='EXCESS' OR a.verb IN ('LOSS','DAMAGED','REFUSE','REPORT_MISMATCH','REPORT_FAULT','QUARANTINE_ASSET','REJECT_EXTENSION')
 OR a.state IN ('REVIEW','REJECTED','NEEDS_REVISION') OR ae.obstacle IS NOT NULL OR wr.returned>0 OR extra.id IS NOT NULL OR decision.id IS NOT NULL
 OR p.kind='REJECT_CLOSURE' OR se.id IS NOT NULL AND EXISTS (
 SELECT 1 FROM supply_event old WHERE old.tenant_id=a.t AND old.request_id=a.s AND old.version<=a.version AND old.state='REVIEW')
 OR EXISTS (SELECT 1 FROM count_line cl WHERE cl.tenant_id=a.t AND cl.event_id=cnt.id AND cl.actual<>cl.expected),false) deviation,
 x.membership_id target, person.display_name subject,
 coalesce(p.detail->>'name',receiving.name,pr.name,resource.label,br.label,crew.label,w.snapshot->>'label',job.query->>'report',nullif(concat_ws(' → ',origin_site.name,destination_site.name),''),material.name) name,
 coalesce(pr.id,r.project_id,origin_site.id,destination_site.id) project,
 concat_ws(' ',pr.name,origin_site.name,destination_site.name,CASE WHEN x.kind='project' THEN resource.label END) sites,
 concat_ws(' ',br.label,crew.label,recipient_crew.label,sender_crew.label,destination_crew.label,CASE WHEN x.kind='crew' THEN resource.label END) crews,
 origin_site.id<>destination_site.id AS intersite,
 coalesce(sd.document,dx.document,ext.document,early_issue.document,mismatch.document,cs.document,cm.document,sc.document,sc0.document,
 cnt.document,st.document,inv.reference,es.document,wt.label,crew.label,material.name) document,
 coalesce(nr.verification_basis,mn.reason,x.payload->>'reason',p.detail->>'reason',w.reason,wr.reason,extra.reason,decision.reason,ae.obstacle,se.reason,
 sd.reason,ext.reason,early.reason,mismatch.reason,cs.reason,cm.reason,sc.reason,sc0.reason,cnt.reason,st.reason,es.reason,ce.reason) reason,
 coalesce(CASE WHEN sd.kind IN ('GOOD','DAMAGED','LOSS') THEN trim_scale(transit.shipped-delivered.prior)::text || ' ' || mu.symbol END,p.detail->>'oldName',CASE WHEN p.kind='ASSIGN_FOREMAN' THEN p.detail->>'prior' END,wp.snapshot->>'label',prev.quantity::text || ' ' || unit.symbol,
 CASE WHEN xp.id IS NOT NULL THEN xp.payload->>'active' END) "before",
 coalesce(a.saved,nr.rate::text,mn.quantity::text,a.imported,p.detail->>'name',CASE WHEN p.kind='ASSIGN_FOREMAN' THEN p.detail->>'next' END,w.snapshot->>'label',rev.quantity::text || ' ' || unit.symbol,
 x.payload->>'active',CASE WHEN sd.kind IN ('GOOD','DAMAGED','LOSS') THEN trim_scale(transit.shipped-delivered.prior-sd.quantity)::text || ' ' || mu.symbol END,trim_scale(coalesce(sd.quantity,ce.quantity,move.quantity))::text || ' ' || mu.symbol) "after",
 CASE WHEN x.id IS NOT NULL THEN concat_ws('/',a.family,x.membership_id,x.role,x.kind,x.resource_id)
      WHEN sl.request_id IS NOT NULL THEN concat_ws('/','supply',sl.request_id)
      WHEN a.saved IS NOT NULL OR a.imported IS NOT NULL OR a.family='delivery' OR a.verb IN ('EXTERNAL','REGISTER_ASSET') THEN a.id::text
      WHEN a.family='storage' AND cnt.session_id IS NULL AND cnt.id IS NOT NULL THEN a.id::text
      ELSE concat_ws('/',a.family,coalesce(ae.assignment_id,a.line,cs.move_id,cm.id,
      sc.case_id,sc0.id,cnt.session_id,a.s)) END chain
 FROM base a
 LEFT JOIN access_event x ON a.family='access' AND (x.tenant_id,x.id)=(a.t,a.f)
 LEFT JOIN access_event xp ON (xp.tenant_id,xp.generation,xp.version)=(x.tenant_id,x.generation,x.version-1)
 LEFT JOIN iam_membership recipient ON (recipient.tenant_id,recipient.id)=(a.t,x.membership_id)
 LEFT JOIN iam_user person ON person.id=recipient.user_id
 LEFT JOIN access_resource resource ON (resource.tenant_id,resource.kind,resource.id)=(a.t,x.kind,x.resource_id)
 LEFT JOIN project_event p ON a.family='projects' AND (p.tenant_id,p.id)=(a.t,a.f)
 LEFT JOIN supply_event se ON a.family='supply' AND (se.tenant_id,se.id)=(a.t,a.f)
 LEFT JOIN supply_delivery sd ON a.family='transfer' AND (sd.tenant_id,sd.id)=(a.t,a.f)
 LEFT JOIN supply_reservation_event hold ON (hold.tenant_id,hold.id)=(a.t,CASE WHEN a.family='reservation' THEN a.f ELSE sd.dispatch_id END)
 LEFT JOIN supply_line sl ON (sl.tenant_id,sl.id)=(a.t,hold.line_id)
 LEFT JOIN supply_request r ON (r.tenant_id,r.id)=(a.t,coalesce(se.request_id,sl.request_id))
 LEFT JOIN material_norm nr ON a.operation='norms.APPROVE' AND (nr.tenant_id,nr.id)=(a.t,a.f)
 LEFT JOIN replenishment_tracking tracked ON a.operation='norms.TRACK' AND (tracked.tenant_id,tracked.revision_id)=(a.t,a.f)
 LEFT JOIN replenishment_revision draft ON (draft.tenant_id,draft.id)=(tracked.tenant_id,tracked.revision_id)
 LEFT JOIN storage_warehouse receiving ON (receiving.tenant_id,receiving.id)=(tracked.tenant_id,tracked.warehouse_id)
 LEFT JOIN material_need mn ON a.operation IN ('norms.CALCULATE','norms.MANUAL') AND (mn.tenant_id,mn.id)=(a.t,a.f)
 LEFT JOIN project pr ON pr.tenant_id=a.t AND pr.id=CASE WHEN a.operation IN ('norms.SAVE_PLAN','norms.REPLENISH') THEN a.s WHEN a.family='norms' THEN coalesce(draft.project_id,nr.project_id,mn.project_id) WHEN a.family IN ('projects','plans','brigades') THEN a.s ELSE r.project_id END
 LEFT JOIN project_work_event w ON (w.tenant_id,w.work_id,w.id)=(a.t,a.line,a.f)
 LEFT JOIN project_work_event wp ON (wp.tenant_id,wp.work_id,wp.version)=(a.t,w.work_id,w.version-1)
 LEFT JOIN project_plan_revision rev ON (rev.tenant_id,rev.project_id,rev.line_id,rev.revision)=(a.t,a.s,a.line,a.version)
 LEFT JOIN project_plan_revision prev ON (prev.tenant_id,prev.project_id,prev.line_id,prev.revision)=(a.t,a.s,rev.line_id,a.version-1)
 LEFT JOIN project_plan_line pl ON (pl.tenant_id,pl.project_id,pl.id)=(a.t,a.s,rev.line_id)
 LEFT JOIN project_work_type wt ON (wt.tenant_id,wt.id)=(a.t,pl.work_type_id)
 LEFT JOIN catalog_measurement_unit unit ON (unit.tenant_id,unit.id)=(a.t,pl.unit_id)
 LEFT JOIN project_brigade br ON a.family='brigades' AND (br.tenant_id,br.id)=(a.t,a.f)
 LEFT JOIN project_assignment_event ae ON a.family='brigades' AND (ae.tenant_id,ae.id)=(a.t,a.f)
 LEFT JOIN project_assignment task ON (task.tenant_id,task.project_id,task.id)=(a.t,a.s,ae.assignment_id)
 LEFT JOIN project_brigade crew ON (crew.tenant_id,crew.id)=(a.t,task.brigade_id)
 LEFT JOIN work_review wr ON (wr.tenant_id,wr.id)=(a.t,ae.id)
 LEFT JOIN work_submission ws ON (ws.tenant_id,ws.id)=(a.t,ae.id)
 LEFT JOIN extra_request extra ON (extra.tenant_id,extra.id)=(a.t,ae.id)
 LEFT JOIN extra_decision decision ON (decision.tenant_id,decision.id)=(a.t,ae.id)
 LEFT JOIN supply_dispatch dx ON (dx.tenant_id,dx.id)=(a.t,hold.id)
 LEFT JOIN supply_transfer transit ON (transit.tenant_id,transit.id)=(a.t,sd.dispatch_id)
 LEFT JOIN LATERAL (SELECT coalesce(sum(d.quantity),0) prior FROM supply_delivery d WHERE d.tenant_id=a.t AND d.dispatch_id=sd.dispatch_id AND d.version<sd.version AND d.kind IN ('GOOD','DAMAGED','LOSS')) delivered ON sd.id IS NOT NULL
 LEFT JOIN supply_external ext ON a.operation='transfer.EXTERNAL' AND (ext.tenant_id,ext.id)=(a.t,a.f)
 LEFT JOIN equipment_return_check mismatch ON a.operation='custody.REPORT_MISMATCH' AND (mismatch.tenant_id,mismatch.id)=(a.t,a.f)
 LEFT JOIN equipment_return_request early ON a.operation='equipment.REQUEST_RETURN' AND (early.tenant_id,early.id)=(a.t,a.f)
 LEFT JOIN equipment_issue early_issue ON (early_issue.tenant_id,early_issue.id)=(early.tenant_id,early.loan_id)
 LEFT JOIN custody_step cs ON a.family='custody' AND (cs.tenant_id,cs.id)=(a.t,a.f)
 LEFT JOIN custody_move cm ON a.family='custody' AND (cm.tenant_id,cm.id)=(a.t,coalesce(cs.move_id,mismatch.move_id,a.f))
 LEFT JOIN stock_case_event sc ON a.family='stock' AND (sc.tenant_id,sc.id)=(a.t,a.f)
 LEFT JOIN stock_case sc0 ON a.family='stock' AND (sc0.tenant_id,sc0.id)=(a.t,coalesce(sc.case_id,a.f))
 LEFT JOIN count_event cnt ON a.family='storage' AND (cnt.tenant_id,cnt.id)=(a.t,a.f)
 LEFT JOIN storage_event st ON a.operation='storage.write' AND (st.tenant_id,st.id)=(a.t,a.f)
 LEFT JOIN catalog_event cat ON a.operation='catalog.write' AND (cat.tenant_id,cat.id)=(a.t,a.f)
 LEFT JOIN inventory_document inv ON a.family='inventory' AND (inv.tenant_id,inv.id)=(a.t,a.f)
 LEFT JOIN equipment_service_event es ON a.family='equipment' AND (es.tenant_id,es.id)=(a.t,a.f)
 LEFT JOIN consumption_event ce ON a.family='consumption' AND (ce.tenant_id,ce.id)=(a.t,a.f)
 LEFT JOIN inventory_fact move ON (move.tenant_id,move.id)=(a.t,coalesce(sd.fact_id,hold.fact_id,ext.fact_id,cs.fact_id,ce.fact_id))
 LEFT JOIN consumption_report cr ON a.family='consumption' AND (cr.tenant_id,cr.id)=(a.t,a.s)
 LEFT JOIN catalog_material material ON (material.tenant_id,material.id)=(a.t,coalesce(nr.material_id,mn.material_id,move.material_id,early_issue.material_id,sl.material_id,cr.material_id,sc0.material_id))
 LEFT JOIN catalog_measurement_unit mu ON (mu.tenant_id,mu.id)=(a.t,material.unit_id)
 LEFT JOIN inventory_fact initial_hold ON (initial_hold.tenant_id,initial_hold.id)=(a.t,cm.hold_id)
 LEFT JOIN stock_location source_place ON (source_place.tenant_id,source_place.id)=(a.t,coalesce(initial_hold.from_id,early_issue.location_id,cr.location_id,sc0.location_id,cnt.location_id,move.from_id))
 LEFT JOIN stock_location destination_place ON (destination_place.tenant_id,destination_place.id)=(a.t,coalesce(cm.target_id,move.to_id))
 LEFT JOIN project origin_site ON (origin_site.tenant_id,origin_site.id)=(a.t,source_place.project_id)
 LEFT JOIN project destination_site ON (destination_site.tenant_id,destination_site.id)=(a.t,destination_place.project_id)
 LEFT JOIN project_brigade recipient_crew ON (recipient_crew.tenant_id,recipient_crew.id)=(a.t,r.recipient_id)
 LEFT JOIN project_brigade sender_crew ON (sender_crew.tenant_id,sender_crew.id)=(a.t,source_place.brigade_id)
 LEFT JOIN project_brigade destination_crew ON (destination_crew.tenant_id,destination_crew.id)=(a.t,destination_place.brigade_id)
 LEFT JOIN report_job job ON a.family='delivery' AND (job.tenant_id,job.id)=(a.t,a.f)
)
`;
}
