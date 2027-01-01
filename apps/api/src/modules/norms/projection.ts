import { Prisma } from "../../generated/prisma/client.js";

// Shared by one-project and organization-wide reads. Keep project_id in
// every join: a line and its commitments belong to one project only.
export function currentLines(t: string, p?: string, lineId?: string) {
  return Prisma.sql`SELECT l.tenant_id,l.project_id,l.id,l.work_type_id,l.zone_id,l.unit_id,r.revision,r.quantity
 FROM project_plan_line l CROSS JOIN LATERAL (
   SELECT revision,quantity FROM project_plan_revision
   WHERE (tenant_id,project_id,line_id)=(l.tenant_id,l.project_id,l.id) ORDER BY revision DESC LIMIT 1
 ) r WHERE l.tenant_id=${t}::uuid AND r.quantity>0
 ${p ? Prisma.sql`AND l.project_id=${p}::uuid` : Prisma.sql`AND EXISTS (SELECT 1 FROM project p WHERE (p.tenant_id,p.id)=(l.tenant_id,l.project_id) AND p.status='ACTIVE')`}
 ${lineId ? Prisma.sql`AND l.id=${lineId}::uuid` : Prisma.empty}`;
}

// Only the last need for this exact revision can count. An effective norm
// replaces an earlier manual input. A pending estimate is never a stock fact.
export function selectedNeeds(t: string, p?: string) {
  return Prisma.sql` latest AS (
  SELECT DISTINCT ON (n.project_id,n.line_id,n.material_id) n.project_id,n.line_id,n.material_id,n.norm_id,n.id,n.quantity,n.reason
  FROM current_lines l JOIN material_need n ON
  (n.tenant_id,n.project_id,n.line_id,n.plan_revision)=(l.tenant_id,l.project_id,l.id,l.revision)
  ORDER BY n.project_id,n.line_id,n.material_id,n.created_at DESC,n.id DESC
 ), effective AS (
  SELECT e.project_id,e.line_id,e.material_id,e.norm_id,l.quantity*e.rate*(1+e.reserve*0.01) AS qty
  FROM current_lines l JOIN effective_material_norm e ON (e.tenant_id,e.project_id,e.line_id)=(l.tenant_id,l.project_id,l.id)
  WHERE e.tenant_id=${t}::uuid ${p ? Prisma.sql`AND e.project_id=${p}::uuid` : Prisma.empty}
 ), selected AS (
  SELECT project_id,line_id,material_id,e.norm_id,h.id AS need_id,coalesce(e.qty,h.quantity) AS qty,
  CASE WHEN e.norm_id IS NULL THEN h.reason END AS reason,
  h.id IS NOT NULL AND h.norm_id IS NOT DISTINCT FROM e.norm_id AND h.quantity=coalesce(e.qty,h.quantity) AS saved
  FROM effective e FULL JOIN latest h USING(project_id,line_id,material_id)
  WHERE e.norm_id IS NOT NULL OR h.norm_id IS NULL
 )`;
}

// Input: need(project_id,line_id,material_id,quantity). The final two
// projections keep unheld warehouse stock separate from assigned segments.
export function availability(t: string, p?: string) {
  return Prisma.sql`  location_stock AS (
    SELECT coalesce(w.project_id,l.project_id) AS project_id,b.material_id,
      sum(b.physical) FILTER(WHERE l.kind IN ('ZONE','TEMP')) AS physical,
      sum(b.held) FILTER(WHERE l.kind IN ('ZONE','TEMP')) AS held,
      sum(b.physical-b.held) FILTER(WHERE l.kind='BRIGADE' AND l.project_id IS NOT NULL) AS at_crews
    FROM inventory_balance b
    JOIN stock_location l ON (l.tenant_id,l.id)=(b.tenant_id,b.location_id)
    JOIN storage_warehouse w ON (w.tenant_id,w.id)=(l.tenant_id,l.warehouse_id)
    WHERE b.tenant_id=${t}::uuid AND b.asset_id IS NULL AND l.active
      ${
        p
          ? Prisma.sql`AND (w.project_id IS NULL OR w.project_id=${p}::uuid)
      AND (l.project_id IS NULL OR l.project_id=${p}::uuid)`
          : Prisma.empty
      }
      AND b.material_id IN (SELECT material_id FROM need)
    GROUP BY coalesce(w.project_id,l.project_id),b.material_id
  ), supply AS (
    SELECT b.project_id,b.plan_line AS line_id,b.material_id,sum(b.reserved) AS reserved,
      sum(b.shortage) AS unreserved,sum(b.transit) AS transit,sum(l.pending) AS pending_loss,
      sum(c.closed) AS closed
    FROM supply_reservable b LEFT JOIN supply_losses l ON (l.tenant_id,l.line_id)=(b.tenant_id,b.id)
    LEFT JOIN LATERAL (
      SELECT sum(d.quantity) AS closed FROM supply_reservation_event e
      JOIN supply_delivery d ON (d.tenant_id,d.dispatch_id)=(e.tenant_id,e.id)
      WHERE (e.tenant_id,e.line_id)=(b.tenant_id,b.id) AND e.kind='DISPATCH' AND d.kind='CLOSE'
    ) c ON TRUE
    WHERE b.tenant_id=${t}::uuid ${p ? Prisma.sql`AND b.project_id=${p}::uuid` : Prisma.empty}
    GROUP BY b.project_id,b.plan_line,b.material_id
  ), assigned AS (
    SELECT project_id,line_id,material_id,sum(remaining) FILTER (WHERE kind<>'EXPENSE') AS allocated,
      sum(remaining) FILTER (WHERE kind='EXPENSE') AS reviewing
    FROM brigade_segment WHERE tenant_id=${t}::uuid ${p ? Prisma.sql`AND project_id=${p}::uuid` : Prisma.empty} AND kind<>'REQUEST'
    GROUP BY project_id,line_id,material_id
  ), expense AS (
    SELECT a.project_id,a.line_id,r.material_id,sum(r.posted) AS consumed FROM consumption_balance r
    JOIN project_assignment a ON (a.tenant_id,a.project_id,a.id)=(r.tenant_id,r.project_id,r.assignment_id)
    WHERE r.tenant_id=${t}::uuid ${p ? Prisma.sql`AND r.project_id=${p}::uuid` : Prisma.empty} GROUP BY a.project_id,a.line_id,r.material_id
  ), lines AS (
    SELECT n.project_id,n.material_id,n.quantity,coalesce(s.reserved,0) AS reserved,coalesce(s.unreserved,0) AS unreserved,
      coalesce(s.transit,0) AS transit,coalesce(s.closed,0) AS closed,coalesce(s.pending_loss,0) AS pending_loss,
      coalesce(a.allocated,0) AS allocated,coalesce(a.reviewing,0) AS reviewing,coalesce(e.consumed,0) AS consumed
    FROM need n LEFT JOIN supply s USING(project_id,line_id,material_id)
    LEFT JOIN assigned a USING(project_id,line_id,material_id) LEFT JOIN expense e USING(project_id,line_id,material_id)
  ), totals AS (
    SELECT project_id,material_id,sum(quantity) AS quantity,sum(reserved) AS reserved,sum(unreserved) AS unreserved,sum(transit) AS transit,
      sum(allocated) AS allocated,sum(reviewing) AS reviewing,sum(consumed) AS consumed,
      sum(closed) AS closed,sum(pending_loss) AS pending_loss,
      sum(greatest(0,quantity-reserved-transit-allocated-reviewing-consumed-closed-pending_loss)) AS remaining
    FROM lines GROUP BY project_id,material_id
  )`;
}
