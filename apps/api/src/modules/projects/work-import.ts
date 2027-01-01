import type { Prisma } from "../../generated/prisma/client.js";
import { CommandError } from "../../common/command.js";
import { works, groups, edition } from "./work-library/index.js";

export const workTemplates = { works, groups, edition };
type Tx = Prisma.TransactionClient;
export async function requireWorkProject(
  tx: Tx,
  t: string,
  p: string,
  write: boolean,
) {
  const [allowed] = write
    ? await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${p}::uuid AND status IN ('DRAFT','ACTIVE') FOR UPDATE`
    : await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM project WHERE tenant_id=${t}::uuid AND id=${p}::uuid AND status IN ('DRAFT','ACTIVE')`;
  if (!allowed) throw new CommandError(404, "TARGET_UNAVAILABLE");
}
export function existingWorkTypes(tx: Tx, t: string) {
  return tx.$queryRaw<
    {
      id: string;
      code: string | null;
      label: string;
      labelKy: string | null;
      active: boolean;
      version: number;
    }[]
  >`
 SELECT id,code,label,label_ky AS "labelKy",active,version FROM project_work_type WHERE tenant_id=${t}::uuid ORDER BY id`;
}

export async function insertWorkTypes(
  tx: Tx,
  t: string,
  actor: string,
  importId: string,
  rows: readonly {
    id: string;
    factId: string;
    unitId: string;
    code: string;
    label: string;
    labelKy: string;
    category: string;
  }[],
) {
  const count = await tx.$executeRaw`
 WITH incoming AS MATERIALIZED (
  SELECT * FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS r(id uuid,"factId" uuid,"unitId" uuid,code text,label text,"labelKy" text,category text)
 ), created AS (
  INSERT INTO project_work_type(tenant_id,id,unit_id,code,label,label_ky,category)
  SELECT ${t}::uuid,id,"unitId",code,label,"labelKy",category FROM incoming ON CONFLICT DO NOTHING RETURNING *
 )
 INSERT INTO project_work_event(tenant_id,work_id,version,id,actor_id,snapshot)
 SELECT c.tenant_id,c.id,c.version,r."factId",${actor}::uuid,to_jsonb(c)||jsonb_build_object('importId',${importId}::uuid)
 FROM created c JOIN incoming r USING(id)`;
  if (count !== rows.length) throw new CommandError(409, "VERSION_CONFLICT");
}
