import { Prisma } from "../../generated/prisma/client.js";

// The storage facade passes its server-derived scope inside the same snapshot.
export async function inventorySnapshot(
  tx: Prisma.TransactionClient,
  t: string,
  allowed: Prisma.Sql,
) {
  const balances =
    await tx.$queryRaw`SELECT l.id AS "locationId",coalesce(max(b.version) FILTER(WHERE b.asset_id IS NULL),0) AS "stockVersion",b.material_id AS "materialId",m.name,u.symbol,
(SELECT jsonb_build_object(
 'received',coalesce(sum(f.quantity) FILTER(WHERE f.to_id=l.id AND f.kind IN ('MOVE','RECEIPT')),0)::text,
 'consumed',coalesce(sum(f.quantity) FILTER(WHERE f.kind='CONSUMPTION'),0)::text,
 'returned',coalesce(sum(f.quantity) FILTER(WHERE f.from_id=l.id AND f.kind='MOVE' AND dest.kind IN ('ZONE','TEMP')),0)::text,
 'transferred',coalesce(sum(f.quantity) FILTER(WHERE f.from_id=l.id AND f.kind='MOVE' AND dest.kind NOT IN ('ZONE','TEMP')),0)::text)
 FROM inventory_fact f LEFT JOIN stock_location dest ON dest.tenant_id=f.tenant_id AND dest.id=f.to_id
 WHERE f.tenant_id=l.tenant_id AND f.material_id=b.material_id AND (f.to_id=l.id OR f.from_id=l.id) AND l.kind='BRIGADE') AS totals,
 (SELECT coalesce(sum(s.disputes),0)::int FROM supply_transfer s JOIN supply_line sl ON sl.tenant_id=s.tenant_id AND sl.id=s.line_id JOIN supply_request r ON r.tenant_id=sl.tenant_id AND r.id=sl.request_id WHERE s.tenant_id=l.tenant_id AND s.recipient_id=l.brigade_id AND r.project_id=l.project_id AND s.material_id=b.material_id) AS disputes,
 (SELECT jsonb_build_object('allocated',trim_scale(coalesce(sum(a.remaining) FILTER(WHERE a.kind NOT IN ('REQUEST','EXPENSE')),0))::text,
 'expense',trim_scale(coalesce(sum(a.remaining) FILTER(WHERE a.kind='EXPENSE'),0))::text,
 'works',coalesce(jsonb_agg(jsonb_build_object('id',a.id,'work',a.segment,'quantity',trim_scale(a.remaining)::text,'state',CASE a.kind WHEN 'REQUEST' THEN 'PENDING' WHEN 'EXPENSE' THEN 'EXPENSE' ELSE 'ALLOCATED' END) ORDER BY a.created_at,a.id),'[]'))
 FROM brigade_segment a WHERE a.tenant_id=l.tenant_id AND a.location_id=l.id AND a.material_id=b.material_id AND a.remaining>0) AS allocation,
sum(b.physical)::text AS physical,sum(b.held)::text AS held,
(CASE WHEN l.kind IN ('TRANSIT','SERVICE','QUARANTINE') THEN 0 ELSE sum(CASE WHEN tech.blocked THEN 0 ELSE b.physical-b.held END) END)::text AS available
FROM inventory_balance b LEFT JOIN equipment_condition tech ON tech.tenant_id=b.tenant_id AND tech.asset_id=b.asset_id JOIN stock_location l ON l.tenant_id=b.tenant_id AND l.id=b.location_id
JOIN catalog_material m ON m.tenant_id=b.tenant_id AND m.id=b.material_id
JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
WHERE l.tenant_id=${t}::uuid AND ${allowed} GROUP BY l.tenant_id,l.id,b.material_id,m.name,u.symbol
ORDER BY l.id,m.name,b.material_id`;
  const movements =
    await tx.$queryRaw`SELECT l.id AS "locationId",f.id,f.kind,m.name,u.symbol,d.reference,
to_char(d.effective_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI') AS at,
(CASE WHEN f.from_id=l.id THEN -f.quantity ELSE f.quantity END)::text AS quantity
FROM stock_location l CROSS JOIN LATERAL (
 SELECT e.id,e.kind,e.material_id,e.unit_id,e.document_id,e.quantity,e.from_id
 FROM inventory_fact e JOIN inventory_document h ON e.tenant_id=h.tenant_id AND e.document_id=h.id
 WHERE e.tenant_id=l.tenant_id AND (e.from_id=l.id OR e.to_id=l.id) AND e.kind NOT IN ('HOLD','RELEASE')
 ORDER BY h.posted_at DESC,e.id LIMIT 30
) f JOIN inventory_document d ON d.tenant_id=l.tenant_id AND d.id=f.document_id
JOIN catalog_material m ON m.tenant_id=l.tenant_id AND m.id=f.material_id
JOIN catalog_measurement_unit u ON u.tenant_id=l.tenant_id AND u.id=f.unit_id
WHERE l.tenant_id=${t}::uuid AND ${allowed} ORDER BY d.posted_at DESC,f.id`;
  return { balances, movements };
}
