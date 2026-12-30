import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  AccessError,
  projectViewer,
  type Identity,
} from "../access/service.js";
import {
  auditResponse,
  type AuditRequest,
} from "@build-control/contracts/access";
import { sources } from "./sources.js";

function conditions(q: AuditRequest) {
  if (q.mode === "detail") return Prisma.sql`id=${q.event}::uuid`;
  if (q.mode === "chain")
    return Prisma.sql`chain=(SELECT chain FROM facts WHERE id=${q.event}::uuid)`;
  const parts = [Prisma.sql`true`];
  if (q.site) parts.push(Prisma.sql`strpos(lower(sites),lower(${q.site}))>0`);
  if (q.crew) parts.push(Prisma.sql`strpos(lower(crews),lower(${q.crew}))>0`);
  if (q.kind)
    parts.push(
      {
        cross: Prisma.sql`intersite`,
        decisions: Prisma.sql`"actorRole"='DIR' AND section IN ('projects','approvals')`,
        moves: Prisma.sql`split_part(operation,'.',1) IN ('transfer','reservation','custody','inventory')`,
        plan: Prisma.sql`operation='plans.write'`,
        access: Prisma.sql`section='settings'`,
      }[q.kind],
    );
  if (q.section) parts.push(Prisma.sql`section=${q.section}`);
  if (q.deviations) parts.push(Prisma.sql`deviation`);
  if (q.role) parts.push(Prisma.sql`"actorRole"::text=${q.role}`);
  if (q.query)
    parts.push(
      Prisma.sql`strpos(lower(concat_ws(' ',id,"scopeId","factId",name,document,actor,subject,operation,action,sites,crews)),lower(${q.query}))>0`,
    );
  if (q.person)
    parts.push(
      Prisma.sql`strpos(lower(${q.subject ? Prisma.sql`subject` : Prisma.sql`actor`}),lower(${q.person}))>0`,
    );
  if (q.from)
    parts.push(
      Prisma.sql`stamp>=${q.from}::date::timestamp AT TIME ZONE 'Asia/Bishkek'`,
    );
  if (q.to)
    parts.push(
      Prisma.sql`stamp<(${q.to}::date+1)::timestamp AT TIME ZONE 'Asia/Bishkek'`,
    );
  return Prisma.join(parts, " AND ");
}

export function directorJournal(
  db: PrismaClient,
  identity: Identity,
  q: AuditRequest,
  limit = 5,
) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new RangeError("Invalid journal page size");
  const single = q.mode === "detail" || q.mode === "chain";
  if (
    single !== !!q.event ||
    (q.after && q.mode !== "page") ||
    (q.from && q.to && q.from > q.to) ||
    [q.from, q.to].some((d) => d?.startsWith("0000"))
  )
    throw new AccessError(422, "INVALID_REQUEST");
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, identity, q.tenantId)).director)
        throw new AccessError(403, "FORBIDDEN");
      const [clock] = await tx.$queryRaw<
        { cutoff: string }[]
      >`SELECT to_char(least(transaction_timestamp(),${q.asOf ?? null}::timestamptz) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') cutoff`;
      if (!clock) throw new Error("Missing database clock");
      const asOf = clock.cutoff;
      const view = sources(q.tenantId, asOf);
      const where = conditions(q);
      if (q.mode === "sections") {
        const sections = await tx.$queryRaw<
          { section: string; total: number }[]
        >`${view} SELECT section,count(*)::int total FROM facts WHERE ${where} GROUP BY section ORDER BY section`;
        return auditResponse.parse({
          events: [],
          asOf,
          sections,
          total: sections.reduce((n, r) => n + r.total, 0),
          next: null,
        });
      }
      const asc = q.mode === "chain" || q.oldest;
      const direction = asc ? Prisma.sql`ASC` : Prisma.sql`DESC`;
      const cursor = q.after
        ? Prisma.sql`WHERE (stamp,id) ${asc ? Prisma.sql`>` : Prisma.sql`<`} (SELECT stamp,id FROM selected WHERE id=${q.after}::uuid)`
        : Prisma.empty;
      const page = q.mode === "page";
      const rows = await tx.$queryRaw<
        { event: unknown; total: number; id: string }[]
      >`
 ${view}, selected AS MATERIALIZED (SELECT * FROM facts WHERE ${where})
 SELECT id,(SELECT count(*)::int FROM selected) total,
 (to_jsonb(e)-'stamp'-'chain'-'sites'-'crews'-'intersite')||jsonb_build_object('occurredAt',to_char(stamp AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) AS event
 FROM selected e ${cursor} ORDER BY stamp ${direction},id ${direction}
 ${page ? Prisma.sql`LIMIT ${limit + 1}` : Prisma.empty}`;
      if (single && !rows.length)
        throw new AccessError(404, "TARGET_UNAVAILABLE");
      const [assignment] =
        q.mode === "detail"
          ? await tx.$queryRaw<unknown[]>`
 SELECT x.role,coalesce(old.payload->'policies','[]'::jsonb) AS previous,coalesce(x.payload->'policies','[]'::jsonb) AS current
 FROM command_audit a JOIN access_event x ON (x.tenant_id,x.id)=(a.tenant_id,a.fact_id)
 LEFT JOIN access_event old ON (old.tenant_id,old.generation,old.version)=(x.tenant_id,x.generation,x.version-1)
 WHERE a.tenant_id=${q.tenantId}::uuid AND a.id=${q.event}::uuid AND a.operation='access.assignment'`
          : [];
      const comparisons =
        q.mode === "detail"
          ? await tx.$queryRaw<unknown[]>`
 SELECT concat_ws(' · ',m.name,asset.inventory_number) name,
 trim_scale(c.expected)::text || ' ' || u.symbol AS "before",
 trim_scale(c.actual)::text || ' ' || u.symbol AS "after"
 FROM command_audit a JOIN count_line c ON (a.tenant_id,a.fact_id)=(c.tenant_id,c.event_id)
 JOIN catalog_material m ON (m.tenant_id,m.id)=(c.tenant_id,c.material_id)
 JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(m.tenant_id,m.unit_id)
 LEFT JOIN equipment_asset asset ON (asset.tenant_id,asset.asset_id)=(c.tenant_id,c.asset_id)
 WHERE a.tenant_id=${q.tenantId}::uuid AND a.id=${q.event}::uuid AND a.operation='storage.COUNT_ZONE' AND c.actual IS NOT NULL
 ORDER BY m.name,c.material_id,c.asset_id`
          : undefined;
      const next =
        page && rows.length > limit ? (rows[limit - 1]?.id ?? null) : null;
      return auditResponse.parse({
        events: (page ? rows.slice(0, limit) : rows).map((row) => row.event),
        next,
        comparisons,
        assignment,
        total: rows[0]?.total ?? 0,
        sections: [],
        asOf,
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
