import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  auditPage,
  auditQuery,
  auditPageSize,
} from "@build-control/contracts/access";
import { CommandError } from "../../common/command.js";
import { memberships, type Identity } from "../access/service.js";
import { auditEntries } from "./entries.js";

const sql = Prisma.sql;
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}

export async function readAudit(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const parsed = auditQuery.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data,
    t = d.tenantId;
  if (
    (d.entryId && d.historyOf) ||
    (d.from && d.through && d.from > d.through) ||
    (d.export && (!d.asOf || d.page || d.entryId))
  )
    invalid();
  return db.$transaction(
    async (tx) => {
      const roles = await memberships(tx, actor, t);
      if (!roles.some((m) => m.role === "DIR"))
        throw new CommandError(403, "FORBIDDEN");
      const [clock] = await tx.$queryRaw<
        { asOf: string; organization: string }[]
      >`
      SELECT name AS organization,to_char(least(transaction_timestamp(),${d.asOf ?? null}::timestamptz)
        AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "asOf"
      FROM iam_organization WHERE id=${t}::uuid AND is_active`;
      if (!clock) throw new CommandError(403, "FORBIDDEN");
      const { asOf } = clock;
      const conditions = [sql`true`];
      if (d.sourceId) conditions.push(sql`source_id=${d.sourceId}::uuid`);
      if (d.entryId) conditions.push(sql`id=${d.entryId}::uuid`);
      if (d.historyOf)
        conditions.push(
          sql`(family,source_id)=(SELECT family,source_id FROM facts WHERE id=${d.historyOf}::uuid)`,
        );
      if (d.actorId) conditions.push(sql`actor_id=${d.actorId}::uuid`);
      if (d.targetId) conditions.push(sql`target_id=${d.targetId}::uuid`);
      if (d.role) conditions.push(sql`role=${d.role}`);
      if (d.brigadeId) conditions.push(sql`brigade_id=${d.brigadeId}::uuid`);
      if (d.projectId) conditions.push(sql`project_id=${d.projectId}::uuid`);
      if (d.action) conditions.push(sql`action=${d.action}`);
      if (d.outcome) conditions.push(sql`outcome=${d.outcome}`);
      if (d.from)
        conditions.push(
          sql`occurred_at >= (${d.from}::date::timestamp AT TIME ZONE 'Asia/Bishkek')`,
        );
      if (d.through)
        conditions.push(
          sql`occurred_at < ((${d.through}::date+1)::timestamp AT TIME ZONE 'Asia/Bishkek')`,
        );
      if (d.search)
        conditions.push(sql`strpos(lower(concat_ws(' ',id,source_id,actor_name,target_name,project_name,brigade_name,
       subject,document,operation,action,reason,outcome)),lower(${d.search}))>0`);
      const order = d.historyOf
        ? sql`occurred_at,id`
        : sql`occurred_at DESC,id DESC`;
      const limit = d.export
        ? Prisma.empty
        : sql`LIMIT ${auditPageSize} OFFSET ${((d.page ?? 1) - 1) * auditPageSize}`;
      const [data] = await tx.$queryRaw<Record<string, unknown>[]>`
      WITH ${auditEntries(t, asOf)},
      filtered AS (SELECT * FROM facts WHERE ${Prisma.join(conditions, " AND ")}),
      selected AS (SELECT * FROM filtered WHERE ${d.section ? sql`section=${d.section}` : sql`true`}
        AND ${d.deviations ? sql`deviation` : sql`true`}),
      page AS (SELECT * FROM selected ORDER BY ${order} ${limit})
      SELECT (SELECT count(*)::int FROM selected) AS total,
        (SELECT count(*)::int FROM filtered WHERE deviation) AS deviations,
        EXISTS(SELECT 1 FROM command_audit WHERE tenant_id=${t}::uuid AND occurred_at>${asOf}::timestamptz
          AND operation NOT IN ('attachment.upload','delivery.READ')) AS "hasNew",
        ARRAY(SELECT jsonb_build_object('section',section,'count',count(*)) FROM filtered GROUP BY section ORDER BY section) AS sections,
        ARRAY(SELECT DISTINCT jsonb_build_object('id',brigade_id,'name',brigade_name) FROM facts WHERE brigade_id IS NOT NULL) AS brigades,
        ARRAY(SELECT DISTINCT jsonb_build_object('id',project_id,'name',project_name) FROM facts WHERE project_id IS NOT NULL) AS projects,
        ARRAY(SELECT DISTINCT jsonb_build_object('id',actor_id,'name',actor_name) FROM facts) AS actors,
        ARRAY(SELECT DISTINCT jsonb_build_object('id',target_id,'name',target_name) FROM facts WHERE target_id IS NOT NULL) AS targets,
        ARRAY(SELECT DISTINCT action FROM facts ORDER BY action) AS actions,
        ARRAY(SELECT DISTINCT outcome FROM facts ORDER BY outcome) AS outcomes,
        ARRAY(SELECT jsonb_build_object(
          'id',id,'time',to_char(occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
          'actor',jsonb_build_object('id',actor_id,'name',actor_name),'role',role,
          'section',section,'action',action,'operation',operation,'version',version,
          'outcome',outcome,'deviation',deviation,'sourceId',source_id,
          'project',CASE WHEN project_id IS NOT NULL THEN jsonb_build_object('id',project_id,'name',project_name) END,
          'membershipId',membership_id,'brigade',CASE WHEN brigade_id IS NOT NULL THEN jsonb_build_object('id',brigade_id,'name',brigade_name) END,
          'target',CASE WHEN target_id IS NOT NULL THEN jsonb_build_object('id',target_id,'name',target_name) END,
          'document',document,'subject',subject,'reason',reason,'before',before,'after',after,
          'counts',ARRAY(SELECT jsonb_build_object('name',cm.name,'expected',cl.expected::text,'actual',cl.actual::text)
              FROM count_line cl JOIN catalog_material cm ON cm.tenant_id=cl.tenant_id AND cm.id=cl.material_id
              WHERE cl.tenant_id=${t}::uuid AND cl.event_id=page.count_id ORDER BY cm.name,cl.material_id,cl.asset_id)
        ) FROM page ORDER BY ${order}) AS events`;
      const result = auditPage.parse({ ...clock, ...data });
      if ((d.entryId || d.historyOf) && !result.total)
        throw new CommandError(404, "TARGET_UNAVAILABLE");
      return result;
    },
    { isolationLevel: "RepeatableRead" },
  );
}
