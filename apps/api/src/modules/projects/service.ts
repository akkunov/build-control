import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PrismaClient, Prisma } from "../../generated/prisma/client.js";
import {
  executeCommand,
  CommandError,
  checkVersion,
} from "../../common/command.js";
import {
  projectViewer,
  projectDirector,
  type Identity,
} from "../access/service.js";
import {
  createDraft,
  changeProject,
  ProjectError,
  type Project,
  type Member,
} from "./project.js";

import {
  initialCellLimit,
  projectCommand,
  projectPage,
  projectQuery,
  projectReceipt as receipt,
} from "@build-control/contracts/access";
export { projectCommand, projectPage, projectQuery, receipt };
import { editNode, listNodes } from "./nodes.js";
async function engineer(
  tx: Prisma.TransactionClient,
  tenantId: string,
  membershipId: string,
): Promise<Member> {
  const role = await tx.membershipRole.findFirst({
    where: {
      tenantId,
      membershipId,
      role: "ENG",
      membership: { isActive: true, user: { isActive: true } },
    },
    select: { membershipId: true },
  });
  if (!role) throw new CommandError(404, "TARGET_UNAVAILABLE");
  return { membershipId, tenantId, active: true, roles: ["ENG"] };
}

export async function writeProject(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
  correlationId = randomUUID(),
) {
  const parsed = projectCommand.safeParse(input);
  if (!parsed.success) throw new CommandError(422, "INVALID_REQUEST");
  const data = parsed.data;
  const { tenantId, commandKey, kind } = data;
  if (
    data.kind === "CREATE" &&
    data.layout &&
    data.layout.blocks * data.layout.floors > initialCellLimit
  )
    throw new CommandError(422, "INVALID_REQUEST");
  const projectId = data.kind === "CREATE" ? randomUUID() : data.projectId;
  let actor: Member | undefined;
  return executeCommand(db, {
    tenantId,
    commandKey,
    actorId: identity.actorId,
    scopeId: projectId,
    operation: "projects.write",
    payload: data,
    correlationId,
    parseResult: (value) => receipt.parse(value),
    authorize: async (tx) => {
      actor = await projectDirector(
        tx,
        identity,
        tenantId,
        "foremanId" in data ? data.foremanId : null,
      );
      return "DIR";
    },
    apply: async (tx) => {
      if (!actor) throw new CommandError(403, "FORBIDDEN");
      let previous: string | null = null;
      let project: Project;
      let node: Awaited<ReturnType<typeof editNode>> | undefined;
      try {
        if (data.kind === "CREATE") {
          const target = data.foremanId
            ? await engineer(tx, tenantId, data.foremanId)
            : null;
          project = createDraft(
            actor,
            { tenantId, id: projectId, name: data.name, address: data.address },
            target,
          );
          await tx.$executeRaw`INSERT INTO project(tenant_id,id,name,address,status,version)
 VALUES(${tenantId}::uuid,${projectId}::uuid,${project.name},${project.address},${project.status},${project.version}::integer)`;
          if (data.layout) {
            const { blocks, floors } = data.layout;
            await tx.$executeRaw`WITH generated AS (
            INSERT INTO project_block(tenant_id,project_id,id,label)
            SELECT ${tenantId}::uuid,${projectId}::uuid,gen_random_uuid(),i::text FROM generate_series(1,${blocks}::integer) AS b(i)
            RETURNING tenant_id,project_id,id)
            INSERT INTO project_floor(tenant_id,project_id,id,block_id,label)
            SELECT tenant_id,project_id,gen_random_uuid(),id,j::text FROM generated CROSS JOIN generate_series(1,${floors}::integer) AS f(j)`;
          }
        } else {
          const [current] = await tx.$queryRaw<
            Project[]
          >`SELECT p.id,p.tenant_id AS "tenantId",p.name,p.address,p.status,p.version,f.membership_id AS "foremanId"
 FROM project p LEFT JOIN project_foreman f ON f.tenant_id=p.tenant_id AND f.project_id=p.id
 WHERE p.tenant_id=${tenantId}::uuid AND p.id=${projectId}::uuid FOR UPDATE OF p`;
          if (!current) throw new CommandError(404, "TARGET_UNAVAILABLE");
          checkVersion(current.version, data.expectedVersion);
          previous = current.foremanId;
          if ("level" in data) {
            node = await editNode(tx, data);
            project = { ...current, version: current.version + 1 };
          } else {
            const change =
              data.kind === "ACTIVATE"
                ? {
                    kind: data.kind,
                    currentForeman: previous
                      ? await engineer(tx, tenantId, previous)
                      : null,
                  }
                : {
                    kind: data.kind,
                    next: await engineer(tx, tenantId, data.foremanId),
                  };
            project = changeProject(
              current,
              actor,
              data.expectedVersion,
              change,
            ).project;
          }
          await tx.$executeRaw`UPDATE project SET version=${project.version}::integer,status=${project.status} WHERE tenant_id=${tenantId}::uuid AND id=${projectId}::uuid`;
        }
      } catch (error) {
        if (error instanceof ProjectError)
          throw new CommandError(422, "INVALID_REQUEST");
        throw error;
      }
      if (
        project.foremanId &&
        (kind === "CREATE" || kind === "ASSIGN_FOREMAN")
      ) {
        await tx.$executeRaw`INSERT INTO project_foreman(tenant_id,project_id,membership_id)
 VALUES(${tenantId}::uuid,${projectId}::uuid,${project.foremanId}::uuid)
 ON CONFLICT(tenant_id,project_id) DO UPDATE SET membership_id=EXCLUDED.membership_id,generation=EXCLUDED.generation`;
      }
      const factId = randomUUID();
      await tx.$executeRaw`INSERT INTO project_event(id,tenant_id,project_id,actor_id,version,kind,prior_foreman,next_foreman,node_change)
 VALUES(${factId}::uuid,${tenantId}::uuid,${projectId}::uuid,${identity.actorId}::uuid,${project.version}::integer,${kind},${previous}::uuid,${project.foremanId}::uuid,${node ? JSON.stringify(node) : null}::jsonb)`;
      return {
        factId,
        result: {
          projectId,
          ...(node ? { nodeId: node.id } : {}),
          version: project.version,
        },
      };
    },
  });
}

export async function readProjects(
  db: PrismaClient,
  identity: Identity,
  input: unknown,
) {
  const parsed = projectQuery.safeParse(input);
  if (!parsed.success || (parsed.data.projectId && parsed.data.after))
    throw new CommandError(422, "INVALID_REQUEST");
  const { tenantId, projectId, after } = parsed.data;
  return db.$transaction(
    async (tx) => {
      const viewer = await projectViewer(tx, identity, tenantId);
      const rows = await tx.$queryRaw<z.infer<typeof projectPage>["projects"]>`
 SELECT p.id,p.name,p.address,p.status,p.version,
 (SELECT count(*)::int FROM project_block b WHERE b.tenant_id=p.tenant_id AND b.project_id=p.id) AS blocks,
 (SELECT count(*)::int FROM project_floor b WHERE b.tenant_id=p.tenant_id AND b.project_id=p.id) AS floors,
 (SELECT count(*)::int FROM project_zone b WHERE b.tenant_id=p.tenant_id AND b.project_id=p.id) AS zones,
 f.membership_id AS "foremanId"
 FROM project p LEFT JOIN project_foreman f ON f.tenant_id=p.tenant_id AND f.project_id=p.id
 WHERE p.tenant_id=${tenantId}::uuid
 AND (${projectId ?? null}::uuid IS NULL OR p.id=${projectId ?? null}::uuid)
 AND (${after ?? null}::uuid IS NULL OR p.id>${after ?? null}::uuid)
 AND (${viewer.director} OR f.membership_id=${viewer.membershipId}::uuid OR EXISTS(
 SELECT 1 FROM access_assignment a WHERE a.tenant_id=p.tenant_id AND a.kind='project'
 AND a.resource_id=p.id AND a.membership_id=${viewer.membershipId}::uuid AND a.active))
 ORDER BY p.id LIMIT 51`;
      if (projectId && !rows.length)
        throw new CommandError(404, "TARGET_UNAVAILABLE");
      return projectPage.parse({
        ...(projectId
          ? { nodes: await listNodes(tx, tenantId, projectId) }
          : {}),
        projects: rows.slice(0, 50),
        next: rows.length > 50 ? rows[49]!.id : null,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
