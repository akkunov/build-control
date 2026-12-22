import { Prisma } from "../../generated/prisma/client.js";

// The storage facade passes its server-derived scope inside the same snapshot.
export async function inventorySnapshot(
  tx: Prisma.TransactionClient,
  t: string,
  allowed: Prisma.Sql,
) {
  const balances =
    await tx.$queryRaw`SELECT l.id AS "locationId",b.material_id AS "materialId",m.name,u.symbol,
sum(b.physical)::text AS physical,sum(b.held)::text AS held,
(CASE WHEN l.kind IN ('TRANSIT','SERVICE','QUARANTINE') THEN 0 ELSE sum(b.physical-b.held) END)::text AS available
FROM inventory_balance b JOIN stock_location l ON l.tenant_id=b.tenant_id AND l.id=b.location_id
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
