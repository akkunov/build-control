import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client.js";
import {
  executeCommand,
  CommandError,
  checkVersion,
} from "../../common/command.js";
import {
  authorizeRole,
  projectDirector,
  type Identity,
} from "../access/service.js";
import {
  brigadeQuery,
  brigadePage,
  brigadeCommand,
  brigadeReceipt,
} from "@build-control/contracts/access";

function missing(): never {
  throw new CommandError(404, "TARGET_UNAVAILABLE");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
export async function writeBrigade(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
  correlationId = randomUUID(),
) {
  const parsed = brigadeCommand.safeParse(input);
  if (!parsed.success) return invalid();
  const d = parsed.data;
  const { tenantId: t, commandKey } = d;
  const id = "assignmentId" in d ? d.assignmentId : randomUUID();
  return executeCommand(db, {
    tenantId: t,
    commandKey,
    actorId: identity.actorId,
    operation: "brigades.write",
    scopeId: d.kind === "CREATE_BRIGADE" ? id : d.projectId,
    payload: d,
    correlationId,
    parseResult: (value) => brigadeReceipt.parse(value),
    authorize: async (tx) => {
      if (d.kind === "CREATE_BRIGADE") {
        await projectDirector(tx, identity, t, d.leaderId);
        return "DIR";
      }
      const assigning =
        d.kind === "REVIEW" || d.kind === "ASSIGN" || d.kind === "HANDOVER";
      const role = await authorizeRole(
        tx,
        identity,
        d.kind === "REVIEW"
          ? "acceptWork"
          : d.kind === "SUBMIT"
            ? d.correctionOf
              ? "resubmitWork"
              : "submitWork"
            : "assignCrews",
        assigning || d.kind === "SUBMIT" ? "execute" : "read",
        {
          tenantId: t,
          conditions: new Set(),
          explicitlyDenied: false,
          scopes: [
            {
              tenantId: t,
              kind: assigning ? "project" : "crew",
              id: assigning ? d.projectId : d.brigadeId,
            },
          ],
        },
      );
      if (d.kind === "REVIEW" && role !== "ENG")
        throw new CommandError(403, "FORBIDDEN");
      if (!assigning && role !== "BRG")
        throw new CommandError(403, "FORBIDDEN");
      const [project] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${d.projectId}::uuid AND status='ACTIVE' FOR UPDATE`;
      if (!project) missing();
      if (d.kind === "REVIEW") {
        const [foreman] = await tx.$queryRaw<
          { id: string }[]
        >`SELECT m.id FROM project_foreman f JOIN iam_membership m ON m.tenant_id=f.tenant_id AND m.id=f.membership_id
        WHERE f.tenant_id=${t}::uuid AND f.project_id=${d.projectId}::uuid AND m.user_id=${identity.actorId}::uuid`;
        if (!foreman) missing();
        return role;
      }
      const [crew] = await tx.$queryRaw<
        { actor: string }[]
      >`SELECT m.user_id AS actor FROM project_brigade b JOIN iam_membership m ON m.tenant_id=b.tenant_id AND m.id=b.leader_id
JOIN iam_user u ON u.id=m.user_id JOIN access_assignment a ON a.tenant_id=b.tenant_id AND a.membership_id=m.id AND a.kind='crew' AND a.resource_id=b.id AND a.role='BRG'
WHERE b.tenant_id=${t}::uuid AND b.id=${d.brigadeId}::uuid AND a.active AND m.is_active AND u.is_active`;
      if (!crew || (!assigning && crew.actor !== identity.actorId)) missing();
      return role;
    },
    apply: async (tx) => {
      if (d.kind === "CREATE_BRIGADE") {
        const leader = await tx.membershipRole.findFirst({
          where: {
            tenantId: t,
            membershipId: d.leaderId,
            role: "BRG",
            membership: { isActive: true, user: { isActive: true } },
          },
        });
        if (!leader) return missing();
        await tx.$executeRaw`INSERT INTO project_brigade(tenant_id,id,label,leader_id) VALUES(${t}::uuid,${id}::uuid,${d.label},${d.leaderId}::uuid)`;
        return {
          factId: id,
          result: { id, version: 1, state: "CREATED" as const },
        };
      }
      const p = d.projectId;
      if (d.kind === "REVIEW") {
        const [row] = await tx.$queryRaw<
          { version: number; valid: boolean }[]
        >`SELECT e.version,
         e.state='IN_PROGRESS' AND w.review_id IS NULL AND src.actor_id<>${identity.actorId}::uuid
         AND scale(${d.accepted}::numeric)<=x.unit_scale AND ${d.accepted}::numeric<=w.quantity
         AND x.accepted+${d.accepted}::numeric<=x.retained
         AND (${d.accepted}::numeric=w.quantity OR ${d.reason}<>'')
         AND ((${d.accepted}::numeric=0 AND ${d.segment}='') OR
          (${d.accepted}::numeric>0 AND ${d.segment}<>'' AND NOT EXISTS(SELECT 1 FROM work_review r WHERE r.tenant_id=x.tenant_id AND r.project_id=x.project_id AND r.assignment_id=x.id AND r.accepted>0 AND work_key(r.segment)=work_key(${d.segment})))) AS valid
         FROM project_assignment_balance x JOIN project_assignment_event e ON e.tenant_id=x.tenant_id AND e.project_id=x.project_id AND e.assignment_id=x.id
         JOIN work_review_queue w ON w.tenant_id=x.tenant_id AND w.project_id=x.project_id AND w.assignment_id=x.id
         JOIN project_assignment_event src ON src.id=w.id
         WHERE x.tenant_id=${t}::uuid AND x.project_id=${p}::uuid AND x.id=${id}::uuid AND x.brigade_id=${d.brigadeId}::uuid AND w.id=${d.submissionId}::uuid ORDER BY e.version DESC LIMIT 1`;
        if (!row) return missing();
        checkVersion(row.version, d.expectedVersion);
        if (!row.valid) invalid();
        const factId = randomUUID(),
          version = row.version + 1;
        await tx.$executeRaw`INSERT INTO project_assignment_event(tenant_id,project_id,assignment_id,id,actor_id,version,state,obstacle)
        SELECT tenant_id,project_id,assignment_id,${factId}::uuid,${identity.actorId}::uuid,version+1,state,obstacle FROM project_assignment_event WHERE tenant_id=${t}::uuid AND project_id=${p}::uuid AND assignment_id=${id}::uuid AND version=${row.version}::int`;
        await tx.$executeRaw`INSERT INTO work_review(tenant_id,project_id,assignment_id,id,submission_id,accepted,returned,segment,reason)
        SELECT tenant_id,project_id,assignment_id,${factId}::uuid,id,${d.accepted}::numeric,quantity-${d.accepted}::numeric,${d.segment},${d.reason} FROM work_submission WHERE id=${d.submissionId}::uuid AND tenant_id=${t}::uuid AND project_id=${p}::uuid AND assignment_id=${id}::uuid`;
        return {
          factId,
          result: { id: factId, version, state: "IN_PROGRESS" as const },
        };
      }
      if (d.kind === "SUBMIT") {
        const [row] = await tx.$queryRaw<
          { version: number; fits: boolean }[]
        >`SELECT e.version,
        e.state='IN_PROGRESS' AND scale(${d.quantity}::numeric)<=x.unit_scale AND ${d.quantity}::numeric>0
        AND CASE WHEN ${d.correctionOf ?? null}::uuid IS NOT NULL THEN EXISTS(SELECT 1 FROM work_review_queue r WHERE r.id=${d.correctionOf ?? null}::uuid AND r.tenant_id=x.tenant_id AND r.project_id=x.project_id AND r.assignment_id=x.id AND r.returned=${d.quantity}::numeric AND r.correction_id IS NULL)
        ELSE ${d.quantity}::numeric <= x.retained-x.accepted-coalesce((SELECT sum(coalesce(w.returned,w.quantity)) FROM work_review_queue w WHERE w.correction_id IS NULL AND w.tenant_id=x.tenant_id AND w.project_id=x.project_id AND w.assignment_id=x.id),0)
        END AND ${d.started}::date<=${d.finished}::date AND ${d.finished}::date<=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Bishkek')::date AS fits
        FROM project_assignment_balance x JOIN project_assignment_event e ON e.tenant_id=x.tenant_id AND e.project_id=x.project_id AND e.assignment_id=x.id
        WHERE x.tenant_id=${t}::uuid AND x.project_id=${p}::uuid AND x.id=${id}::uuid AND x.brigade_id=${d.brigadeId}::uuid ORDER BY e.version DESC LIMIT 1`;
        if (!row) return missing();
        checkVersion(row.version, d.expectedVersion);
        if (!row.fits) invalid();
        if (d.attachmentId) {
          const files = await tx.$queryRaw<
            { id: string }[]
          >`SELECT f.id FROM clean_attachment_content f WHERE f.tenant_id=${t}::uuid AND f.parent_kind='submission' AND f.parent_id=${id}::uuid AND f.id=${d.attachmentId}::uuid AND NOT EXISTS(SELECT 1 FROM work_submission w WHERE w.tenant_id=f.tenant_id AND w.attachment_id=f.id)`;
          if (!files.length) invalid();
        }
        const factId = randomUUID(),
          version = row.version + 1;
        await tx.$executeRaw`INSERT INTO project_assignment_event(tenant_id,project_id,assignment_id,id,actor_id,version,state,obstacle)
        SELECT tenant_id,project_id,assignment_id,${factId}::uuid,${identity.actorId}::uuid,version+1,state,obstacle FROM project_assignment_event WHERE tenant_id=${t}::uuid AND project_id=${p}::uuid AND assignment_id=${id}::uuid AND version=${row.version}::int`;
        await tx.$executeRaw`INSERT INTO work_submission(tenant_id,project_id,assignment_id,id,version,quantity,started,finished,comment,attachment_id,correction_of)
        VALUES(${t}::uuid,${p}::uuid,${id}::uuid,${factId}::uuid,${version}::int,${d.quantity}::numeric,${d.started}::date,${d.finished}::date,${d.comment},${d.attachmentId}::uuid,${d.correctionOf ?? null}::uuid)`;
        return {
          factId,
          result: { id: factId, version, state: "IN_PROGRESS" as const },
        };
      }
      let state: "ASSIGNED" | "ACKNOWLEDGED" | "IN_PROGRESS" = "ASSIGNED",
        version = 1;
      if (d.kind === "HANDOVER") {
        const [prior] = await tx.$queryRaw<
          { version: number; allowed: boolean }[]
        >`SELECT e.version,
(c.materials_clear AND scale(c.pending)<=x.unit_scale AND scale(${d.quantity}::numeric)<=x.unit_scale
AND ${d.quantity}::numeric>0 AND c.pending>=coalesce((SELECT sum(coalesce(w.returned,w.quantity)) FROM work_review_queue w WHERE w.correction_id IS NULL AND w.tenant_id=x.tenant_id AND w.project_id=x.project_id AND w.assignment_id=x.id),0)
AND x.retained-x.accepted-c.pending>=${d.quantity}::numeric AND x.brigade_id<>${d.brigadeId}::uuid
AND NOT EXISTS(SELECT 1 FROM project_assignment y JOIN project_plan_line z ON z.tenant_id=y.tenant_id AND z.project_id=y.project_id AND z.id=y.line_id
WHERE y.tenant_id=l.tenant_id AND y.project_id=l.project_id AND z.zone_id=l.zone_id AND z.work_type_id=l.work_type_id AND work_key(y.segment)=work_key(${d.segment}))) AS allowed
FROM project_assignment_balance x JOIN project_plan_line l ON l.tenant_id=x.tenant_id AND l.project_id=x.project_id AND l.id=x.line_id
JOIN project_work_type w ON w.tenant_id=l.tenant_id AND w.id=l.work_type_id AND w.active
JOIN project_assignment_event e ON e.tenant_id=x.tenant_id AND e.project_id=x.project_id AND e.assignment_id=x.id
LEFT JOIN assignment_reconciliation c ON c.tenant_id=e.tenant_id AND c.project_id=e.project_id AND c.assignment_id=e.assignment_id AND c.version=e.version
WHERE x.tenant_id=${t}::uuid AND x.project_id=${p}::uuid AND x.id=${d.sourceId}::uuid ORDER BY e.version DESC LIMIT 1`;
        if (!prior) return missing();
        checkVersion(prior.version, d.expectedVersion);
        if (!prior.allowed) invalid();
        await tx.$executeRaw`INSERT INTO project_assignment(tenant_id,project_id,id,brigade_id,line_id,revision,unit_scale,segment,quantity,deadline,description)
SELECT tenant_id,project_id,${id}::uuid,${d.brigadeId}::uuid,line_id,revision,unit_scale,${d.segment},${d.quantity}::numeric,deadline,description FROM project_assignment WHERE tenant_id=${t}::uuid AND project_id=${p}::uuid AND id=${d.sourceId}::uuid`;
        await tx.$executeRaw`INSERT INTO assignment_handover(tenant_id,project_id,source_id,target_id,source_version,reason)
VALUES(${t}::uuid,${p}::uuid,${d.sourceId}::uuid,${id}::uuid,${prior.version}::int,${d.reason})`;
        await tx.$executeRaw`INSERT INTO project_assignment_event(tenant_id,project_id,assignment_id,id,actor_id,version,state,obstacle)
SELECT tenant_id,project_id,assignment_id,gen_random_uuid(),${identity.actorId}::uuid,version+1,state,obstacle FROM project_assignment_event WHERE tenant_id=${t}::uuid AND project_id=${p}::uuid AND assignment_id=${d.sourceId}::uuid AND version=${prior.version}::int`;
      } else if (d.kind === "ASSIGN") {
        const [line] = await tx.$queryRaw<
          {
            revision: number;
            scale: number;
            fits: boolean;
            duplicate: boolean;
          }[]
        >`SELECT r.revision,l.unit_scale AS scale,
${d.quantity}::numeric>0 AND ${d.quantity}::numeric+a.accepted+
(SELECT coalesce(sum(x.retained-x.accepted),0) FROM project_assignment_balance x WHERE x.tenant_id=l.tenant_id AND x.project_id=l.project_id AND x.line_id=l.id)<=r.quantity AS fits,
EXISTS(SELECT 1 FROM project_assignment x JOIN project_plan_line y ON y.tenant_id=x.tenant_id AND y.project_id=x.project_id AND y.id=x.line_id
WHERE y.tenant_id=l.tenant_id AND y.project_id=l.project_id AND y.work_type_id=l.work_type_id AND y.zone_id=l.zone_id AND work_key(x.segment)=work_key(${d.segment})) AS duplicate
FROM project_plan_line l JOIN project_work_type w ON w.tenant_id=l.tenant_id AND w.id=l.work_type_id AND w.active
JOIN project_plan_acceptance a ON a.tenant_id=l.tenant_id AND a.project_id=l.project_id AND a.line_id=l.id
JOIN project_plan_revision r ON r.tenant_id=l.tenant_id AND r.project_id=l.project_id AND r.line_id=l.id
WHERE l.tenant_id=${t}::uuid AND l.project_id=${p}::uuid AND l.id=${d.lineId}::uuid ORDER BY r.revision DESC LIMIT 1`;
        if (!line) return missing();
        checkVersion(line.revision, d.revision);
        if (
          !line.fits ||
          line.duplicate ||
          (d.quantity.split(".")[1]?.length ?? 0) > line.scale
        )
          invalid();
        await tx.$executeRaw`INSERT INTO project_assignment(tenant_id,project_id,id,brigade_id,line_id,revision,unit_scale,segment,quantity,deadline,description,material_need)
VALUES(${t}::uuid,${p}::uuid,${id}::uuid,${d.brigadeId}::uuid,${d.lineId}::uuid,${d.revision}::int,${line.scale}::smallint,${d.segment},${d.quantity}::numeric,${d.deadline}::date,${d.description},${d.materialNeed ?? null})`;
      } else {
        const [prior] = await tx.$queryRaw<
          {
            version: number;
            state: "ASSIGNED" | "ACKNOWLEDGED" | "IN_PROGRESS";
          }[]
        >`SELECT e.version,e.state FROM project_assignment_event e JOIN project_assignment_balance x ON x.retained>x.accepted AND x.tenant_id=e.tenant_id AND x.project_id=e.project_id AND x.id=e.assignment_id
WHERE x.tenant_id=${t}::uuid AND x.project_id=${p}::uuid AND x.id=${id}::uuid AND x.brigade_id=${d.brigadeId}::uuid ORDER BY e.version DESC LIMIT 1`;
        if (!prior) return missing();
        checkVersion(prior.version, d.expectedVersion);
        if (
          (d.kind === "ACK" && prior.state !== "ASSIGNED") ||
          (d.kind === "START" && prior.state !== "ACKNOWLEDGED")
        )
          invalid();
        state =
          d.kind === "ACK"
            ? "ACKNOWLEDGED"
            : d.kind === "START"
              ? "IN_PROGRESS"
              : prior.state;
        version = prior.version + 1;
      }
      const factId = randomUUID();
      await tx.$executeRaw`INSERT INTO project_assignment_event(tenant_id,project_id,assignment_id,id,actor_id,version,state,obstacle) VALUES(${t}::uuid,${p}::uuid,${id}::uuid,${factId}::uuid,${identity.actorId}::uuid,${version}::int,${state},${d.kind === "OBSTACLE" ? d.reason : null})`;
      return { factId, result: { id, version, state } };
    },
  });
}

export async function readBrigades(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
) {
  const data = brigadeQuery.safeParse(input);
  if (!data.success) return invalid();
  const {
    tenantId: t,
    projectId: p,
    brigadeId: b,
    after,
    assignmentId: id,
    before,
  } = data.data;
  if ((p && b) || (before && !id) || (id && after) || (!p && !b && id))
    return invalid();
  return db.$transaction(
    async (tx) => {
      if (!p && !b) await projectDirector(tx, identity, t, null);
      else {
        const role = await authorizeRole(
          tx,
          identity,
          "assignCrews",
          b ? "read" : "execute",
          {
            tenantId: t,
            scopes: [
              { tenantId: t, kind: b ? "crew" : "project", id: b ?? p! },
            ],
            conditions: new Set(),
            explicitlyDenied: false,
          },
        );
        if (b) {
          if (role !== "BRG") throw new CommandError(403, "FORBIDDEN");
          const [leader] = await tx.$queryRaw<
            { id: string }[]
          >`SELECT b.id FROM project_brigade b JOIN iam_membership m ON m.id=b.leader_id AND m.tenant_id=b.tenant_id WHERE b.tenant_id=${t}::uuid AND b.id=${b}::uuid AND m.user_id=${identity.actorId}::uuid`;
          if (!leader) missing();
        }
      }
      const crews =
        b || id
          ? []
          : await tx.$queryRaw`SELECT b.id,b.label,u.display_name AS leader,
 (m.is_active AND u.is_active AND EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=b.tenant_id AND a.kind='crew' AND a.resource_id=b.id AND a.membership_id=m.id AND a.role='BRG' AND a.active)) AS enabled
 FROM project_brigade b JOIN iam_membership m ON m.tenant_id=b.tenant_id AND m.id=b.leader_id JOIN iam_user u ON u.id=m.user_id
 WHERE b.tenant_id=${t}::uuid AND (${after ?? null}::uuid IS NULL OR b.id>${after ?? null}::uuid) ORDER BY b.id LIMIT 50`;
      if (!p && !b)
        return brigadePage.parse({ crews, lines: [], tasks: [], events: [] });
      const tasks = await tx.$queryRaw<
        { projectId: string }[]
      >`SELECT x.id,x.line_id AS "lineId",x.project_id AS "projectId",p.name AS project,concat_ws(' / ',block.label,f.label,z.label) AS zone,w.label AS work,w.label_ky AS "workKy",u.symbol AS unit,x.brigade_id AS "brigadeId",b.label AS brigade,x.segment,x.retained::text AS quantity,x.accepted::text AS accepted,concat_ws(' / ',block.label,f.label) AS floor,z.label AS "zoneName",q.total AS "waitingCount",q.back::text AS returned,q.waiting::text AS pending,(x.retained-x.accepted-q.pending)::text AS available,(SELECT (x.retained-x.accepted-c.pending)::text FROM assignment_reconciliation c WHERE c.tenant_id=x.tenant_id AND c.project_id=x.project_id AND c.assignment_id=x.id AND c.version=e.version AND c.materials_clear AND c.pending>=q.pending AND x.retained>x.accepted+c.pending) AS transferable,to_char(x.deadline,'YYYY-MM-DD') AS deadline,x.description,x.material_need AS "materialNeed",ARRAY(SELECT file.id FROM clean_attachment_content file WHERE file.tenant_id=x.tenant_id AND file.parent_kind='assignment' AND file.parent_id=x.id ORDER BY file.id) AS drawings,e.state,e.version,e.obstacle
 FROM project_assignment_balance x
 JOIN project p ON p.tenant_id=x.tenant_id AND p.id=x.project_id
 JOIN project_brigade b ON b.tenant_id=x.tenant_id AND b.id=x.brigade_id
 JOIN project_plan_line l ON l.tenant_id=x.tenant_id AND l.project_id=x.project_id AND l.id=x.line_id
 JOIN project_work_type w ON w.tenant_id=x.tenant_id AND w.id=l.work_type_id
 JOIN catalog_measurement_unit u ON u.tenant_id=x.tenant_id AND u.id=l.unit_id
 JOIN project_zone z ON z.tenant_id=x.tenant_id AND z.project_id=x.project_id AND z.id=l.zone_id
 JOIN project_floor f ON f.tenant_id=x.tenant_id AND f.project_id=x.project_id AND f.id=z.floor_id
 JOIN project_block block ON block.tenant_id=x.tenant_id AND block.project_id=x.project_id AND block.id=f.block_id
 CROSS JOIN LATERAL (SELECT coalesce(sum(coalesce(w.returned,w.quantity)),0) AS pending,coalesce(sum(w.quantity) FILTER(WHERE w.review_id IS NULL),0) AS waiting,count(*) FILTER(WHERE w.review_id IS NULL)::int AS total,coalesce(sum(w.returned),0) AS back FROM work_review_queue w WHERE w.correction_id IS NULL AND w.tenant_id=x.tenant_id AND w.project_id=x.project_id AND w.assignment_id=x.id) q
 CROSS JOIN LATERAL (SELECT state,version,obstacle FROM project_assignment_event WHERE tenant_id=x.tenant_id AND project_id=x.project_id AND assignment_id=x.id ORDER BY version DESC LIMIT 1) e
 WHERE x.tenant_id=${t}::uuid AND (${p ?? null}::uuid IS NULL OR x.project_id=${p ?? null}::uuid) AND (${b ?? null}::uuid IS NULL OR x.brigade_id=${b ?? null}::uuid)
 AND (${id ?? null}::uuid IS NULL OR x.id=${id ?? null}::uuid) AND (${after ?? null}::uuid IS NULL OR x.id>${after ?? null}::uuid)
 ORDER BY x.id LIMIT 50`;
      if (id && !tasks.length) missing();
      const events = id
        ? await tx.$queryRaw`SELECT e.version,e.state,e.obstacle,(SELECT json_build_object('submissionId',r.submission_id,'accepted',r.accepted::text,'returned',r.returned::text,'segment',r.segment,'reason',r.reason) FROM work_review r WHERE r.id=e.id AND r.tenant_id=e.tenant_id AND r.project_id=e.project_id AND r.assignment_id=e.assignment_id) AS decision,(SELECT json_build_object('correctionOf',w.correction_of,'reviewed',w.review_id IS NOT NULL,'corrected',w.correction_id IS NOT NULL,'id',w.id,'quantity',w.quantity::text,'started',to_char(w.started,'YYYY-MM-DD'),'finished',to_char(w.finished,'YYYY-MM-DD'),'comment',w.comment,'attachmentId',w.attachment_id) FROM work_review_queue w WHERE w.tenant_id=e.tenant_id AND w.project_id=e.project_id AND w.assignment_id=e.assignment_id AND w.id=e.id) AS submission,(SELECT h.reason FROM assignment_handover h WHERE h.tenant_id=e.tenant_id AND h.project_id=e.project_id AND ((h.source_id=e.assignment_id AND h.source_version+1=e.version) OR (h.target_id=e.assignment_id AND e.version=1))) AS handover,u.display_name AS actor,to_char(e.occurred_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI') AS at FROM project_assignment_event e JOIN iam_user u ON u.id=e.actor_id WHERE e.tenant_id=${t}::uuid AND e.project_id=${tasks[0]!.projectId}::uuid AND e.assignment_id=${id}::uuid AND (${before ?? null}::int IS NULL OR e.version<${before ?? null}::int) ORDER BY e.version DESC LIMIT 50`
        : [];
      const lines =
        !p || id
          ? []
          : await tx.$queryRaw`SELECT l.id,concat_ws(' / ',block.label,f.label,z.label) AS zone,w.label AS work,w.label_ky AS "workKy",u.symbol AS unit,r.revision,to_char(r.deadline,'YYYY-MM-DD') AS deadline,
(r.quantity-a.accepted-(SELECT coalesce(sum(x.retained-x.accepted),0) FROM project_assignment_balance x WHERE x.tenant_id=l.tenant_id AND x.project_id=l.project_id AND x.line_id=l.id))::text AS remaining
FROM project_plan_line l JOIN project_work_type w ON w.tenant_id=l.tenant_id AND w.id=l.work_type_id AND w.active
JOIN catalog_measurement_unit u ON u.tenant_id=l.tenant_id AND u.id=l.unit_id
JOIN project_zone z ON z.tenant_id=l.tenant_id AND z.project_id=l.project_id AND z.id=l.zone_id
JOIN project_floor f ON f.tenant_id=l.tenant_id AND f.project_id=l.project_id AND f.id=z.floor_id
JOIN project_block block ON block.tenant_id=l.tenant_id AND block.project_id=l.project_id AND block.id=f.block_id
JOIN project_plan_acceptance a ON a.tenant_id=l.tenant_id AND a.project_id=l.project_id AND a.line_id=l.id
CROSS JOIN LATERAL (SELECT revision,quantity,deadline FROM project_plan_revision WHERE tenant_id=l.tenant_id AND project_id=l.project_id AND line_id=l.id ORDER BY revision DESC LIMIT 1) r
WHERE l.tenant_id=${t}::uuid AND l.project_id=${p}::uuid AND (${after ?? null}::uuid IS NULL OR l.id>${after ?? null}::uuid) ORDER BY l.id LIMIT 50`;
      return brigadePage.parse({ crews, tasks, events, lines });
    },
    { isolationLevel: "ReadCommitted" },
  );
}
