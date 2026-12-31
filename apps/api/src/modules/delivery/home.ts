import { homeSnapshot } from "@build-control/contracts/access";
import { Prisma } from "../../generated/prisma/client.js";
import { type Identity } from "../access/service.js";
import { type Role } from "../access/matrix.js";
import { workResources, workSummary } from "../projects/home.js";
import { scope } from "../transfers/custody.js";

type Tx = Prisma.TransactionClient;
type Member = { role: Role; id: string };
const sql = Prisma.sql;

async function warehouses(tx: Tx, t: string, member: string) {
  return tx.$queryRaw<{ id: string }[]>`
 SELECT w.id,w.name,p.id AS "projectId",p.name AS project,false AS additional,
 EXISTS(SELECT 1 FROM stock_location a WHERE a.tenant_id=w.tenant_id AND a.warehouse_id=w.id) AS "hasLocations"
 FROM storage_warehouse w LEFT JOIN project p ON p.tenant_id=w.tenant_id AND p.id=w.project_id
 WHERE w.tenant_id=${t}::uuid AND EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=w.tenant_id AND a.resource_id=w.id
 AND a.role='WH' AND a.kind='warehouse' AND a.membership_id=${member}::uuid AND a.active)
 ORDER BY w.name,w.id`;
}

// Read current balances only. Do not expire holds, post movements or advance a
// transfer as a side effect of polling a home screen.
async function supplySummary(
  tx: Tx,
  t: string,
  m: Member,
  resources: { id: string }[],
) {
  if (!resources.length) return [];
  const ids = Prisma.join(resources.map((r) => sql`${r.id}::uuid`));
  const allowed =
    m.role === "WH"
      ? sql`r.warehouse_id IN (${ids})`
      : m.role === "BRG"
        ? sql`r.recipient_id IN (${ids})`
        : sql`r.project_id IN (${ids})`;
  const parts: Prisma.Sql[] = [];
  if (m.role !== "WH") {
    parts.push(sql`SELECT r.id,e.state AS kind,p.id AS project_id,p.name AS project,NULL::uuid AS warehouse_id,
 r.reason AS name,CASE WHEN ${m.role === "BRG"} AND e.state='REVIEW' AND e.version>2 THEN NULL ELSE e.reason END AS detail,NULL::text AS document,r.due,NULL::numeric AS quantity,NULL::numeric AS reserved,NULL::text AS unit,'REQUEST' AS source
 FROM supply_request r JOIN supply_current e ON e.tenant_id=r.tenant_id AND e.request_id=r.id
 JOIN project p ON p.tenant_id=r.tenant_id AND p.id=r.project_id AND p.status='ACTIVE'
 WHERE r.tenant_id=${t}::uuid AND ${allowed} AND e.state IN ('SUBMITTED','NEEDS_REVISION','REVIEW')
 AND e.evidence->>'replyBy' IS NULL AND (${m.role !== "DIR"} OR EXISTS(SELECT 1 FROM supply_event h WHERE h.tenant_id=r.tenant_id AND h.request_id=r.id AND h.state='REVIEW'))`);
  }
  if (m.role === "WH") {
    parts.push(sql`SELECT l.id,'ISSUE' AS kind,p.id AS project_id,p.name AS project,r.warehouse_id,c.name,w.name AS detail,NULL::text AS document,r.due,l.outstanding AS quantity,
 coalesce((SELECT sum(h.remaining) FROM supply_hold h WHERE h.tenant_id=l.tenant_id AND h.line_id=l.id AND h.remaining>0 AND h.expires_at>transaction_timestamp()),0) AS reserved,u.symbol AS unit,'REQUEST' AS source
 FROM supply_reservable l JOIN supply_request r ON r.tenant_id=l.tenant_id AND r.id=l.request_id
 JOIN storage_warehouse w ON w.tenant_id=r.tenant_id AND w.id=r.warehouse_id
 JOIN catalog_material c ON c.tenant_id=l.tenant_id AND c.id=l.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=l.tenant_id AND u.id=l.unit_id
 JOIN project p ON p.tenant_id=r.tenant_id AND p.id=r.project_id
 WHERE r.tenant_id=${t}::uuid AND ${allowed} AND l.state='APPROVED' AND l.outstanding>0`);
    parts.push(sql`SELECT s.id,'CASE',p.id,p.name,a.warehouse_id,c.name,s.reason,s.document,NULL,s.quantity,NULL,u.symbol,'CASE' AS source
 FROM stock_case_state s JOIN stock_location a ON a.tenant_id=s.tenant_id AND a.id=s.location_id
 LEFT JOIN project p ON p.tenant_id=a.tenant_id AND p.id=a.project_id
 JOIN catalog_material c ON c.tenant_id=s.tenant_id AND c.id=s.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=s.tenant_id AND u.id=s.unit_id
 WHERE s.tenant_id=${t}::uuid AND (${scope(m, "a")}) AND s.stage NOT IN ('CLOSED','RESOLVED')`);
  }
  if (m.role !== "DIR") {
    parts.push(sql`SELECT d.id,'TRANSIT',p.id,p.name,${m.role === "WH" ? sql`r.warehouse_id` : sql`NULL::uuid`},c.name,b.label,d.document,r.due,d.remaining,NULL,u.symbol,'DISPATCH' AS source
 FROM supply_transfer d JOIN supply_line l ON l.tenant_id=d.tenant_id AND l.id=d.line_id
 JOIN supply_request r ON r.tenant_id=l.tenant_id AND r.id=l.request_id
 JOIN project p ON p.tenant_id=r.tenant_id AND p.id=r.project_id
 JOIN project_brigade b ON b.tenant_id=r.tenant_id AND b.id=r.recipient_id
 JOIN catalog_material c ON c.tenant_id=d.tenant_id AND c.id=d.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=d.tenant_id AND u.id=d.unit_id
 WHERE d.tenant_id=${t}::uuid AND d.remaining>0 AND ${allowed}`);
  }
  if (m.role === "WH" || m.role === "BRG") {
    // Only a named holder with a current grant can receive a shipped move.
    // Outgoing and incoming legs share a move id and are counted once.
    const incoming = sql`(${scope(m, "b")} AND b.holder_id=${m.id}::uuid AND (b.brigade_id IS NULL)=${m.role === "WH"})`;
    parts.push(sql`SELECT s.id,CASE WHEN ${incoming} THEN 'RECEIVE' ELSE 'TRANSIT' END,p.id,p.name,
 CASE WHEN ${m.role === "WH"} THEN CASE WHEN ${incoming} THEN b.warehouse_id ELSE a.warehouse_id END END,
 c.name,concat_ws(' → ',a.name,b.name),s.document,NULL,s.remaining,NULL,u.symbol,'MOVEMENT' AS source
 FROM custody_state s JOIN stock_location a ON a.tenant_id=s.tenant_id AND a.id=s.from_id
 JOIN stock_location b ON b.tenant_id=s.tenant_id AND b.id=s.target_id
 LEFT JOIN project p ON p.tenant_id=s.tenant_id AND p.id=CASE WHEN ${incoming} THEN b.project_id ELSE a.project_id END
 JOIN catalog_material c ON c.tenant_id=s.tenant_id AND c.id=s.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=s.tenant_id AND u.id=s.unit_id
 WHERE s.tenant_id=${t}::uuid AND s.shipped AND NOT s.canceled AND s.remaining>0
 AND (${incoming} OR (${scope(m, "a")} AND (a.brigade_id IS NULL)=${m.role === "WH"}))`);
  }
  return tx.$queryRaw(sql`SELECT id,kind,project_id AS "projectId",project,warehouse_id AS "warehouseId",name,detail,document,
 due::text,trim_scale(quantity)::text AS quantity,trim_scale(reserved)::text AS reserved,unit,source
 FROM (${Prisma.join(parts, " UNION ALL ")}) summary ORDER BY summary.due,kind,id`);
}

export async function home(tx: Tx, actor: Identity, t: string, member: Member) {
  const [{ now }] = await tx.$queryRaw<
    [{ now: Date }]
  >`SELECT transaction_timestamp() AS now`;
  const role = member.role;
  const { resources, denied } =
    role === "WH"
      ? { resources: await warehouses(tx, t, member.id), denied: [] }
      : await workResources(tx, actor, t, role, member.id, now);
  const tasks =
    role === "WH"
      ? []
      : await workSummary(tx, t, actor, role, resources, denied);
  const supply = await supplySummary(tx, t, member, resources);
  return homeSnapshot.parse({
    role,
    asOf: now.toISOString(),
    resources,
    tasks,
    supply,
  });
}
