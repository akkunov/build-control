import { Prisma } from "../../generated/prisma/client.js";
import type { memberships } from "../access/service.js";
import { scope } from "./custody.js";

type Member = Awaited<ReturnType<typeof memberships>>[number];

// Only addresses are exposed for the receiving party. The command rechecks
// both holders, their assignments, stock, demand and version under lock.
export async function stockOptions(
  tx: Prisma.TransactionClient,
  t: string,
  roles: Member[],
) {
  const local = roles.filter((m) => m.role === "WH" || m.role === "BRG");
  if (!local.length) return [];
  const sources = Prisma.join(
    local.map(
      (m) => Prisma.sql`(a.holder_id=${m.id}::uuid AND
    ((a.brigade_id IS NULL AND ${m.role}::text='WH') OR (a.brigade_id IS NOT NULL AND ${m.role}::text='BRG'))
    AND ${scope(m, "a")})`,
    ),
    " OR ",
  );
  const recipient = Prisma.sql`b.holder_id`;
  const sameScope = Prisma.join(
    local.map((m) => scope(m, "b")),
    " OR ",
  );
  return tx.$queryRaw`SELECT a.id AS "locationId",x.material_id AS "materialId",x.asset_id AS "assetId",
 m.name,u.symbol AS unit,u.scale,e.inventory_number AS number,concat_ws(' · ',p.name,w.name,a.name) AS location,a.kind,
 x.physical::text,x.held::text,
 EXISTS(SELECT 1 FROM count_zone z WHERE z.tenant_id=a.tenant_id AND z.location_id=a.id AND z.step='LOCK_ZONE') AS counting,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'name',q.name) ORDER BY q.name,q.id)
   FROM stock_location q WHERE a.kind IN ('ZONE','TEMP') AND x.asset_id IS NULL
   AND q.tenant_id=a.tenant_id AND q.warehouse_id=a.warehouse_id AND q.holder_id=a.holder_id AND q.project_id IS NOT DISTINCT FROM a.project_id
   AND q.kind='QUARANTINE' AND q.active AND q.successor_id IS NULL
   AND NOT EXISTS(SELECT 1 FROM count_zone z WHERE z.tenant_id=q.tenant_id AND z.location_id=q.id AND z.step='LOCK_ZONE')),'[]') AS isolation,
 (CASE WHEN (coalesce(ec.blocked,false) AND a.kind<>'BRIGADE') OR a.kind='QUARANTINE' THEN 0 ELSE x.physical-x.held END)::text AS available,
 x.version,m.usage_type='RETURNABLE' AS returnable,coalesce(dest.options,'[]') AS targets
 FROM stock_location a JOIN inventory_balance x ON x.tenant_id=a.tenant_id AND x.location_id=a.id AND x.physical>0
 JOIN catalog_material m ON m.tenant_id=x.tenant_id AND m.id=x.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 JOIN storage_warehouse w ON w.tenant_id=a.tenant_id AND w.id=a.warehouse_id
 LEFT JOIN project p ON p.tenant_id=a.tenant_id AND p.id=a.project_id
 LEFT JOIN equipment_asset e ON e.tenant_id=x.tenant_id AND e.asset_id=x.asset_id
 LEFT JOIN equipment_condition ec ON ec.tenant_id=x.tenant_id AND ec.asset_id=x.asset_id
 LEFT JOIN LATERAL (
 SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',concat_ws(' · ',dp.name,dw.name,b.name),'lineId',need.id,
 'brigade',b.brigade_id IS NOT NULL,'transit',via.places) ORDER BY b.name,b.id,need.id) AS options
 FROM stock_location b
 JOIN storage_warehouse dw ON dw.tenant_id=b.tenant_id AND dw.id=b.warehouse_id
 LEFT JOIN project dp ON dp.tenant_id=b.tenant_id AND dp.id=b.project_id
 JOIN iam_membership r ON r.tenant_id=b.tenant_id AND r.id=b.holder_id AND r.is_active
 JOIN iam_user person ON person.id=r.user_id AND person.is_active
 CROSS JOIN LATERAL (SELECT a.project_id IS NOT NULL AND b.project_id IS NOT NULL AND a.project_id<>b.project_id AS other_project) boundary
 LEFT JOIN LATERAL (
   SELECT z.id FROM supply_reservable z JOIN supply_request sr ON sr.tenant_id=z.tenant_id AND sr.id=z.request_id
   WHERE boundary.other_project AND z.tenant_id=a.tenant_id AND z.material_id=x.material_id AND z.project_id=b.project_id AND z.state='APPROVED' AND z.shortage>0
   AND (sr.recipient_id=b.brigade_id OR (b.brigade_id IS NULL AND sr.warehouse_id=b.warehouse_id))
 ) need ON TRUE
 CROSS JOIN LATERAL (
   SELECT jsonb_agg(jsonb_build_object('id',v.id,'name',concat_ws(' · ',vw.name,v.name)) ORDER BY v.name,v.id) AS places
   FROM stock_location v JOIN storage_warehouse vw ON vw.tenant_id=v.tenant_id AND vw.id=v.warehouse_id
   WHERE v.tenant_id=a.tenant_id AND v.warehouse_id IN(a.warehouse_id,b.warehouse_id) AND v.kind='TRANSIT' AND v.active
 ) via
 WHERE b.tenant_id=a.tenant_id AND b.active AND b.successor_id IS NULL AND b.holder_id<>a.holder_id AND b.kind IN ('ZONE','TEMP','BRIGADE')
 AND (NOT coalesce(ec.blocked,false) OR (a.kind='BRIGADE' AND b.brigade_id IS NULL AND EXISTS(SELECT 1 FROM stock_location iso WHERE iso.tenant_id=b.tenant_id AND iso.warehouse_id=b.warehouse_id AND iso.kind='QUARANTINE' AND iso.active)))
 AND a.kind<>'QUARANTINE' AND via.places IS NOT NULL AND (b.project_id IS NULL OR dp.status='ACTIVE')
 AND (b.warehouse_id=a.warehouse_id OR b.project_id=a.project_id OR (b.project_id IS NULL AND b.brigade_id IS NULL) OR (${sameScope}))
 AND ((boundary.other_project AND need.id IS NOT NULL AND (${sameScope})) OR (NOT boundary.other_project AND (a.brigade_id IS NOT NULL OR b.brigade_id IS NULL)))
 AND EXISTS(SELECT 1 FROM iam_membership_role mr WHERE mr.tenant_id=b.tenant_id AND mr.membership_id=b.holder_id AND
 ((mr.role='WH' AND b.brigade_id IS NULL AND ${scope({ id: recipient, role: "WH" }, "b")}) OR
  (mr.role='BRG' AND b.brigade_id IS NOT NULL AND ${scope({ id: recipient, role: "BRG" }, "b")})))
 ) dest ON TRUE
 WHERE a.tenant_id=${t}::uuid AND a.active AND a.successor_id IS NULL AND a.kind IN ('BRIGADE','ZONE','TEMP','QUARANTINE')
 AND (a.project_id IS NULL OR p.status='ACTIVE') AND (${sources})
 ORDER BY m.name,a.name,x.material_id,x.asset_id,a.id`;
}
