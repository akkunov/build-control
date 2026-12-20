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
      const assigning = d.kind === "ASSIGN";
      const role = await authorizeRole(
        tx,
        identity,
        "assignCrews",
        assigning ? "execute" : "read",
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
      if (!assigning && role !== "BRG")
        throw new CommandError(403, "FORBIDDEN");
      const [project] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${d.projectId}::uuid AND status='ACTIVE' FOR UPDATE`;
      if (!project) missing();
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
      let state: "ASSIGNED" | "ACKNOWLEDGED" | "IN_PROGRESS" = "ASSIGNED",
        version = 1;
      if (d.kind === "ASSIGN") {
        const [line] = await tx.$queryRaw<
          {
            revision: number;
            scale: number;
            fits: boolean;
            duplicate: boolean;
          }[]
        >`SELECT r.revision,l.unit_scale AS scale,
${d.quantity}::numeric>0 AND ${d.quantity}::numeric+a.accepted+
(SELECT coalesce(sum(x.quantity-x.accepted),0) FROM project_assignment x WHERE x.tenant_id=l.tenant_id AND x.project_id=l.project_id AND x.line_id=l.id)<=r.quantity AS fits,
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
        await tx.$executeRaw`INSERT INTO project_assignment(tenant_id,project_id,id,brigade_id,line_id,revision,unit_scale,segment,quantity,deadline,description)
VALUES(${t}::uuid,${p}::uuid,${id}::uuid,${d.brigadeId}::uuid,${d.lineId}::uuid,${d.revision}::int,${line.scale}::smallint,${d.segment},${d.quantity}::numeric,${d.deadline}::date,${d.description})`;
      } else {
        const [prior] = await tx.$queryRaw<
          {
            version: number;
            state: "ASSIGNED" | "ACKNOWLEDGED" | "IN_PROGRESS";
          }[]
        >`SELECT e.version,e.state FROM project_assignment_event e JOIN project_assignment x ON x.tenant_id=e.tenant_id AND x.project_id=e.project_id AND x.id=e.assignment_id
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
