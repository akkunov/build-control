import { Prisma } from "../../generated/prisma/client.js";

// These are active work items in the keeper's assigned locations. A read
// receipt never changes the underlying warehouse record or its version.
export function warehouseNotices(t: string, member: string) {
  const day = Prisma.sql`(transaction_timestamp() AT TIME ZONE 'Asia/Bishkek')::date`;
  return Prisma.sql`
 UNION ALL
 SELECT c.warehouse_id,'COUNT_ACTIVE',c.version,false,false,
   concat_ws(' · ',w.name,c.document),w.project_id,w.id,NULL::date,
   jsonb_strip_nulls(jsonb_build_object('document',c.document))
 FROM count_state c JOIN storage_warehouse w ON w.tenant_id=c.tenant_id AND w.id=c.warehouse_id
 WHERE c.tenant_id=${t}::uuid AND c.session_id IS NOT NULL AND EXISTS(SELECT 1 FROM places a WHERE a.warehouse_id=w.id)
 UNION ALL
 SELECT s.id,'ESCALATED',s.version,false,false,concat_ws(' · ',a.name,s.document,m.name),
   a.project_id,a.warehouse_id,NULL::date,
   jsonb_build_object('document',s.document,'quantity',trim_scale(s.quantity)::text,'unit',u.symbol)
 FROM stock_case_state s JOIN places a ON a.tenant_id=s.tenant_id AND a.id=s.location_id
 JOIN catalog_material m ON m.tenant_id=s.tenant_id AND m.id=s.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=s.tenant_id AND u.id=s.unit_id
 WHERE s.stage='ESCALATED'
 UNION ALL
 SELECT l.id,'RESERVE',l.version+1,r.due<${day},false,concat_ws(' · ',c.name,b.label,'№ '||left(l.request_id::text,8)),
   r.project_id,r.warehouse_id,r.due,
   jsonb_strip_nulls(jsonb_build_object('quantity',trim_scale(l.outstanding)::text,'unit',u.symbol,
     'reserved',trim_scale(h.held)::text,'shortage',trim_scale(l.outstanding-h.held)::text,
     'expiresAt',to_char(h.next_expiry AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
 FROM supply_reservable l JOIN supply_request r ON r.tenant_id=l.tenant_id AND r.id=l.request_id
 JOIN project_brigade b ON b.tenant_id=r.tenant_id AND b.id=r.recipient_id
 JOIN catalog_material c ON c.tenant_id=l.tenant_id AND c.id=l.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=l.tenant_id AND u.id=l.unit_id
 CROSS JOIN LATERAL (SELECT coalesce(sum(x.remaining),0) held,min(x.expires_at) next_expiry
   FROM supply_hold x WHERE x.tenant_id=l.tenant_id AND x.line_id=l.id AND x.remaining>0
     AND x.expires_at>transaction_timestamp()) h
 WHERE l.tenant_id=${t}::uuid AND l.state='APPROVED' AND l.outstanding>0
   AND EXISTS(SELECT 1 FROM places a WHERE a.warehouse_id=r.warehouse_id)
 UNION ALL
 SELECT d.id,'DISPATCH',d.version+1,r.due<${day},false,concat_ws(' · ',c.name,b.label,d.document),
   r.project_id,r.warehouse_id,r.due,
   jsonb_build_object('document',d.document,'quantity',trim_scale(d.remaining)::text,'total',trim_scale(d.shipped)::text,'unit',u.symbol)
 FROM supply_transfer d JOIN supply_line l ON l.tenant_id=d.tenant_id AND l.id=d.line_id
 JOIN supply_request r ON r.tenant_id=l.tenant_id AND r.id=l.request_id
 JOIN project_brigade b ON b.tenant_id=r.tenant_id AND b.id=r.recipient_id
 JOIN catalog_material c ON c.tenant_id=d.tenant_id AND c.id=d.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=d.tenant_id AND u.id=d.unit_id
 WHERE d.tenant_id=${t}::uuid AND d.remaining>0
   AND EXISTS(SELECT 1 FROM places a WHERE a.warehouse_id=r.warehouse_id)
 UNION ALL
 SELECT s.id,CASE WHEN b.id IS NOT NULL THEN 'INCOMING' ELSE 'OUTGOING' END,
   s.version,false,false,concat_ws(' · ',c.name,s.document,coalesce(b.name,a.name)),
   CASE WHEN b.id IS NOT NULL THEN b.project_id ELSE a.project_id END,
   coalesce(b.warehouse_id,a.warehouse_id),NULL::date,
   jsonb_build_object('document',s.document,'quantity',trim_scale(s.remaining)::text,'total',trim_scale(s.quantity)::text,'unit',u.symbol)
 FROM custody_state s
 LEFT JOIN places a ON a.tenant_id=s.tenant_id AND a.id=s.from_id AND a.brigade_id IS NULL
 LEFT JOIN places b ON b.tenant_id=s.tenant_id AND b.id=s.target_id AND b.brigade_id IS NULL AND b.holder_id=${member}::uuid
 JOIN catalog_material c ON c.tenant_id=s.tenant_id AND c.id=s.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=s.tenant_id AND u.id=s.unit_id
 WHERE s.tenant_id=${t}::uuid AND s.shipped AND NOT s.canceled AND s.remaining>0
   AND (a.id IS NOT NULL OR b.id IS NOT NULL)`;
}
