import { createHash, randomUUID } from "node:crypto";
import {
  consolidatedCommand,
  consolidatedPage,
  consolidatedQuery,
  replenishmentReceipt,
} from "@build-control/contracts/access";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { CommandError, executeCommand } from "../../common/command.js";
import {
  projectDirector,
  projectViewer,
  type Identity,
} from "../access/service.js";
import { availability, currentLines, selectedNeeds } from "./projection.js";
import { loadDraft, recordDraft } from "./shortage.js";
import { libraryMaterial } from "./suggestions.js";

const projection = consolidatedPage.pick({ projects: true, rows: true });

// A single tenant-wide statement, independent of UI filters and individual
// project drafts. Do not assign priority to any site when pooling free stock.
export async function consolidatedSnapshot(
  tx: Prisma.TransactionClient,
  t: string,
) {
  const [result] = await tx.$queryRaw<
    { projects: unknown; rows: unknown; source: string }[]
  >`
 WITH current_lines AS (${currentLines(t)}), ${selectedNeeds(t)},
 need AS (
   SELECT a.project_id,a.line_id,a.material_id,a.qty AS quantity,a.saved,a.need_id,a.norm_id
   FROM selected a JOIN catalog_material m ON m.tenant_id=${t}::uuid AND m.id=a.material_id
   WHERE m.active AND m.usage_type='CONSUMABLE' AND m.tracking_mode='QUANTITY'
 ), ${availability(t)},
 projects AS (
   SELECT p.id AS "projectId",p.name,p.address,
     count(DISTINCT l.id)::int AS lines,count(DISTINCT n.line_id)::int AS calculated,
     count(*) FILTER(WHERE NOT n.saved)::int AS pending
   FROM project p LEFT JOIN current_lines l ON (l.tenant_id,l.project_id)=(p.tenant_id,p.id)
   LEFT JOIN need n ON (n.project_id,n.line_id)=(p.id,l.id)
   WHERE p.tenant_id=${t}::uuid AND p.status='ACTIVE'
   GROUP BY p.tenant_id,p.id
 ), site AS (
   SELECT a.*,coalesce(s.physical-s.held,0) AS local_free,coalesce(s.at_crews,0) AS at_crews,
     greatest(0,a.remaining-coalesce(s.physical-s.held,0)) AS required
   FROM totals a LEFT JOIN location_stock s USING(project_id,material_id)
 ), combined AS (
   SELECT material_id,sum(quantity) AS quantity,sum(required) AS remaining,
     sum(at_crews) AS at_crews,sum(reserved) AS reserved,sum(unreserved) AS unreserved,
     sum(transit) AS transit,sum(allocated) AS allocated,sum(reviewing) AS reviewing,
     sum(consumed) AS consumed,sum(closed) AS closed,sum(pending_loss) AS pending_loss,
     jsonb_agg(jsonb_build_object(
       'projectId',project_id,'quantity',trim_scale(quantity)::text,'reserved',trim_scale(reserved)::text,
       'remaining',trim_scale(remaining)::text,'localFree',trim_scale(local_free)::text,
       'required',trim_scale(required)::text) ORDER BY project_id) AS sites
   FROM site GROUP BY material_id
 ), materials AS (
   SELECT m.id AS "materialId",m.name,m.source_code AS code,m.version AS "materialVersion",
     u.symbol,NULL::text AS "nameKy",trim_scale(a.quantity)::text AS quantity,a.sites,
     trim_scale(coalesce(s.physical,0))::text AS physical,trim_scale(coalesce(s.held,0))::text AS held,
     trim_scale(v.free)::text AS free,trim_scale(a.at_crews)::text AS "atCrews",
     trim_scale(a.reserved)::text AS reserved,trim_scale(a.unreserved)::text AS unreserved,
     trim_scale(a.transit)::text AS transit,trim_scale(a.allocated)::text AS allocated,
     trim_scale(a.reviewing)::text AS reviewing,trim_scale(a.consumed)::text AS consumed,
     trim_scale(a.closed)::text AS closed,trim_scale(a.pending_loss)::text AS "pendingLoss",
     trim_scale(a.remaining)::text AS remaining,trim_scale(q.shortage)::text AS shortage,
     min_scale(q.shortage)>u.scale AS "needsPrecisionReview"
   FROM combined a
   JOIN catalog_material m ON m.tenant_id=${t}::uuid AND m.id=a.material_id
   JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(m.tenant_id,m.unit_id)
   LEFT JOIN location_stock s ON s.material_id=a.material_id AND s.project_id IS NULL
   CROSS JOIN LATERAL (SELECT coalesce(s.physical-s.held,0) AS free) v
   CROSS JOIN LATERAL (SELECT greatest(0,a.remaining-v.free) AS shortage) q
 )
 SELECT coalesce((SELECT jsonb_agg(p ORDER BY p.name,p."projectId") FROM projects p),'[]') AS projects,
   coalesce((SELECT jsonb_agg(m ORDER BY m.name,m."materialId") FROM materials m),'[]') AS rows,
   (SELECT encode(sha256(convert_to(coalesce(jsonb_agg(jsonb_build_array(
     l.project_id,l.id,l.revision,n.material_id,n.norm_id,n.need_id)
     ORDER BY l.project_id,l.id,n.material_id),'[]')::text,'UTF8')),'hex')
     FROM current_lines l LEFT JOIN need n ON (n.project_id,n.line_id)=(l.project_id,l.id)) AS source`;
  if (!result) throw new CommandError(409, "VERSION_CONFLICT");
  const { projects, rows } = projection.parse({
    projects: result.projects,
    rows: result.rows,
  });
  const snapshot = createHash("sha256")
    .update(JSON.stringify([t, result.source, projects, rows]))
    .digest("hex");
  const draft = await loadDraft(tx, t, null, snapshot);
  return consolidatedPage.parse({
    ...draft,
    projects,
    rows: rows.map((item) => {
      const ref = libraryMaterial(item);
      return {
        ...item,
        name: ref?.names.ru ?? item.name,
        nameKy: ref?.names.ky ?? null,
      };
    }),
  });
}

export async function readConsolidated(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const parsed = consolidatedQuery.safeParse(input);
  if (!parsed.success) throw new CommandError(422, "INVALID_REQUEST");
  const { tenantId } = parsed.data;
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, actor, tenantId)).director)
        throw new CommandError(403, "FORBIDDEN");
      return consolidatedSnapshot(tx, tenantId);
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export async function writeConsolidated(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = consolidatedCommand.safeParse(input);
  if (!parsed.success) throw new CommandError(422, "INVALID_REQUEST");
  const d = parsed.data;
  return executeCommand(db, {
    tenantId: d.tenantId,
    actorId: actor.actorId,
    scopeId: d.tenantId,
    operation: "norms.CONSOLIDATE",
    commandKey: d.commandKey,
    correlationId,
    payload: d,
    parseResult: (value) => replenishmentReceipt.parse(value),
    authorize: async (tx) => {
      await projectDirector(tx, actor, d.tenantId, null);
      return "DIR";
    },
    apply: async (tx) => {
      const summary = await consolidatedSnapshot(tx, d.tenantId);
      return recordDraft(
        tx,
        actor.actorId,
        { ...d, projectId: null },
        summary,
        summary.projects.reduce((total, p) => total + p.pending, 0),
      );
    },
  });
}
