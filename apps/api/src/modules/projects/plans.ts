import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client.js";
import {
  CommandError,
  executeCommand,
  checkVersion,
} from "../../common/command.js";
import {
  projectDirector,
  projectViewer,
  type Identity,
} from "../access/service.js";
import {
  planQuery,
  planCommand,
  planReceipt,
  planPage,
} from "@build-control/contracts/access";
import { reviseLine, type ApprovedLine } from "./plan.js";
import { resolveWork } from "./work-library-service.js";

function missing(): never {
  throw new CommandError(404, "TARGET_UNAVAILABLE");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}

export async function writePlan(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
  correlationId = randomUUID(),
) {
  const parsed = planCommand.safeParse(input);
  if (!parsed.success) return invalid();
  const request = parsed.data;
  const { tenantId: t, projectId: p, commandKey } = request;
  return executeCommand(db, {
    tenantId: t,
    commandKey,
    scopeId: p,
    actorId: identity.actorId,
    operation: "plans.write",
    payload: request,
    correlationId,
    parseResult: (value) => planReceipt.parse(value),
    authorize: async (tx) => {
      await projectDirector(tx, identity, t, null);
      const [project] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${p}::uuid AND status IN ('DRAFT','ACTIVE') FOR UPDATE`;
      if (!project) missing();
      return "DIR";
    },
    apply: async (tx) => {
      const data =
        request.kind === "ADOPT_WORK"
          ? await resolveWork(tx, request)
          : request;
      const id =
        data.kind === "REVISE"
          ? data.lineId
          : data.kind === "SET_ACTIVE" || data.kind === "EDIT_WORK"
            ? data.workTypeId
            : randomUUID();
      const factId = randomUUID();
      let version = 1;
      if (data.kind === "UNIT") {
        const count =
          await tx.$executeRaw`INSERT INTO catalog_measurement_unit(tenant_id,id,symbol,scale)
VALUES(${t}::uuid,${id}::uuid,${data.symbol},${data.scale}::smallint) ON CONFLICT(tenant_id,symbol) DO NOTHING`;
        if (!count) invalid();
      } else if (
        data.kind === "WORK" ||
        data.kind === "EDIT_WORK" ||
        data.kind === "SET_ACTIVE"
      ) {
        if (data.kind !== "WORK") {
          const [prior] = await tx.$queryRaw<
            { version: number; code: string | null; active: boolean }[]
          >`SELECT version,code,active FROM project_work_type WHERE tenant_id=${t}::uuid AND id=${id}::uuid FOR UPDATE`;
          if (!prior) return missing();
          checkVersion(prior.version, data.expectedVersion);
          version = prior.version + 1;
          if (
            data.kind === "EDIT_WORK" &&
            prior.code !== null &&
            prior.code !== data.code
          )
            invalid();
          if (data.kind === "SET_ACTIVE" && prior.active === data.active)
            invalid();
        }
        if (data.kind === "SET_ACTIVE") {
          await tx.$executeRaw`UPDATE project_work_type SET active=${data.active},version=version+1 WHERE tenant_id=${t}::uuid AND id=${id}::uuid`;
        } else {
          const [duplicate] = await tx.$queryRaw<
            { id: string }[]
          >`SELECT id FROM project_work_type WHERE tenant_id=${t}::uuid AND id<>${id}::uuid
AND (work_key(code)=work_key(${data.code}) OR work_key(label)=work_key(${data.label}) OR work_key(label_ky)=work_key(${data.labelKy})) LIMIT 1`;
          if (duplicate) invalid();
          if (data.kind === "WORK") {
            const count =
              await tx.$executeRaw`INSERT INTO project_work_type(tenant_id,id,label,unit_id,code,label_ky,category)
SELECT tenant_id,${id}::uuid,${data.label},id,${data.code},${data.labelKy},${data.category} FROM catalog_measurement_unit WHERE tenant_id=${t}::uuid AND id=${data.unitId}::uuid`;
            if (!count) missing();
          } else {
            await tx.$executeRaw`UPDATE project_work_type SET label=${data.label},label_ky=${data.labelKy},category=${data.category},code=${data.code},version=version+1 WHERE tenant_id=${t}::uuid AND id=${id}::uuid`;
          }
        }
        await tx.$executeRaw`INSERT INTO project_work_event(tenant_id,work_id,version,id,actor_id,reason,snapshot)
SELECT tenant_id,id,version,${factId}::uuid,${identity.actorId}::uuid,${data.kind === "WORK" ? null : data.reason},to_jsonb(w) FROM project_work_type w WHERE tenant_id=${t}::uuid AND id=${id}::uuid`;
      } else {
        let scale: number;
        if (data.kind === "APPROVE") {
          const [row] = await tx.$queryRaw<
            { scale: number }[]
          >`INSERT INTO project_plan_line(tenant_id,project_id,id,zone_id,work_type_id,unit_id,unit_scale)
SELECT z.tenant_id,z.project_id,${id}::uuid,z.id,w.id,u.id,u.scale FROM project_zone z
JOIN project_work_type w ON w.active AND w.tenant_id=z.tenant_id JOIN catalog_measurement_unit u ON u.tenant_id=w.tenant_id AND u.id=w.unit_id
WHERE z.tenant_id=${t}::uuid AND z.project_id=${p}::uuid AND z.id=${data.zoneId}::uuid AND w.id=${data.workTypeId}::uuid RETURNING unit_scale AS scale`;
          if (!row) return missing();
          scale = row.scale;
          await tx.$executeRaw`INSERT INTO project_plan_acceptance(tenant_id,project_id,line_id,unit_scale) VALUES(${t}::uuid,${p}::uuid,${id}::uuid,${scale}::smallint)`;
        } else {
          const [line] = await tx.$queryRaw<
            (ApprovedLine & { accepted: string | null })[]
          >`SELECT l.tenant_id AS "tenantId", l.project_id AS "projectId",l.id AS "lineId",l.zone_id AS "zoneId",l.work_type_id AS "workTypeId",l.unit_id AS "unitId",l.unit_scale AS scale,r.revision,r.quantity::text AS quantity,(a.accepted+(SELECT coalesce(sum(x.retained-x.accepted),0) FROM project_assignment_balance x WHERE x.tenant_id=l.tenant_id AND x.project_id=l.project_id AND x.line_id=l.id))::text AS accepted
FROM project_plan_line l JOIN project_plan_revision r ON (r.tenant_id,r.project_id,r.line_id)=(l.tenant_id,l.project_id,l.id)
LEFT JOIN project_plan_acceptance a ON (a.tenant_id,a.project_id,a.line_id)=(l.tenant_id,l.project_id,l.id)
WHERE l.tenant_id=${t}::uuid AND l.project_id=${p}::uuid AND l.id=${id}::uuid ORDER BY r.revision DESC LIMIT 1`;
          if (!line) return missing();
          checkVersion(line.revision, data.expectedVersion);
          if (line.accepted === null) return invalid();
          scale = line.scale;
          try {
            version = reviseLine(
              line,
              data.expectedVersion,
              { ...line, quantity: line.accepted },
              { ...line, quantity: data.quantity },
            ).revision;
          } catch {
            return invalid();
          }
        }
        if ((data.quantity.split(".")[1]?.length ?? 0) > scale) invalid();
        await tx.$executeRaw`INSERT INTO project_plan_revision(tenant_id,project_id,line_id,revision,unit_scale,quantity,deadline,constraints_note,approved_by)
VALUES(${t}::uuid,${p}::uuid,${id}::uuid,${version}::integer,${scale}::smallint,${data.quantity}::numeric,${data.deadline}::date,${data.note},${identity.actorId}::uuid)`;
      }
      return {
        factId:
          data.kind === "WORK" ||
          data.kind === "EDIT_WORK" ||
          data.kind === "SET_ACTIVE" ||
          data.kind === "REVISE"
            ? factId
            : id,
        result: { id, version },
      };
    },
  });
}

export async function readPlan(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
) {
  const parsed = planQuery.safeParse(input);
  if (!parsed.success) return invalid();
  const { tenantId: t, projectId: p, after, lineId, before } = parsed.data;
  const workHistory = parsed.data.workHistory;
  if (
    (before && !lineId && !workHistory) ||
    (lineId && after) ||
    (workHistory && (lineId || after))
  )
    return invalid();
  return db.$transaction(
    async (tx) => {
      const viewer = await projectViewer(tx, identity, t);
      const [allowed] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT p.id FROM project p LEFT JOIN project_foreman f ON f.tenant_id=p.tenant_id AND f.project_id=p.id
WHERE p.tenant_id=${t}::uuid AND p.id=${p}::uuid AND (${viewer.director} OR f.membership_id=${viewer.membershipId}::uuid OR EXISTS(
SELECT 1 FROM access_assignment a WHERE a.tenant_id=p.tenant_id AND a.kind='project' AND a.resource_id=p.id AND a.membership_id=${viewer.membershipId}::uuid AND a.active))`;
      if (!allowed) missing();
      if (workHistory) {
        if (!viewer.director) throw new CommandError(403, "FORBIDDEN");
        const events =
          await tx.$queryRaw`SELECT e.version,u.display_name AS actor,to_char(e.occurred_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI') AS at,e.reason,
e.snapshot->>'label' AS label,e.snapshot->>'label_ky' AS "labelKy",e.snapshot->>'category' AS category,e.snapshot->>'code' AS code,(e.snapshot->>'active')::boolean AS active
FROM project_work_event e JOIN iam_user u ON u.id=e.actor_id WHERE e.tenant_id=${t}::uuid AND e.work_id=${workHistory}::uuid AND (${before ?? null}::int IS NULL OR e.version<${before ?? null}::int) ORDER BY e.version DESC LIMIT 50`;
        return planPage.parse({ units: [], works: [], lines: [], events });
      }
      const units =
        await tx.$queryRaw`SELECT id,symbol,scale FROM catalog_measurement_unit WHERE tenant_id=${t}::uuid AND (${after ?? null}::uuid IS NULL OR id>${after ?? null}::uuid) ORDER BY id LIMIT 50`;
      const works =
        await tx.$queryRaw`SELECT id,label,label_ky AS "labelKy",code,category,active,version,unit_id AS "unitId" FROM project_work_type WHERE tenant_id=${t}::uuid AND (${after ?? null}::uuid IS NULL OR id>${after ?? null}::uuid) ORDER BY id LIMIT 50`;
      const lines =
        await tx.$queryRaw`SELECT l.id,l.zone_id AS "zoneId",l.work_type_id AS "workTypeId",r.revision AS version,r.quantity::text AS quantity,CASE WHEN ${lineId ?? null}::uuid IS NULL THEN a.accepted::text END AS accepted,to_char(r.deadline,'YYYY-MM-DD') AS deadline,r.constraints_note AS note,r.approved_by AS "approvedBy",r.approved_at::text AS "approvedAt"
FROM project_plan_line l LEFT JOIN project_plan_acceptance a ON a.tenant_id=l.tenant_id AND a.project_id=l.project_id AND a.line_id=l.id CROSS JOIN LATERAL (SELECT * FROM project_plan_revision v WHERE v.tenant_id=l.tenant_id AND v.project_id=l.project_id AND v.line_id=l.id AND (${before ?? null}::int IS NULL OR v.revision<${before ?? null}::int) ORDER BY v.revision DESC LIMIT ${lineId ? 50 : 1}) r
WHERE l.tenant_id=${t}::uuid AND l.project_id=${p}::uuid AND (${lineId ?? null}::uuid IS NULL OR l.id=${lineId ?? null}::uuid) AND (${after ?? null}::uuid IS NULL OR l.id>${after ?? null}::uuid) ORDER BY l.id,r.revision DESC LIMIT 50`;
      return planPage.parse({ units, works, lines });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
