import { createHash, randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  replenishmentPage,
  type replenishmentCommand,
} from "@build-control/contracts/access";
import { availability } from "./projection.js";
import { Prisma } from "../../generated/prisma/client.js";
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
  need AS (SELECT ${p}::uuid AS project_id,line AS line_id, material AS material_id,quantity
    FROM jsonb_to_recordset(${JSON.stringify(needs)}::jsonb) AS n(line uuid,material uuid,quantity numeric)),
  ${availability(t, p)}, stock AS (
    SELECT material_id,sum(physical) AS physical,sum(held) AS held,sum(at_crews) AS at_crews
    FROM location_stock GROUP BY material_id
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
  return replenishmentPage.parse({
    rows,
    ...(await loadDraft(tx, scope.tenantId, scope.projectId, snapshot)),
  });
}

export async function loadDraft(
  tx: Tx,
  tenantId: string,
  projectId: string | null,
  snapshot: string,
) {
  const [last] = await tx.$queryRaw<
    { id: string; version: number; current: boolean; created: Date }[]
  >`
    SELECT id,revision AS version,source_hash=${snapshot} AS current,created_at AS created
    FROM replenishment_revision WHERE tenant_id=${tenantId}::uuid AND ${projectId === null ? Prisma.sql`project_id IS NULL` : Prisma.sql`project_id=${projectId}::uuid`}
    ORDER BY revision DESC LIMIT 1`;
  const items = last
    ? await tx.$queryRaw<Omit<DraftItem, "nameKy">[]>`
    SELECT i.material_id AS "materialId",m.version AS "materialVersion",m.name,m.source_code AS code,u.symbol,
      trim_scale(i.quantity)::text AS quantity
    FROM replenishment_item i JOIN catalog_material m ON (m.tenant_id,m.id)=(i.tenant_id,i.material_id)
    JOIN catalog_measurement_unit u ON (u.tenant_id,u.id)=(i.tenant_id,i.unit_id)
    WHERE i.tenant_id=${tenantId}::uuid AND i.revision_id=${last.id}::uuid ORDER BY m.name,m.id`
    : [];
  return {
    snapshot,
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
  };
}

export async function recordDraft(
  tx: Tx,
  actor: string,
  d: Omit<z.output<typeof replenishmentCommand>, "projectId"> & {
    projectId: string | null;
  },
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
