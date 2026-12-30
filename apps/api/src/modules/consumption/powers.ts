import { Prisma } from "../../generated/prisma/client.js";
// Called only for the active primary foreman. An author's own report is never a review candidate.
export function openReports(t: string, p: string, actor: string) {
  return Prisma.sql`SELECT c.id,m.name,b.label AS detail,trim_scale(c.remaining)::text AS amount,u.symbol AS unit,c.version,
 CASE WHEN c.last_kind='CLARIFY' THEN 'CLARIFY' ELSE 'READY' END AS status
 FROM consumption_balance c JOIN catalog_material m ON m.tenant_id=c.tenant_id AND m.id=c.material_id
 JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 JOIN project_assignment x ON x.tenant_id=c.tenant_id AND x.project_id=c.project_id AND x.id=c.assignment_id
 JOIN project_brigade b ON b.tenant_id=x.tenant_id AND b.id=x.brigade_id
 WHERE c.tenant_id=${t}::uuid AND c.project_id=${p}::uuid AND c.remaining>0 AND c.author_id<>${actor}::uuid`;
}
