import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  checkVersion,
  CommandError,
  executeCommand,
} from "../../common/command.js";
import { memberships, type Identity } from "../access/service.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";

const id = z.uuid(),
  version = z.int().nonnegative();
const line = z
  .strictObject({
    lineId: id,
    materialId: id,
    unitId: id,
    assetId: id.nullable(),
    quantity: z
      .string()
      .min(1)
      .max(128)
      .regex(/^(0|[1-9]\d*)(\.\d+)?$/)
      .regex(/[1-9]/),
    from: id.nullable(),
    to: id.nullable(),
    fromVersion: version,
    toVersion: version,
    kind: z.enum([
      "OPENING",
      "RECEIPT",
      "MOVE",
      "CONSUMPTION",
      "DISPOSAL",
      "HOLD",
      "RELEASE",
      "CORRECTION",
    ]),
    holdId: id.optional(),
    correctionOf: id.optional(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .refine((x) => {
    if (x.from === x.to || (!x.from && x.fromVersion) || (!x.to && x.toVersion))
      return false;
    if (
      (x.kind === "RELEASE") !== !!x.holdId ||
      (x.kind === "CORRECTION") !== !!x.correctionOf
    )
      return false;
    switch (x.kind) {
      case "OPENING":
        return !x.from && x.toVersion === 0;
      case "RECEIPT":
        return !x.from;
      case "MOVE":
        return !!x.from && !!x.to;
      case "CORRECTION":
        return !!x.reason;
      default:
        return !x.to;
    }
  });
export const inventoryDocument = z
  .strictObject({
    tenantId: id,
    commandKey: id,
    sourceId: id,
    reference: z.string().trim().min(1).max(160),
    effectiveAt: z.iso.datetime({ offset: true }),
    lines: z.array(line).min(1),
  })
  .refine(
    (d) =>
      new Set(d.lines.map((l) => l.lineId)).size === d.lines.length &&
      (!d.lines.some((l) => l.kind === "OPENING") ||
        d.lines.every((l) => l.kind === "OPENING")),
  );
type Document = z.infer<typeof inventoryDocument>;
type Line = Document["lines"][number];
type Tx = Prisma.TransactionClient;
const receipt = z.strictObject({
  id,
  version: z.literal(1),
  lines: z.array(z.strictObject({ lineId: id, factId: id })),
});
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
function quantityError(): never {
  throw new CommandError(422, "INVALID_QUANTITY");
}

// A source module supplies its live, policy-checked document, never a browser flag.
// Resolve it on the command transaction, including on a replay after access changes.
export type SourceResolver = (
  tx: Tx,
  actor: Identity,
  tenantId: string,
  sourceId: string,
) => Promise<unknown>;
export async function postInventory(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  resolve: SourceResolver,
  correlationId: string = randomUUID(),
) {
  const parsed = inventoryDocument.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data,
    t = d.tenantId;
  const ids = [
    ...new Set(
      d.lines
        .flatMap((l) => [l.from, l.to])
        .filter((s): s is string => s !== null),
    ),
  ].sort();
  return executeCommand(db, {
    tenantId: t,
    commandKey: d.commandKey,
    actorId: actor.actorId,
    operation: "inventory.post",
    scopeId: d.sourceId,
    correlationId,
    payload: d,
    parseResult: (v) => receipt.parse(v),
    authorize: async (tx) => {
      const role = (await memberships(tx, actor, t)).find(
        (r) => r.role === "WH",
      );
      if (!role) deny();
      const scopes = await tx.$queryRaw<
        { id: string }[]
      >`SELECT l.id FROM stock_location l JOIN access_assignment a ON a.tenant_id=l.tenant_id AND a.resource_id=l.warehouse_id AND a.kind='warehouse' AND a.role='WH' AND a.active WHERE l.tenant_id=${t}::uuid AND a.membership_id=${role.id}::uuid AND l.id IN (${Prisma.join(ids.map((v) => Prisma.sql`${v}::uuid`))}) ORDER BY l.id FOR SHARE OF a`;
      if (scopes.length !== ids.length) deny();

      const source = await resolve(tx, actor, t, d.sourceId);
      const verified = inventoryDocument.safeParse({
        ...(typeof source === "object" && source !== null ? source : {}),
        commandKey: d.commandKey,
      });
      if (
        !verified.success ||
        JSON.stringify(verified.data) !== JSON.stringify(d)
      )
        deny();
      return "WH";
    },
    apply: (tx) => recordInventory(tx, actor, d, correlationId),
  });
}

// Trusted domain owners call this only inside an authorized command transaction.
export async function recordInventory(
  tx: Tx,
  actor: Identity,
  d: Document,
  correlationId: string,
  purpose: "NORMAL" | "MAINTENANCE" | "CASE" | "RETURN" = "NORMAL",
) {
  const t = d.tenantId;
  const ids = [
    ...new Set(
      d.lines
        .flatMap((l) => [l.from, l.to])
        .filter((s): s is string => s !== null),
    ),
  ].sort();
  const mats = [...new Set(d.lines.map((l) => l.materialId))].sort();

  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${t}::uuid::text,68300))`;
  const materials = await tx.$queryRaw<
    (Basis & { id: string; unitId: string; usage: string })[]
  >`
 SELECT m.id,m.unit_id AS "unitId",m.usage_type AS usage,m.tracking_mode AS "trackingMode",u.symbol,u.scale
 FROM catalog_material m JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 WHERE m.tenant_id=${t}::uuid AND m.active AND m.id IN (${Prisma.join(mats.map((v) => Prisma.sql`${v}::uuid`))}) ORDER BY m.id FOR UPDATE OF m`;
  if (materials.length !== mats.length) invalid();
  const locations = await tx.$queryRaw<
    { id: string; kind: string }[]
  >`SELECT id,kind FROM stock_location l WHERE NOT EXISTS(SELECT 1 FROM project p WHERE p.tenant_id=l.tenant_id AND p.id=l.project_id AND p.status='CLOSED') AND tenant_id=${t}::uuid AND active AND id IN (${Prisma.join(ids.map((v) => Prisma.sql`${v}::uuid`))}) ORDER BY id FOR UPDATE`;
  if (locations.length !== ids.length) conflict();
  // Re-read after the row locks. A movement racing a zone snapshot must see its lock.
  const physical = [
    ...new Set(
      d.lines
        .filter((l) => l.kind !== "HOLD" && l.kind !== "RELEASE")
        .flatMap((l) => [l.from, l.to])
        .filter((v): v is string => !!v),
    ),
  ];
  if (physical.length) {
    const [locked] = await tx.$queryRaw<
      unknown[]
    >`SELECT 1 FROM count_zone WHERE tenant_id=${t}::uuid AND location_id IN (${Prisma.join(physical.map((v) => Prisma.sql`${v}::uuid`))}) AND step='LOCK_ZONE' LIMIT 1`;
    if (locked) conflict();
  }
  const factId = randomUUID();
  const added =
    await tx.$executeRaw`INSERT INTO inventory_document(tenant_id,id,source_id,reference,actor_id,correlation_id,effective_at) VALUES(${t}::uuid,${factId}::uuid,${d.sourceId}::uuid,${d.reference},${actor.actorId}::uuid,${correlationId},${d.effectiveAt}::timestamptz) ON CONFLICT DO NOTHING`;
  if (!added) conflict();
  const lines = [];
  for (const l of d.lines) {
    const material = materials.find((m) => m.id === l.materialId);
    if (!material || material.unitId !== l.unitId) invalid();
    if (
      !validQuantity(l.quantity, material) ||
      (material.trackingMode === "INDIVIDUAL") !== !!l.assetId ||
      (l.assetId && !/^1(?:\.0+)?$/.test(l.quantity))
    )
      quantityError();
    if (l.kind === "CONSUMPTION" && material.usage === "RETURNABLE") invalid();
    const from = locations.find((x) => x.id === l.from);
    const target = locations.find((x) => x.id === l.to);
    if (l.assetId && material.usage === "RETURNABLE") {
      // Holds and physical moves share the material lock with service commands.
      // A fault must not prevent releasing a reservation or returning into quarantine.
      const [technical] = await tx.$queryRaw<
        { blocked: boolean }[]
      >`SELECT blocked FROM equipment_condition WHERE tenant_id=${t}::uuid AND asset_id=${l.assetId}::uuid`;
      if (
        technical &&
        purpose !== "CASE" &&
        ["DISPOSAL", "CORRECTION"].includes(l.kind)
      )
        invalid();
      if (
        l.kind === "MOVE" &&
        purpose !== "MAINTENANCE" &&
        from &&
        ["QUARANTINE", "SERVICE"].includes(from.kind)
      )
        invalid();
      if (technical?.blocked && purpose !== "MAINTENANCE") {
        if (l.kind === "HOLD" && purpose !== "CASE" && purpose !== "RETURN")
          conflict();
        if (
          l.kind === "MOVE" &&
          target?.kind !== "QUARANTINE" &&
          !(purpose === "RETURN" && target?.kind === "TRANSIT")
        )
          conflict();
      }
    }
    if (
      from &&
      !(
        purpose === "CASE" &&
        (l.assetId || material.usage === "CONSUMABLE") &&
        from.kind === "QUARANTINE" &&
        l.kind === "HOLD"
      ) &&
      ["TRANSIT", "QUARANTINE", "SERVICE"].includes(from.kind) &&
      ["HOLD", "CONSUMPTION"].includes(l.kind)
    )
      invalid();
    lines.push({
      lineId: l.lineId,
      factId: await append(tx, t, factId, l),
    });
  }
  return { factId, result: { id: factId, lines, version: 1 as const } };
}

async function append(tx: Tx, t: string, doc: string, l: Line) {
  const material = l.materialId,
    asset = l.assetId,
    q = l.quantity;
  const [source] = await tx.$queryRaw<
    { version: number; available: boolean }[]
  >`SELECT version,physical-held>=${q}::numeric AS available FROM inventory_balance WHERE tenant_id=${t}::uuid AND material_id=${material}::uuid AND location_id=${l.from}::uuid AND asset_id IS NOT DISTINCT FROM ${asset}::uuid`;
  checkVersion(source?.version ?? 0, l.fromVersion);
  if (l.from && l.kind !== "RELEASE" && !source?.available) quantityError();
  if (l.to) {
    const [target] = await tx.$queryRaw<
      { version: number }[]
    >`SELECT version FROM inventory_balance WHERE tenant_id=${t}::uuid AND material_id=${material}::uuid AND location_id=${l.to}::uuid AND asset_id IS NOT DISTINCT FROM ${asset}::uuid`;
    checkVersion(target?.version ?? 0, l.toVersion);
  }
  if (l.holdId) {
    const [hold] = await tx.$queryRaw<
      unknown[]
    >`SELECT 1 FROM inventory_fact f WHERE f.tenant_id=${t}::uuid AND f.id=${l.holdId}::uuid AND f.kind='HOLD' AND f.material_id=${material}::uuid AND f.asset_id IS NOT DISTINCT FROM ${asset}::uuid AND f.from_id=${l.from}::uuid AND f.quantity>=${q}::numeric+COALESCE((SELECT sum(quantity) FROM inventory_fact WHERE tenant_id=f.tenant_id AND hold_id=f.id),0)`;
    if (!hold) conflict();
  }
  if (l.correctionOf) {
    const [original] = await tx.$queryRaw<
      unknown[]
    >`SELECT 1 FROM inventory_fact f WHERE f.tenant_id=${t}::uuid AND f.id=${l.correctionOf}::uuid AND f.kind NOT IN ('HOLD','RELEASE','CORRECTION') AND f.material_id=${material}::uuid AND f.asset_id IS NOT DISTINCT FROM ${asset}::uuid AND f.from_id IS NOT DISTINCT FROM ${l.to}::uuid AND f.to_id IS NOT DISTINCT FROM ${l.from}::uuid AND f.quantity>=${q}::numeric+COALESCE((SELECT sum(quantity) FROM inventory_fact WHERE tenant_id=f.tenant_id AND correction_of=f.id),0)`;
    if (!original) conflict();
  }
  const entryId = randomUUID();
  const inserted =
    await tx.$executeRaw`INSERT INTO inventory_fact(tenant_id,id,document_id,line_id,kind,material_id,unit_id,asset_id,from_id,to_id,quantity,hold_id,correction_of,reason)
VALUES(${t}::uuid,${entryId}::uuid,${doc}::uuid,${l.lineId}::uuid,${l.kind},${material}::uuid,${l.unitId}::uuid,${asset}::uuid,${l.from}::uuid,${l.to}::uuid,${q}::numeric,${l.holdId ?? null}::uuid,${l.correctionOf ?? null}::uuid,${l.reason ?? null}) ON CONFLICT DO NOTHING`;
  if (!inserted) conflict();
  return entryId;
}
