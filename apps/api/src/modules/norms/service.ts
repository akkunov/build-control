import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  normsPage,
  normsQuery,
  normsCommand,
  normsReceipt,
} from "@build-control/contracts/access";
import {
  projectDirector,
  projectViewer,
  type Identity,
} from "../access/service.js";
import {
  executeCommand,
  checkVersion,
  CommandError,
} from "../../common/command.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";

function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
const lineJoins = Prisma.sql` FROM project_plan_line l
 JOIN project p ON p.tenant_id=l.tenant_id AND p.id=l.project_id
 JOIN project_work_type w ON w.tenant_id=l.tenant_id AND w.id=l.work_type_id
 JOIN catalog_measurement_unit u ON u.tenant_id=l.tenant_id AND u.id=l.unit_id
 JOIN project_zone z ON z.tenant_id=l.tenant_id AND z.project_id=l.project_id AND z.id=l.zone_id
 JOIN project_floor f ON f.tenant_id=l.tenant_id AND f.project_id=l.project_id AND f.id=z.floor_id
 JOIN project_block b ON b.tenant_id=l.tenant_id AND b.project_id=l.project_id AND b.id=f.block_id`;
const label = Prisma.sql`concat_ws(' · ',p.name,b.label,f.label,z.label,w.label,u.symbol) AS label`;
export async function readNorms(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const q = normsQuery.safeParse(input);
  if (!q.success) invalid();
  const { tenantId: t, materialId: m } = q.data;
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, actor, t)).director)
        throw new CommandError(403, "FORBIDDEN");
      const [material] = await tx.$queryRaw<
        { version: number }[]
      >`SELECT version FROM catalog_material WHERE tenant_id=${t}::uuid AND id=${m}::uuid`;
      if (!material) throw new CommandError(404, "TARGET_UNAVAILABLE");
      const lines =
        await tx.$queryRaw`SELECT l.project_id AS "projectId",l.id AS "lineId",w.id AS "workId",w.version AS "workVersion",u.symbol AS "workUnit",trim_scale(r.quantity*e.rate*(1+e.reserve*0.01))::text AS estimate,${label},r.quantity::text AS volume,r.revision AS "planRevision",e.norm_id AS "normId" ${lineJoins}
 CROSS JOIN LATERAL (SELECT quantity,revision FROM project_plan_revision WHERE tenant_id=l.tenant_id AND project_id=l.project_id AND line_id=l.id ORDER BY revision DESC LIMIT 1) r
 LEFT JOIN effective_material_norm e ON e.tenant_id=l.tenant_id AND e.project_id=l.project_id AND e.line_id=l.id AND e.material_id=${m}::uuid
 WHERE l.tenant_id=${t}::uuid AND p.status='ACTIVE' AND r.quantity>0 ORDER BY p.name,b.label,f.label,z.label,w.label,l.id`;
      const revisions =
        await tx.$queryRaw`SELECT n.id,n.verification_basis AS basis,n.work_type_id AS "workId",n.project_id AS "projectId",n.line_id AS "lineId",n.revision,to_char(n.created_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY') AS date,n.rate::text,n.reserve::text,n.includes_loss AS "includesLoss",concat_ws(' · ',p.name,b.label,f.label,z.label,w.label,u.symbol) AS label,
 CASE WHEN n.line_id IS NOT NULL THEN 'LINE' WHEN n.project_id IS NOT NULL THEN 'PROJECT' ELSE 'BASE' END AS level
 FROM material_norm n JOIN project_work_type w ON w.tenant_id=n.tenant_id AND w.id=n.work_type_id
 JOIN catalog_measurement_unit u ON u.tenant_id=w.tenant_id AND u.id=w.unit_id
 LEFT JOIN project p ON p.tenant_id=n.tenant_id AND p.id=n.project_id
 LEFT JOIN project_plan_line l ON l.tenant_id=n.tenant_id AND l.project_id=n.project_id AND l.id=n.line_id
 LEFT JOIN project_zone z ON z.tenant_id=l.tenant_id AND z.project_id=l.project_id AND z.id=l.zone_id
 LEFT JOIN project_floor f ON f.tenant_id=l.tenant_id AND f.project_id=l.project_id AND f.id=z.floor_id
 LEFT JOIN project_block b ON b.tenant_id=l.tenant_id AND b.project_id=l.project_id AND b.id=f.block_id
 WHERE n.tenant_id=${t}::uuid AND n.material_id=${m}::uuid ORDER BY n.revision DESC,n.created_at DESC,n.id`;
      const history =
        await tx.$queryRaw`SELECT h.id,l.project_id AS "projectId",l.id AS "lineId",h.plan_revision AS "planRevision",r.quantity::text AS volume,${label},h.norm_id AS "normId",h.quantity::text,h.reason ${lineJoins}
 JOIN material_need h ON h.tenant_id=l.tenant_id AND h.project_id=l.project_id AND h.line_id=l.id
 JOIN project_plan_revision r ON r.tenant_id=l.tenant_id AND r.project_id=l.project_id AND r.line_id=l.id AND r.revision=h.plan_revision
 WHERE h.tenant_id=${t}::uuid AND h.material_id=${m}::uuid ORDER BY h.created_at DESC,h.id`;
      return normsPage.parse({
        materialVersion: material.version,
        lines,
        revisions,
        history,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export async function writeNorms(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = normsCommand.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data,
    { tenantId: t, materialId: m, projectId: p, lineId: l } = d;
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    scopeId: m,
    commandKey: d.commandKey,
    operation: "norms." + d.kind,
    correlationId,
    payload: d,
    parseResult: (v) => normsReceipt.parse(v),
    authorize: async (tx) => {
      await projectDirector(tx, actor, t, null);
      return "DIR";
    },
    apply: async (tx) => {
      const id = randomUUID();
      const [project] = await tx.$queryRaw<
        unknown[]
      >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${p}::uuid AND status='ACTIVE' FOR UPDATE`;
      if (!project) invalid();
      const [material] = await tx.$queryRaw<
        (Basis & { version: number })[]
      >`SELECT m.version,u.symbol,u.scale,m.tracking_mode AS "trackingMode" FROM catalog_material m JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id WHERE m.tenant_id=${t}::uuid AND m.id=${m}::uuid AND m.active FOR UPDATE OF m`;
      if (!material) invalid();
      const [line] = await tx.$queryRaw<
        {
          work: string;
          revision: number;
          positive: boolean;
          workVersion: number;
        }[]
      >`SELECT l.work_type_id AS work,w.version AS "workVersion",r.revision,r.quantity>0 AS positive FROM project_plan_line l JOIN project_work_type w ON w.tenant_id=l.tenant_id AND w.id=l.work_type_id JOIN project_plan_revision r ON r.tenant_id=l.tenant_id AND r.project_id=l.project_id AND r.line_id=l.id WHERE l.tenant_id=${t}::uuid AND l.project_id=${p}::uuid AND l.id=${l}::uuid ORDER BY r.revision DESC LIMIT 1`;
      if (!line || !line.positive) invalid();
      checkVersion(line.revision, d.planRevision);
      let version = 1;
      if (d.kind === "APPROVE") {
        checkVersion(material.version, d.materialVersion);
        checkVersion(line.workVersion, d.workVersion);
        if (d.includesLoss && /[1-9]/.test(d.reserve)) invalid();
        const projectId = d.level === "BASE" ? null : p,
          lineId = d.level === "LINE" ? l : null;
        const [prev] = await tx.$queryRaw<
          { revision: number }[]
        >`SELECT revision FROM material_norm WHERE tenant_id=${t}::uuid AND material_id=${m}::uuid AND work_type_id=${line.work}::uuid AND project_id IS NOT DISTINCT FROM ${projectId}::uuid AND line_id IS NOT DISTINCT FROM ${lineId}::uuid ORDER BY revision DESC LIMIT 1`;
        checkVersion(prev?.revision ?? 0, d.expectedVersion);
        version = d.expectedVersion + 1;
        await tx.$executeRaw`INSERT INTO material_norm(tenant_id,id,material_id,work_type_id,project_id,line_id,revision,rate,reserve,includes_loss,actor_id,verification_basis,material_version,work_version) VALUES(${t}::uuid,${id}::uuid,${m}::uuid,${line.work}::uuid,${projectId}::uuid,${lineId}::uuid,${version}::int,${d.rate}::numeric,${d.reserve}::numeric,${d.includesLoss},${actor.actorId}::uuid,${d.basis},${material.version}::int,${line.workVersion}::int)`;
      } else {
        if (d.kind === "MANUAL") {
          if (d.materialVersion !== undefined)
            checkVersion(material.version, d.materialVersion);
          if (d.workVersion !== undefined)
            checkVersion(line.workVersion, d.workVersion);
        }
        const [norm] = await tx.$queryRaw<
          { id: string; qty: string }[]
        >`SELECT e.norm_id AS id,trim_scale(r.quantity*e.rate*(1+e.reserve*0.01))::text AS qty FROM effective_material_norm e JOIN project_plan_revision r ON r.tenant_id=e.tenant_id AND r.project_id=e.project_id AND r.line_id=e.line_id WHERE e.tenant_id=${t}::uuid AND e.project_id=${p}::uuid AND e.line_id=${l}::uuid AND e.material_id=${m}::uuid AND r.revision=${d.planRevision}::int`;
        if (d.kind === "MANUAL" ? !!norm : norm?.id !== d.normId) conflict();
        const quantity = d.kind === "MANUAL" ? d.quantity : norm?.qty;
        if (
          !quantity ||
          (d.kind === "MANUAL" && !validQuantity(quantity, material))
        )
          throw new CommandError(422, "INVALID_QUANTITY");
        await tx.$executeRaw`INSERT INTO material_need(tenant_id,id,material_id,project_id,line_id,plan_revision,norm_id,reason,quantity,actor_id) VALUES(${t}::uuid,${id}::uuid,${m}::uuid,${p}::uuid,${l}::uuid,${d.planRevision}::int,${norm?.id ?? null}::uuid,${d.kind === "MANUAL" ? d.reason : null},${quantity}::numeric,${actor.actorId}::uuid)`;
      }
      return { factId: id, result: { id, version } };
    },
  });
}
