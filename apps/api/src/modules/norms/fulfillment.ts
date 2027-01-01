import { randomUUID } from "node:crypto";
import {
  fulfillmentPage,
  fulfillmentQuery,
  trackingCommand,
  trackingReceipt,
} from "@build-control/contracts/access";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { z } from "zod";
import { CommandError, executeCommand } from "../../common/command.js";
import {
  projectDirector,
  projectViewer,
  type Identity,
} from "../access/service.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";
import { consolidatedSnapshot } from "./consolidated.js";
import { projectSnapshot } from "./plan.js";
import { libraryMaterial } from "./suggestions.js";

type Tx = Prisma.TransactionClient;
type Order = z.output<typeof fulfillmentPage>["orders"][number];
type Item = Order["items"][number];
const pageSize = 8;
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}

async function destinations(tx: Tx, t: string) {
  return tx.$queryRaw<{ id: string; name: string; projectId: string | null }[]>`
 SELECT w.id,concat_ws(' · ',p.name,w.name) AS name,w.project_id AS "projectId"
 FROM storage_warehouse w LEFT JOIN project p ON (p.tenant_id,p.id)=(w.tenant_id,w.project_id)
 WHERE w.tenant_id=${t}::uuid AND (w.project_id IS NULL OR p.status='ACTIVE')
 AND EXISTS(SELECT 1 FROM stock_location l WHERE (l.tenant_id,l.warehouse_id)=(w.tenant_id,w.id)
 AND l.active AND l.successor_id IS NULL AND l.kind IN ('ZONE','TEMP'))
 ORDER BY name,w.id`;
}

async function items(tx: Tx, t: string, ids: string[]) {
  const result = new Map<string, Item[]>();
  if (!ids.length) return result;
  const rows = await tx.$queryRaw<
    (Omit<Item, "precise" | "nameKy"> &
      Basis & { id: string; code: string | null })[]
  >`
 SELECT i.revision_id AS id,i.material_id AS "materialId",m.source_code AS code,m.name,
 m.tracking_mode AS "trackingMode",u.symbol,u.scale,trim_scale(i.quantity)::text AS ordered,
 trim_scale(a.net)::text AS delivered,trim_scale(i.quantity-a.net)::text AS remaining,a.receipts
 FROM replenishment_item i JOIN catalog_material m ON (m.tenant_id,m.id)=(i.tenant_id,i.material_id)
 JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(i.tenant_id,i.unit_id)
 CROSS JOIN LATERAL (
   SELECT coalesce(sum(d.received-d.corrected),0) AS net,
    coalesce(jsonb_agg(jsonb_build_object('id',d.external_id,'supplier',d.supplier,'document',d.document,
    'postedAt',d.posted_at,'received',trim_scale(d.received)::text,'corrected',trim_scale(d.corrected)::text)
    ORDER BY d.posted_at DESC,d.external_id DESC),'[]') AS receipts
   FROM replenishment_delivery d
   WHERE (d.tenant_id,d.revision_id,d.material_id)=(i.tenant_id,i.revision_id,i.material_id)
 ) a
 WHERE i.tenant_id=${t}::uuid AND i.revision_id=ANY(${ids}::uuid[]) ORDER BY m.name,m.id`;
  for (const row of rows) {
    const { id, materialId, symbol, ordered, delivered, remaining, receipts } =
      row;
    const ref = libraryMaterial(row);
    const list = result.get(id) ?? [];
    list.push({
      materialId,
      name: ref?.names.ru ?? row.name,
      nameKy: ref?.names.ky ?? null,
      symbol,
      ordered,
      delivered,
      remaining,
      receipts,
      precise: validQuantity(ordered, row),
    });
    result.set(id, list);
  }
  return result;
}

export async function readFulfillment(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const parsed = fulfillmentQuery.safeParse(input);
  if (!parsed.success) throw new CommandError(422, "INVALID_REQUEST");
  const { tenantId: t, page, filter } = parsed.data;
  return db.$transaction(
    async (tx) => {
      if (!(await projectViewer(tx, actor, t)).director)
        throw new CommandError(403, "FORBIDDEN");
      const rows = await tx.$queryRaw<
        (Omit<Order, "items" | "savedAt" | "startedAt"> & {
          savedAt: Date;
          startedAt: Date | null;
        })[]
      >`
   WITH orders AS (
    SELECT r.id,r.revision AS version,r.project_id AS "projectId",p.name AS project,r.created_at AS "savedAt",
     k.created_at AS "startedAt",w.name AS warehouse,
     CASE WHEN k.revision_id IS NULL THEN
       CASE WHEN p.status='CLOSED' OR EXISTS(SELECT 1 FROM replenishment_revision n WHERE n.tenant_id=r.tenant_id AND n.project_id IS NOT DISTINCT FROM r.project_id AND n.revision>r.revision)
       THEN 'ARCHIVED' ELSE 'DRAFT' END
     WHEN a.received=a.lines THEN 'CLOSED' WHEN a.started THEN 'PARTIAL' ELSE 'OPEN' END AS state
    FROM replenishment_revision r
    LEFT JOIN project p ON (p.tenant_id,p.id)=(r.tenant_id,r.project_id)
    LEFT JOIN replenishment_tracking k ON (k.tenant_id,k.revision_id)=(r.tenant_id,r.id)
    LEFT JOIN storage_warehouse w ON (w.tenant_id,w.id)=(k.tenant_id,k.warehouse_id)
    CROSS JOIN LATERAL (
      SELECT count(*) AS lines,count(*) FILTER(WHERE net=i.quantity) AS received,bool_or(net>0) AS started
      FROM replenishment_item i CROSS JOIN LATERAL (
       SELECT coalesce(sum(d.received-d.corrected),0) AS net FROM replenishment_delivery d
       WHERE (d.tenant_id,d.revision_id,d.material_id)=(i.tenant_id,i.revision_id,i.material_id)
      ) b WHERE (i.tenant_id,i.revision_id)=(r.tenant_id,r.id)
    ) a WHERE r.tenant_id=${t}::uuid AND a.lines>0
   ) SELECT * FROM orders WHERE ${filter}='ALL' OR state=${filter} OR (${filter}='PENDING' AND state IN ('OPEN','PARTIAL'))
   ORDER BY "savedAt" DESC,id DESC LIMIT ${pageSize + 1} OFFSET ${page * pageSize}`;
      const selected = rows.slice(0, pageSize);
      const byId = await items(
        tx,
        t,
        selected.map((r) => r.id),
      );
      return fulfillmentPage.parse({
        warehouses: await destinations(tx, t),
        more: rows.length > pageSize,
        orders: selected.map((r) => ({
          ...r,
          savedAt: r.savedAt.toISOString(),
          startedAt: r.startedAt?.toISOString() ?? null,
          items: byId.get(r.id),
        })),
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export async function startTracking(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = trackingCommand.safeParse(input);
  if (!parsed.success) throw new CommandError(422, "INVALID_REQUEST");
  const d = parsed.data,
    { tenantId: t, revisionId: id } = d;
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    scopeId: id,
    commandKey: d.commandKey,
    operation: "norms.TRACK",
    correlationId,
    exclusiveTenant: true,
    payload: d,
    parseResult: (v) => trackingReceipt.parse(v),
    authorize: async (tx) => {
      await projectDirector(tx, actor, t, null);
      return "DIR";
    },
    apply: async (tx) => {
      const [row] = await tx.$queryRaw<{ projectId: string | null }[]>`
    SELECT project_id AS "projectId" FROM replenishment_revision r
    WHERE (r.tenant_id,r.id)=(${t}::uuid,${id}::uuid) AND revision=${d.version}
    AND NOT EXISTS(SELECT 1 FROM replenishment_item i JOIN catalog_material m
       ON (m.tenant_id,m.id)=(i.tenant_id,i.material_id)
       WHERE (i.tenant_id,i.revision_id)=(r.tenant_id,r.id) AND NOT m.active)
    AND (project_id IS NULL OR EXISTS(SELECT 1 FROM project p WHERE (p.tenant_id,p.id)=(r.tenant_id,r.project_id) AND p.status='ACTIVE'))`;
      if (!row) conflict();
      const projectId = row.projectId;
      const dest = (await destinations(tx, t)).find(
        (w) => w.id === d.warehouseId,
      );
      if (
        !dest ||
        (projectId && dest.projectId && dest.projectId !== projectId)
      )
        throw new CommandError(422, "INVALID_REQUEST");
      const summary = projectId
        ? (await projectSnapshot(tx, { tenantId: t, projectId })).summary
        : await consolidatedSnapshot(tx, t);
      if (!summary.draft?.current || summary.version !== d.version) conflict();
      const content = (await items(tx, t, [id])).get(id);
      if (!content?.length || content.some((r) => !r.precise))
        throw new CommandError(422, "INVALID_REQUEST");
      const saved =
        await tx.$executeRaw`INSERT INTO replenishment_tracking(tenant_id,revision_id,warehouse_id,actor_id)
    VALUES(${t}::uuid,${id}::uuid,${dest.id}::uuid,${actor.actorId}::uuid) ON CONFLICT DO NOTHING`;
      if (!saved) conflict();
      return { factId: id, result: { id, version: d.version } };
    },
  });
}
