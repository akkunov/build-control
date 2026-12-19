import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import { CommandError } from "../../common/command.js";
import type {
  projectCommand,
  projectNode,
} from "@build-control/contracts/access";

type Node = z.infer<typeof projectNode>;
type Edit = Extract<
  z.infer<typeof projectCommand>,
  { kind: "ADD_NODE" | "RENAME_NODE" | "REMOVE_NODE" }
>;
type Tx = Prisma.TransactionClient;
export async function listNodes(tx: Tx, tenantId: string, projectId: string) {
  const scope = Prisma.sql`tenant_id=${tenantId}::uuid AND project_id=${projectId}::uuid`;
  return tx.$queryRaw<Node[]>`
 SELECT 'BLOCK' AS level,id,label,NULL::uuid AS "parentId" FROM project_block WHERE ${scope}
 UNION ALL SELECT 'FLOOR',id,label,block_id FROM project_floor WHERE ${scope}
 UNION ALL SELECT 'ZONE',id,label,floor_id FROM project_zone WHERE ${scope}
 ORDER BY level,id`;
}
const tables = {
  BLOCK: Prisma.sql`project_block`,
  FLOOR: Prisma.sql`project_floor`,
  ZONE: Prisma.sql`project_zone`,
};
export async function editNode(tx: Tx, data: Edit) {
  const { tenantId, projectId, level } = data;
  const table = tables[level];
  const scope = Prisma.sql`tenant_id=${tenantId}::uuid AND project_id=${projectId}::uuid`;
  if (data.kind === "ADD_NODE") {
    const { parentId, label } = data;
    if ((level === "BLOCK") !== (parentId === null))
      throw new CommandError(422, "INVALID_REQUEST");
    const id = randomUUID();
    const values = Prisma.sql`${tenantId}::uuid,${projectId}::uuid,${id}::uuid,${label}`;
    if (level === "BLOCK")
      await tx.$executeRaw`INSERT INTO project_block(tenant_id,project_id,id,label) VALUES(${values})`;
    else {
      const parent = level === "FLOOR" ? tables.BLOCK : tables.FLOOR;
      const column =
        level === "FLOOR" ? Prisma.sql`block_id` : Prisma.sql`floor_id`;
      const count =
        await tx.$executeRaw`INSERT INTO ${table}(tenant_id,project_id,id,label,${column})
 SELECT ${values},id FROM ${parent} WHERE ${scope} AND id=${parentId}::uuid`;
      if (!count) throw new CommandError(404, "TARGET_UNAVAILABLE");
    }
    return { id, level, parentId, before: null, after: label };
  }
  const id = data.nodeId;
  const filter = Prisma.sql`${scope} AND id=${id}::uuid`;
  const parent = {
    BLOCK: Prisma.sql`NULL::uuid`,
    FLOOR: Prisma.sql`block_id`,
    ZONE: Prisma.sql`floor_id`,
  }[level];
  const [old] = await tx.$queryRaw<
    { label: string; parentId: string | null }[]
  >`SELECT label,${parent} AS "parentId" FROM ${table} WHERE ${filter} FOR UPDATE`;
  if (!old) throw new CommandError(404, "TARGET_UNAVAILABLE");
  if (data.kind === "RENAME_NODE")
    await tx.$executeRaw`UPDATE ${table} SET label=${data.label} WHERE ${filter}`;
  else {
    const [result] = await tx.$queryRaw<
      { removed: boolean }[]
    >`SELECT remove_project_node(${tenantId}::uuid,${projectId}::uuid,${id}::uuid,${level}) AS removed`;
    if (!result?.removed) throw new CommandError(409, "NODE_IN_USE");
  }
  return {
    id,
    level,
    parentId: old.parentId,
    before: old.label,
    after: data.kind === "RENAME_NODE" ? data.label : null,
  };
}
