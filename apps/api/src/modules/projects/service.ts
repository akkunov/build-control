import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PrismaClient, Prisma } from "../../generated/prisma/client.js";
import {
  executeCommand,
  CommandError,
  checkVersion,
} from "../../common/command.js";
import { projectDirector, type Identity } from "../access/service.js";
import {
  createDraft,
  changeProject,
  ProjectError,
  type Project,
  type Member,
} from "./project.js";

const base = { tenantId: z.uuid(), commandKey: z.uuid() };
const existing = {
  ...base,
  projectId: z.uuid(),
  expectedVersion: z.number().int().positive(),
};
export const projectCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...base,
    kind: z.literal("CREATE"),
    name: z.string().trim().min(1),
    address: z.string().nullable(),
    foremanId: z.uuid().nullable(),
  }),
  z.strictObject({ ...existing, kind: z.literal("ACTIVATE") }),
  z.strictObject({
    ...existing,
    kind: z.literal("ASSIGN_FOREMAN"),
    foremanId: z.uuid(),
  }),
]);
const receipt = z.strictObject({
  projectId: z.uuid(),
  version: z.number().int().positive(),
});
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
        data.kind === "ACTIVATE" ? null : data.foremanId,
      );
      return "DIR";
    },
    apply: async (tx) => {
      if (!actor) throw new CommandError(403, "FORBIDDEN");
      let previous: string | null = null;
      let project: Project;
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
        } else {
          const [current] = await tx.$queryRaw<
            Project[]
          >`SELECT p.id,p.tenant_id AS "tenantId",p.name,p.address,p.status,p.version,f.membership_id AS "foremanId"
 FROM project p LEFT JOIN project_foreman f ON f.tenant_id=p.tenant_id AND f.project_id=p.id
 WHERE p.tenant_id=${tenantId}::uuid AND p.id=${projectId}::uuid FOR UPDATE OF p`;
          if (!current) throw new CommandError(404, "TARGET_UNAVAILABLE");
          checkVersion(current.version, data.expectedVersion);
          previous = current.foremanId;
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
          await tx.$executeRaw`UPDATE project SET version=${project.version}::integer,status=${project.status} WHERE tenant_id=${tenantId}::uuid AND id=${projectId}::uuid`;
        }
      } catch (error) {
        if (error instanceof ProjectError)
          throw new CommandError(422, "INVALID_REQUEST");
        throw error;
      }
      if (project.foremanId && kind !== "ACTIVATE") {
        await tx.$executeRaw`INSERT INTO project_foreman(tenant_id,project_id,membership_id)
 VALUES(${tenantId}::uuid,${projectId}::uuid,${project.foremanId}::uuid)
 ON CONFLICT(tenant_id,project_id) DO UPDATE SET membership_id=EXCLUDED.membership_id,generation=EXCLUDED.generation`;
      }
      const factId = randomUUID();
      await tx.$executeRaw`INSERT INTO project_event(id,tenant_id,project_id,actor_id,version,kind,prior_foreman,next_foreman)
 VALUES(${factId}::uuid,${tenantId}::uuid,${projectId}::uuid,${identity.actorId}::uuid,${project.version}::integer,${kind},${previous}::uuid,${project.foremanId}::uuid)`;
      return { factId, result: { projectId, version: project.version } };
    },
  });
}
