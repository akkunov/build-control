import { createHash, randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  replenishmentPage,
  type replenishmentCommand,
} from "@build-control/contracts/access";
import type { Prisma } from "../../generated/prisma/client.js";
import { CommandError, checkVersion } from "../../common/command.js";
import { libraryMaterial } from "./suggestions.js";

type Tx = Prisma.TransactionClient;
type Scope = { tenantId: string; projectId: string };
type Summary = z.output<typeof replenishmentPage>;
type Stock = Summary["rows"][number];
type DraftItem = NonNullable<Summary["draft"]>["items"][number];
type Need = { lineId: string; materialId: string; quantity: string };

// Apply each earmarked segment on its own plan line first. Only the unheld
// warehouse balance is fungible across lines. Approval alone is not stock.
async function balances(
  tx: Tx,
  { tenantId: t, projectId: p }: Scope,
  amounts: Need[],
) {
  if (!amounts.length) return [];
  const needs = amounts.map(({ lineId, materialId, quantity }) => ({
    line: lineId,
    material: materialId,
    quantity,
  }));
  return tx.$queryRaw<Stock[]>`WITH
  need AS (SELECT line AS line_id, material AS material_id,quantity
    FROM jsonb_to_recordset(${JSON.stringify(needs)}::jsonb) AS n(line uuid,material uuid,quantity numeric)),
  stock AS (
    SELECT b.material_id,
      sum(b.physical) FILTER(WHERE l.kind IN ('ZONE','TEMP')) AS physical,
      sum(b.held) FILTER(WHERE l.kind IN ('ZONE','TEMP')) AS held,
      sum(b.physical-b.held) FILTER(WHERE l.kind='BRIGADE' AND l.project_id=${p}::uuid) AS at_crews
    FROM inventory_balance b
    JOIN stock_location l ON (l.tenant_id,l.id)=(b.tenant_id,b.location_id)
    JOIN storage_warehouse w ON (w.tenant_id,w.id)=(l.tenant_id,l.warehouse_id)
    WHERE b.tenant_id=${t}::uuid AND b.asset_id IS NULL AND l.active
      AND (w.project_id IS NULL OR w.project_id=${p}::uuid)
      AND (l.project_id IS NULL OR l.project_id=${p}::uuid)
      AND b.material_id IN (SELECT material_id FROM need)
    GROUP BY b.material_id
  ), supply AS (
    SELECT b.plan_line AS line_id,b.material_id,sum(b.reserved) AS reserved,
      sum(b.shortage) AS unreserved,sum(b.transit) AS transit,sum(l.pending) AS pending_loss,
      sum(c.closed) AS closed
    FROM supply_reservable b LEFT JOIN supply_losses l ON (l.tenant_id,l.line_id)=(b.tenant_id,b.id)
    LEFT JOIN LATERAL (
      SELECT sum(d.quantity) AS closed FROM supply_reservation_event e
      JOIN supply_delivery d ON (d.tenant_id,d.dispatch_id)=(e.tenant_id,e.id)
      WHERE (e.tenant_id,e.line_id)=(b.tenant_id,b.id) AND e.kind='DISPATCH' AND d.kind='CLOSE'
    ) c ON TRUE
    WHERE b.tenant_id=${t}::uuid AND b.project_id=${p}::uuid
    GROUP BY b.plan_line,b.material_id
  ), assigned AS (
    SELECT line_id,material_id,sum(remaining) FILTER (WHERE kind<>'EXPENSE') AS allocated,
      sum(remaining) FILTER (WHERE kind='EXPENSE') AS reviewing
    FROM brigade_segment WHERE tenant_id=${t}::uuid AND project_id=${p}::uuid AND kind<>'REQUEST'
    GROUP BY line_id,material_id
  ), expense AS (
    SELECT a.line_id,r.material_id,sum(r.posted) AS consumed FROM consumption_balance r
    JOIN project_assignment a ON (a.tenant_id,a.project_id,a.id)=(r.tenant_id,r.project_id,r.assignment_id)
    WHERE r.tenant_id=${t}::uuid AND r.project_id=${p}::uuid GROUP BY a.line_id,r.material_id
  ), lines AS (
    SELECT n.material_id,n.quantity,coalesce(s.reserved,0) AS reserved,coalesce(s.unreserved,0) AS unreserved,
      coalesce(s.transit,0) AS transit,coalesce(s.closed,0) AS closed,coalesce(s.pending_loss,0) AS pending_loss,
      coalesce(a.allocated,0) AS allocated,coalesce(a.reviewing,0) AS reviewing,coalesce(e.consumed,0) AS consumed
    FROM need n LEFT JOIN supply s USING(line_id,material_id)
    LEFT JOIN assigned a USING(line_id,material_id) LEFT JOIN expense e USING(line_id,material_id)
  ), totals AS (
    SELECT material_id,sum(reserved) AS reserved,sum(unreserved) AS unreserved,sum(transit) AS transit,
      sum(allocated) AS allocated,sum(reviewing) AS reviewing,sum(consumed) AS consumed,
      sum(closed) AS closed,sum(pending_loss) AS pending_loss,
      sum(greatest(0,quantity-reserved-transit-allocated-reviewing-consumed-closed-pending_loss)) AS remaining
    FROM lines GROUP BY material_id
  )
  SELECT a.material_id AS "materialId",trim_scale(coalesce(s.physical,0))::text AS physical,
    trim_scale(coalesce(s.held,0))::text AS held,trim_scale(v.free)::text AS free,
    trim_scale(coalesce(s.at_crews,0))::text AS "atCrews",
    trim_scale(reserved)::text AS reserved,trim_scale(unreserved)::text AS unreserved,
    trim_scale(transit)::text AS transit,trim_scale(allocated)::text AS allocated,
    trim_scale(reviewing)::text AS reviewing,trim_scale(consumed)::text AS consumed,
    trim_scale(closed)::text AS closed,trim_scale(pending_loss)::text AS "pendingLoss",
    trim_scale(remaining)::text AS remaining,trim_scale(q.shortage)::text AS shortage,
    min_scale(q.shortage)>u.scale AS "needsPrecisionReview"
  FROM totals a LEFT JOIN stock s USING(material_id)
  JOIN catalog_material m ON m.tenant_id=${t}::uuid AND m.id=a.material_id
  JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(m.tenant_id,m.unit_id)
  CROSS JOIN LATERAL (SELECT coalesce(s.physical-s.held,0) AS free) v
  CROSS JOIN LATERAL (SELECT greatest(0,a.remaining-v.free) AS shortage) q
  ORDER BY a.material_id`;
}

export async function replenishment(
  tx: Tx,
  scope: Scope,
  plan: { snapshot: string; amounts: Need[] },
) {
  const rows = await balances(tx, scope, plan.amounts);
  const snapshot = createHash("sha256")
    .update(JSON.stringify([plan.snapshot, rows]))
    .digest("hex");
  const [last] = await tx.$queryRaw<
    { id: string; version: number; current: boolean; created: Date }[]
  >`
    SELECT id,revision AS version,source_hash=${snapshot} AS current,created_at AS created
    FROM replenishment_revision WHERE tenant_id=${scope.tenantId}::uuid AND project_id=${scope.projectId}::uuid
    ORDER BY revision DESC LIMIT 1`;
  const items = last
    ? await tx.$queryRaw<Omit<DraftItem, "nameKy">[]>`
    SELECT i.material_id AS "materialId",m.version AS "materialVersion",m.name,m.source_code AS code,u.symbol,
      trim_scale(i.quantity)::text AS quantity
    FROM replenishment_item i JOIN catalog_material m ON (m.tenant_id,m.id)=(i.tenant_id,i.material_id)
    JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(i.tenant_id,i.unit_id)
    WHERE i.tenant_id=${scope.tenantId}::uuid AND i.revision_id=${last.id}::uuid ORDER BY m.name,m.id`
    : [];
  return replenishmentPage.parse({
    snapshot,
    rows,
    version: last?.version ?? 0,
    draft:
      last && items.length
        ? {
            current: last.current,
            createdAt: last.created.toISOString(),
            items: items.map((item) => {
              const ref = libraryMaterial(item);
              return {
                ...item,
                name: ref?.names.ru ?? item.name,
                nameKy: ref?.names.ky ?? null,
              };
            }),
          }
        : null,
  });
}

export async function recordDraft(
  tx: Tx,
  actor: string,
  d: z.output<typeof replenishmentCommand>,
  summary: Summary,
  pending: number,
) {
  checkVersion(summary.version, d.version);
  if (summary.snapshot !== d.snapshot)
    throw new CommandError(409, "VERSION_CONFLICT");
  const ids = new Set(d.materialIds);
  const items = summary.rows.filter(
    (r) => ids.has(r.materialId) && r.shortage !== "0",
  );
  if (
    items.length !== d.materialIds.length ||
    (d.kind === "DISCARD"
      ? !summary.draft || items.length > 0
      : pending > 0 || !items.length)
  )
    throw new CommandError(422, "INVALID_REQUEST");
  if (
    summary.draft?.current &&
    summary.draft.items.length === items.length &&
    summary.draft.items.every((i) => ids.has(i.materialId))
  )
    throw new CommandError(409, "VERSION_CONFLICT");
  const id = randomUUID(),
    version = d.version + 1;
  await tx.$executeRaw`INSERT INTO replenishment_revision(tenant_id,project_id,id,revision,source_hash,actor_id)
    VALUES (${d.tenantId}::uuid,${d.projectId}::uuid,${id}::uuid,${version}::int,${d.snapshot},${actor}::uuid)`;
  const saved =
    await tx.$executeRaw`INSERT INTO replenishment_item(tenant_id,revision_id,material_id,unit_id,quantity)
    SELECT m.tenant_id,${id}::uuid,m.id,m.unit_id,i.shortage FROM
    jsonb_to_recordset(${JSON.stringify(items)}::jsonb) AS i("materialId" uuid,shortage numeric)
    JOIN catalog_material m ON m.tenant_id=${d.tenantId}::uuid AND m.id=i."materialId" AND m.active ORDER BY m.id`;
  if (saved !== items.length) throw new CommandError(409, "VERSION_CONFLICT");
  return { factId: id, result: { id, version, saved } };
}
