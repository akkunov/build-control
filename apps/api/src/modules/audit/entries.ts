import { Prisma } from "../../generated/prisma/client.js";

// Keep private attachment metadata, idempotency keys, raw receipts, report contents
// and delegation policy JSON out of the projection. Every join includes the tenant.
export function auditEntries(tenant: string, asOf: string) {
  return Prisma.sql`
  scoped AS (
    SELECT a.id,a.tenant_id,a.actor_id,a.actor_role,a.operation,a.version,a.fact_id,a.scope_id,a.occurred_at,
      a.result->>'state' AS state,a.result->>'outcome' AS outcome,a.result->>'quantity' AS quantity,
      CASE WHEN a.operation IN ('norms.SAVE_PLAN','norms.REPLENISH','norms.CONSOLIDATE') THEN a.result->>'saved' END AS saved,
      CASE WHEN a.operation IN ('plans.write','catalog.write') THEN a.result->>'added' END AS imported,
      CASE WHEN a.operation='plans.write' THEN (a.result->>'id')::uuid END AS plan_id,
      split_part(a.operation,'.',1) AS domain,split_part(a.operation,'.',2) AS verb
    FROM command_audit a
    WHERE a.tenant_id=${tenant}::uuid AND a.occurred_at<=${asOf}::timestamptz
      AND a.operation NOT IN ('attachment.upload','delivery.READ')
  ), facts AS (
    SELECT a.id,a.occurred_at,a.operation,a.version,a.actor_role::text AS role,
      a.actor_id,coalesce(pe.detail->>'actor',u.display_name) AS actor_name,
      target.user_id AS target_id,tu.display_name AS target_name,coalesce(p.id,ar.id) AS project_id,coalesce(p.name,ar.label) AS project_name, target.id AS membership_id,
      brig.id AS brigade_id,brig.label AS brigade_name,
      CASE WHEN a.domain='access' THEN 'SETTINGS'
           WHEN a.domain='delivery' THEN 'REPORTS'
           WHEN a.domain='projects' AND pe.kind NOT LIKE '%CLOSURE' THEN 'PROJECTS'
           WHEN a.domain IN ('plans','norms') OR ws.id IS NOT NULL OR wr.id IS NOT NULL THEN 'WORK'
           WHEN a.domain IN ('brigades','allocation','consumption') THEN 'BRIGADES'
           WHEN a.domain IN ('supply','projects') OR a.verb IN ('AUTHORIZE','DECIDE_CASE','ASSIGN_REVIEWER','INVESTIGATE') THEN 'APPROVALS'
           ELSE 'STOCK' END AS section,
      CASE WHEN ae.id IS NOT NULL THEN CASE WHEN ae.payload->>'active'='false' THEN 'REVOKE'
            WHEN prev.payload->>'active'='true' THEN 'POLICY' ELSE 'GRANT' END
           WHEN pe.id IS NOT NULL THEN pe.kind
           WHEN a.operation='norms.APPROVE' THEN 'NORM_APPROVAL'
           WHEN a.imported IS NOT NULL THEN CASE WHEN a.domain='plans' THEN 'WORK_IMPORT' ELSE 'CATALOG_IMPORT' END
           WHEN pl.id IS NOT NULL THEN CASE WHEN a.version>1 THEN 'REVISE' ELSE 'PLAN' END
           WHEN we.id IS NOT NULL THEN 'WORK_TYPE'
           WHEN a.domain='plans' THEN 'UNIT'
           WHEN ws.id IS NOT NULL THEN 'SUBMISSION'
           WHEN wr.id IS NOT NULL THEN 'REVIEW'
           WHEN er.id IS NOT NULL THEN 'EXTRA'
           WHEN ed.id IS NOT NULL THEN 'EXTRA_DECISION'
           WHEN task.id IS NOT NULL THEN 'TASK'
           WHEN a.domain='brigades' THEN 'BRIGADE'
           WHEN a.domain='inventory' THEN 'POST'
           WHEN cat.id IS NOT NULL THEN CASE WHEN cat.kind='CREATE' THEN 'CATALOG_CREATE' ELSE cat.kind END
           WHEN st.id IS NOT NULL THEN st.kind
           ELSE a.verb END AS action,
      coalesce(a.state,a.outcome,sup.state,cs.resolution,delivery.kind,
        CASE WHEN ae.id IS NOT NULL THEN CASE WHEN ae.payload->>'active'='false' THEN 'REVOKED' WHEN prev.payload->>'active'='true' THEN 'UPDATED' ELSE 'ACTIVE' END
             WHEN pe.kind='CLOSE_PROJECT' THEN 'CLOSED'
             WHEN pe.kind='REJECT_CLOSURE' THEN 'REJECTED'
             WHEN wr.returned>0 THEN 'RETURNED'
             WHEN ed.id IS NOT NULL THEN CASE WHEN ed.revision IS NULL THEN 'REJECTED' ELSE 'APPROVED' END
             WHEN a.verb='EXPORT' THEN 'REQUESTED' END,'DONE') AS outcome,
      coalesce(a.domain='stock' OR a.verb IN ('DAMAGED','LOSS','ISOLATE','REFUSE','REPORT_MISMATCH','REPORT_FAULT','QUARANTINE_ASSET','REJECT','REJECT_CLOSURE','INTERRUPT_ZONE')
        OR a.outcome IN ('DAMAGED','LOSS','ISOLATE','REFUSED')
        OR (delivery.id IS NOT NULL AND EXISTS (
          SELECT 1 FROM supply_delivery x WHERE x.tenant_id=a.tenant_id AND x.dispatch_id=delivery.dispatch_id
          AND x.version<=delivery.version AND x.kind IN ('REFUSE','DAMAGED','LOSS')))
        OR (step.id IS NOT NULL AND EXISTS (
          SELECT 1 FROM custody_step x WHERE x.tenant_id=a.tenant_id AND x.move_id=step.move_id AND x.version<=step.version AND x.kind='ISOLATE'))
        OR wr.returned>0 OR task.obstacle IS NOT NULL
        OR (ce.id IS NOT NULL AND EXISTS (
          SELECT 1 FROM count_event e JOIN count_line cl ON cl.tenant_id=e.tenant_id AND cl.event_id=e.id
          WHERE e.tenant_id=a.tenant_id AND e.session_id=ce.session_id AND e.warehouse_id=ce.warehouse_id
            AND e.version<=ce.version AND cl.actual<>cl.expected)),false) AS deviation,
      coalesce(CASE WHEN a.imported IS NOT NULL OR a.saved IS NOT NULL THEN a.fact_id END,ae.resource_id,pe.project_id,a.plan_id,task.assignment_id,ce.session_id,
        disp.id,sr.request_id,sup.request_id,mv.id,sc.id,job.id,doc.id,al.assignment_id,cr.assignment_id,
        CASE WHEN a.domain='brigades' OR external_receipt.id IS NOT NULL THEN a.fact_id END,a.scope_id) AS source_id,
      CASE WHEN ae.id IS NOT NULL THEN concat_ws('/',ae.membership_id,ae.role,ae.kind)
           WHEN disp.id IS NOT NULL THEN 'dispatch' WHEN mv.id IS NOT NULL THEN 'move'
           WHEN sr.id IS NOT NULL OR sup.id IS NOT NULL THEN 'request'
           WHEN ce.id IS NOT NULL THEN 'count' ELSE a.domain END AS family,
      coalesce(external_receipt.document,delivery.document,disp.document,early_issue.document,mismatch.document,step.document,mv.document,cs.document,sc.document,ce.document,st.document,doc.reference,ext.document,req.document,dec.document,svc.document) AS document,
      CASE WHEN a.imported IS NULL THEN coalesce(receiving.name,we.snapshot->>'label',wt.label,brig.label,job.query->>'report',mat.name,loc.name,
        CASE WHEN ae.id IS NOT NULL THEN ae.role::text END) END AS subject,
      coalesce(nr.verification_basis,mn.reason,ae.payload->>'reason',pe.detail->>'reason',we.reason,task.obstacle,wr.reason,er.reason,ed.reason,
        external_receipt.reason,delivery.reason,early.reason,mismatch.reason,step.reason,mv.reason,cs.reason,sc.reason,ce.reason,st.reason,sup.reason,
        al.reason,cons.reason,ext.reason,req.reason,dec.reason,svc.reason) AS reason,
      coalesce(CASE WHEN ae.payload->>'active'='true' AND prev.payload->>'active'='true' THEN
        (SELECT string_agg(concat_ws(' ',v->>'absolute',v->>'unit'),', ') FROM jsonb_array_elements(prev.payload->'policies') v WHERE v ? 'absolute') END, prev.payload->>'active',CASE WHEN pe.kind='ASSIGN_FOREMAN' THEN pe.detail->>'prior' END,
        pe.detail->>'oldName',old.quantity::text,req.current_due::text,requested.current_due::text) AS before,
      coalesce(a.saved,nr.rate::text,mn.quantity::text,a.imported,CASE WHEN ae.payload->>'active'='true' THEN
        (SELECT string_agg(concat_ws(' ',v->>'absolute',v->>'unit'),', ') FROM jsonb_array_elements(ae.payload->'policies') v WHERE v ? 'absolute') END,ae.payload->>'active',CASE WHEN pe.kind='ASSIGN_FOREMAN' THEN pe.detail->>'next' END,
        pe.detail->>'name',rev.quantity::text,req.requested_due::text,
        CASE WHEN dec.approved THEN requested.requested_due::text ELSE requested.current_due::text END,ext.due::text,ws.quantity::text,wr.accepted::text,
        er.quantity::text,al.quantity::text,cons.quantity::text,a.quantity) AS after,
      ce.id AS count_id
    FROM scoped a JOIN iam_user u ON u.id=a.actor_id
    LEFT JOIN access_event ae ON a.domain='access' AND ae.tenant_id=a.tenant_id AND ae.id=a.fact_id
    LEFT JOIN access_event prev ON prev.tenant_id=ae.tenant_id AND prev.membership_id=ae.membership_id
      AND prev.role=ae.role AND prev.kind=ae.kind AND prev.resource_id=ae.resource_id AND prev.version=ae.version-1
    LEFT JOIN project_event pe ON a.domain='projects' AND pe.tenant_id=a.tenant_id AND pe.id=a.fact_id
    LEFT JOIN project_work_event we ON a.domain='plans' AND we.tenant_id=a.tenant_id AND we.id=a.fact_id
    LEFT JOIN project_plan_line pl ON pl.tenant_id=a.tenant_id AND pl.project_id=a.scope_id AND pl.id=a.plan_id
    LEFT JOIN project_work_type wt ON wt.tenant_id=pl.tenant_id AND wt.id=pl.work_type_id
    LEFT JOIN project_plan_revision rev ON rev.tenant_id=pl.tenant_id AND rev.line_id=pl.id AND rev.project_id=pl.project_id AND rev.revision=a.version
    LEFT JOIN project_plan_revision old ON old.tenant_id=pl.tenant_id AND old.line_id=pl.id AND old.project_id=pl.project_id AND old.revision=a.version-1
    LEFT JOIN project_assignment_event task ON a.domain='brigades' AND task.tenant_id=a.tenant_id AND task.id=a.fact_id
    LEFT JOIN project_assignment pa ON pa.tenant_id=task.tenant_id AND pa.project_id=task.project_id AND pa.id=task.assignment_id
    LEFT JOIN project_brigade brig ON a.domain='brigades' AND brig.tenant_id=a.tenant_id AND brig.id=coalesce(pa.brigade_id,a.fact_id)
    LEFT JOIN work_submission ws ON ws.tenant_id=task.tenant_id AND ws.id=task.id
    LEFT JOIN work_review wr ON wr.tenant_id=task.tenant_id AND wr.id=task.id
    LEFT JOIN extra_request er ON er.tenant_id=task.tenant_id AND er.id=task.id
    LEFT JOIN extra_decision ed ON ed.tenant_id=task.tenant_id AND ed.id=task.id
    LEFT JOIN supply_event sup ON a.domain='supply' AND sup.tenant_id=a.tenant_id AND sup.id=a.fact_id
    LEFT JOIN supply_external external_receipt ON a.operation='transfer.EXTERNAL' AND external_receipt.tenant_id=a.tenant_id AND external_receipt.id=a.fact_id
    LEFT JOIN supply_delivery delivery ON a.domain='transfer' AND delivery.tenant_id=a.tenant_id AND delivery.id=a.fact_id
    LEFT JOIN supply_reservation_event res ON a.domain IN ('reservation','transfer') AND res.tenant_id=a.tenant_id AND res.id=coalesce(delivery.dispatch_id,a.fact_id)
    LEFT JOIN supply_dispatch disp ON disp.tenant_id=res.tenant_id AND disp.id=res.id
    LEFT JOIN supply_line sr ON sr.tenant_id=res.tenant_id AND sr.id=res.line_id
    LEFT JOIN supply_request supply ON supply.tenant_id=a.tenant_id AND supply.id=coalesce(sr.request_id,sup.request_id)
    LEFT JOIN equipment_return_check mismatch ON a.operation='custody.REPORT_MISMATCH' AND (mismatch.tenant_id,mismatch.id)=(a.tenant_id,a.fact_id)
    LEFT JOIN equipment_return_request early ON a.operation='equipment.REQUEST_RETURN' AND (early.tenant_id,early.id)=(a.tenant_id,a.fact_id)
    LEFT JOIN equipment_issue early_issue ON (early_issue.tenant_id,early_issue.id)=(early.tenant_id,early.loan_id)
    LEFT JOIN custody_step step ON a.domain='custody' AND step.tenant_id=a.tenant_id AND step.id=a.fact_id
    LEFT JOIN custody_move mv ON a.domain='custody' AND mv.tenant_id=a.tenant_id AND mv.id=coalesce(step.move_id,mismatch.move_id,a.fact_id)
    LEFT JOIN stock_case_event cs ON a.domain='stock' AND cs.tenant_id=a.tenant_id AND cs.id=a.fact_id
    LEFT JOIN stock_case sc ON a.domain='stock' AND sc.tenant_id=a.tenant_id AND sc.id=coalesce(cs.case_id,a.fact_id)
    LEFT JOIN count_event ce ON a.domain='storage' AND ce.tenant_id=a.tenant_id AND ce.id=a.fact_id
    LEFT JOIN storage_event st ON a.domain='storage' AND st.tenant_id=a.tenant_id AND st.id=a.fact_id
    LEFT JOIN catalog_event cat ON a.domain='catalog' AND cat.tenant_id=a.tenant_id AND cat.id=a.fact_id
    LEFT JOIN inventory_document doc ON a.domain='inventory' AND doc.tenant_id=a.tenant_id AND doc.id=a.fact_id
    LEFT JOIN equipment_extension ext ON a.domain='equipment' AND ext.tenant_id=a.tenant_id AND ext.id=a.fact_id
    LEFT JOIN equipment_extension_request req ON a.domain='equipment' AND req.tenant_id=a.tenant_id AND req.id=a.fact_id
    LEFT JOIN equipment_extension_decision dec ON a.domain='equipment' AND dec.tenant_id=a.tenant_id AND dec.id=a.fact_id
    LEFT JOIN equipment_extension_request requested ON requested.tenant_id=dec.tenant_id AND requested.id=dec.request_id AND requested.loan_id=dec.loan_id
    LEFT JOIN equipment_service_event svc ON a.domain='equipment' AND svc.tenant_id=a.tenant_id AND svc.id=a.fact_id
    LEFT JOIN brigade_allocation al ON a.domain='allocation' AND al.tenant_id=a.tenant_id AND al.id=a.fact_id
    LEFT JOIN consumption_event cons ON a.domain='consumption' AND cons.tenant_id=a.tenant_id AND cons.id=a.fact_id
    LEFT JOIN consumption_report cr ON cr.tenant_id=cons.tenant_id AND cr.id=cons.report_id
    LEFT JOIN report_job job ON a.operation='delivery.EXPORT' AND job.tenant_id=a.tenant_id AND job.id=a.fact_id
    LEFT JOIN inventory_fact movement ON movement.tenant_id=a.tenant_id AND movement.id=coalesce(external_receipt.fact_id,step.fact_id,mv.hold_id,delivery.fact_id)
    LEFT JOIN stock_location loc ON loc.tenant_id=a.tenant_id AND loc.id=coalesce(ce.location_id,early_issue.location_id,mv.target_id,sc.location_id,st.target_id,svc.location_id,movement.to_id,movement.from_id)
    LEFT JOIN material_norm nr ON a.operation='norms.APPROVE' AND (nr.tenant_id,nr.id)=(a.tenant_id,a.fact_id)
    LEFT JOIN replenishment_tracking tracked ON a.operation='norms.TRACK' AND (tracked.tenant_id,tracked.revision_id)=(a.tenant_id,a.fact_id)
    LEFT JOIN replenishment_revision draft ON (draft.tenant_id,draft.id)=(tracked.tenant_id,tracked.revision_id)
    LEFT JOIN storage_warehouse receiving ON (receiving.tenant_id,receiving.id)=(tracked.tenant_id,tracked.warehouse_id)
    LEFT JOIN material_need mn ON a.operation IN ('norms.CALCULATE','norms.MANUAL') AND (mn.tenant_id,mn.id)=(a.tenant_id,a.fact_id)
    LEFT JOIN catalog_material mat ON mat.tenant_id=a.tenant_id AND mat.id=coalesce(nr.material_id,mn.material_id,sr.material_id,early_issue.material_id,sc.material_id,al.material_id,cr.material_id,cat.target_id,movement.material_id)
    LEFT JOIN project p ON p.tenant_id=a.tenant_id AND p.id=coalesce(CASE WHEN a.operation IN ('norms.SAVE_PLAN','norms.REPLENISH') THEN a.scope_id END,draft.project_id,nr.project_id,mn.project_id,pe.project_id,task.project_id,pl.project_id,
      supply.project_id,al.project_id,cr.project_id,loc.project_id,ae.resource_id,(job.query->>'projectId')::uuid)
    LEFT JOIN access_resource ar ON ar.tenant_id=ae.tenant_id AND ae.kind='project' AND ar.kind='project' AND ar.id=ae.resource_id
    LEFT JOIN iam_membership target ON target.tenant_id=a.tenant_id AND target.id=coalesce(ae.membership_id,
      CASE WHEN pe.kind='ASSIGN_FOREMAN' THEN pe.next_foreman END,st.successor_id)
    LEFT JOIN iam_user tu ON tu.id=target.user_id
  )`;
}
