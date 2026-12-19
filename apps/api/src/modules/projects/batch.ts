import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  initialCellLimit,
  type projectCommand,
} from "@build-control/contracts/access";
import type { Prisma } from "../../generated/prisma/client.js";
import { CommandError } from "../../common/command.js";

type Batch = Extract<
  z.infer<typeof projectCommand>,
  { kind: "COPY_BLOCK" | "ADD_BATCH" }
>;
type Item = { id: string; label: string; parent: string | null };
export async function addBatch(tx: Prisma.TransactionClient, data: Batch) {
  const { projectId, tenantId, labels } = data;
  const blocks: Item[] = [],
    floors: Item[] = [],
    zones: Item[] = [];
  const copy = data.kind === "COPY_BLOCK";
  const level = copy ? "BLOCK" : data.level;
  const parentId = copy ? data.blockId : data.parentId;
  let parent: string | null = null;
  if (!copy && (level === "BLOCK") !== (parentId === null))
    throw new CommandError(422, "INVALID_REQUEST");
  if (parentId) {
    const [row] = await tx.$queryRaw<{ label: string }[]>`
 SELECT label FROM project_block WHERE tenant_id=${tenantId}::uuid AND project_id=${projectId}::uuid AND id=${parentId}::uuid AND ${level}::text<>'ZONE'
 UNION ALL SELECT b.label||' / '||f.label FROM project_floor f JOIN project_block b ON (b.tenant_id,b.project_id,b.id)=(f.tenant_id,f.project_id,f.block_id)
 WHERE f.tenant_id=${tenantId}::uuid AND f.project_id=${projectId}::uuid AND f.id=${parentId}::uuid AND ${level}::text='ZONE'`;
    if (!row) throw new CommandError(404, "TARGET_UNAVAILABLE");
    parent = row.label;
  }
  const target = { BLOCK: blocks, FLOOR: floors, ZONE: zones }[level];
  for (const label of labels)
    target.push({ id: randomUUID(), label, parent: copy ? null : parentId });
  if (copy) {
    const source = await tx.$queryRaw<
      { id: string; label: string; zone: string | null }[]
    >`
 SELECT f.id,f.label,z.label AS zone FROM project_floor f LEFT JOIN project_zone z
 ON (z.tenant_id,z.project_id,z.floor_id)=(f.tenant_id,f.project_id,f.id)
 WHERE f.tenant_id=${tenantId}::uuid AND f.project_id=${projectId}::uuid AND f.block_id=${parentId}::uuid ORDER BY f.id,z.id LIMIT ${initialCellLimit + 1}`;
    if ((1 + source.length) * blocks.length > initialCellLimit)
      throw new CommandError(422, "INVALID_REQUEST");
    for (const block of blocks) {
      const ids = new Map<string, string>();
      for (const row of source) {
        let id = ids.get(row.id);
        if (!id) {
          id = randomUUID();
          ids.set(row.id, id);
          floors.push({ id, label: row.label, parent: block.id });
        }
        if (row.zone !== null)
          zones.push({ id: randomUUID(), label: row.zone, parent: id });
      }
    }
  }
  if (blocks.length + floors.length + zones.length > initialCellLimit)
    throw new CommandError(422, "INVALID_REQUEST");
  if (blocks.length)
    await tx.$executeRaw`INSERT INTO project_block(tenant_id,project_id,id,label)
 SELECT ${tenantId}::uuid,${projectId}::uuid,id,label FROM jsonb_to_recordset(${JSON.stringify(blocks)}::jsonb) AS n(id uuid,label text)`;
  if (floors.length)
    await tx.$executeRaw`INSERT INTO project_floor(tenant_id,project_id,id,label,block_id)
 SELECT ${tenantId}::uuid,${projectId}::uuid,id,label,parent FROM jsonb_to_recordset(${JSON.stringify(floors)}::jsonb) AS n(id uuid,label text,parent uuid)`;
  if (zones.length)
    await tx.$executeRaw`INSERT INTO project_zone(tenant_id,project_id,id,label,floor_id)
 SELECT ${tenantId}::uuid,${projectId}::uuid,id,label,parent FROM jsonb_to_recordset(${JSON.stringify(zones)}::jsonb) AS n(id uuid,label text,parent uuid)`;
  return {
    parent,
    parentId,
    batch: {
      level,
      labels,
      blocks: blocks.length,
      floors: floors.length,
      zones: zones.length,
    },
    createdIds: target.map((n) => n.id),
  };
}
