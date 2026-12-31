import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  dispatchCommand,
  reservationsQuery,
  reservationsPage,
  reservationsCommand,
  reservationsReceipt,
} from "@build-control/contracts/access";
import {
  executeCommand,
  CommandError,
  checkVersion,
} from "../../common/command.js";
import { memberships, lockActors, type Identity } from "../access/service.js";
import { inventoryDocument, recordInventory } from "../inventory/ledger.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";
type Tx = Prisma.TransactionClient;
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
function insufficient(): never {
  throw new CommandError(422, "INVALID_QUANTITY");
}
const dispatch = dispatchCommand;
type Command = z.infer<typeof reservationsCommand> | z.infer<typeof dispatch>;
const scope = (member: string) =>
  Prisma.sql`EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=r.tenant_id AND a.resource_id=r.warehouse_id AND a.kind='warehouse' AND a.role='WH' AND a.active AND a.membership_id=${member}::uuid)`;

export async function readReservations(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const q = reservationsQuery.safeParse(input);
  if (!q.success) invalid();
  const t = q.data.tenantId;
  await expireDue(db, actor, t);
  return db.$transaction(
    async (tx) => {
      const wh = (await memberships(tx, actor, t)).find((m) => m.role === "WH");
      if (!wh) deny();
      const lines =
        await tx.$queryRaw`SELECT b.id,p.name AS project,c.label AS recipient,r.due::text,u.scale,(r.submitted_at AT TIME ZONE 'Asia/Bishkek')::date::text AS "createdDay",m.tracking_mode='INDIVIDUAL' AS individual,m.usage_type='RETURNABLE' AS returnable,b.request_id AS "requestId",r.warehouse_id AS "warehouseId",b.material_id AS "materialId",b.unit_id AS "unitId",m.name,u.symbol AS unit,b.version,b.quantity::text,b.outstanding::text,b.reserved::text,b.shortage::text,${holdProjection(true)}
 FROM supply_reservable b JOIN supply_request r ON r.tenant_id=b.tenant_id AND r.id=b.request_id
 JOIN project p ON p.tenant_id=r.tenant_id AND p.id=r.project_id JOIN project_brigade c ON c.tenant_id=r.tenant_id AND c.id=r.recipient_id JOIN catalog_material m ON m.tenant_id=b.tenant_id AND m.id=b.material_id JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 WHERE r.tenant_id=${t}::uuid AND b.state='APPROVED' AND ${scope(wh.id)} ORDER BY r.due,b.id`;
      return reservationsPage.parse({ lines });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
function holdProjection(warehouse: boolean) {
  const source = warehouse
    ? Prisma.sql`'locationId',s.id,'assetId',h.asset_id,`
    : Prisma.empty;
  return Prisma.sql`coalesce((SELECT jsonb_agg(jsonb_build_object('holdId',h.hold_id,'location',s.name,${source}'remaining',trim_scale(h.remaining)::text,'dispatched',trim_scale(h.dispatched)::text,'expiresAt',to_char(h.expires_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'state',CASE WHEN h.expired THEN 'EXPIRED' WHEN h.remaining=0 AND h.dispatched=h.original THEN 'USED' WHEN h.remaining=0 THEN 'RELEASED' WHEN h.expires_at<=clock_timestamp() THEN 'DUE' WHEN h.dispatched>0 THEN 'PARTIAL_USED' ELSE 'ACTIVE' END) ORDER BY h.expires_at,h.hold_id)
 FROM supply_hold h JOIN stock_location s ON s.tenant_id=h.tenant_id AND s.id=h.location_id WHERE h.tenant_id=b.tenant_id AND h.line_id=b.id),'[]'::jsonb) AS holds`;
}
export const holdList = holdProjection(false);

// Reconcile due holds with a live warehouse session. Each release is a separately
// auditable command. A concurrent winner forces a fresh read of the line.
async function expireDue(db: PrismaClient, actor: Identity, t: string) {
  let last = "";
  for (;;) {
    const due = await db.$transaction(async (tx) => {
      const wh = (await memberships(tx, actor, t)).find((m) => m.role === "WH");
      if (!wh) deny();
      const [next] = await tx.$queryRaw<
        { lineId: string; holdId: string; expectedVersion: number }[]
      >`SELECT b.id AS "lineId",h.hold_id AS "holdId",b.version AS "expectedVersion" FROM supply_hold h JOIN supply_reservable b ON b.tenant_id=h.tenant_id AND b.id=h.line_id JOIN supply_request r ON r.tenant_id=b.tenant_id AND r.id=b.request_id WHERE r.tenant_id=${t}::uuid AND ${scope(wh.id)} AND h.remaining>0 AND h.expires_at<=clock_timestamp() AND b.state='APPROVED' ORDER BY h.expires_at,h.hold_id LIMIT 1`;
      return next;
    });
    if (!due) return;
    const current = due.holdId + ":" + due.expectedVersion;
    if (last === current) conflict();
    last = current;
    try {
      await writeReservations(db, actor, {
        ...due,
        tenantId: t,
        kind: "EXPIRE",
        commandKey: randomUUID(),
      });
    } catch (e) {
      if (!(e instanceof CommandError && e.code === "VERSION_CONFLICT"))
        throw e;
    }
  }
}
export function writeReservations(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const command = reservationsCommand.safeParse(input);
  if (!command.success)
    return Promise.reject(new CommandError(422, "INVALID_REQUEST"));
  return apply(db, actor, command.data, correlationId);
}
// Called by the transfer controller, never by the reservation endpoint.
export async function dispatchReserved(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = dispatch.safeParse(input);
  if (!parsed.success) invalid();
  return apply(db, actor, parsed.data, correlationId);
}
async function apply(
  db: PrismaClient,
  actor: Identity,
  d: Command,
  correlationId: string,
) {
  const t = d.tenantId;
  return executeCommand(db, {
    tenantId: t,
    actorId: actor.actorId,
    scopeId: d.lineId,
    commandKey: d.commandKey,
    operation: "reservation." + d.kind,
    correlationId,
    payload: d,
    parseResult: (v) => reservationsReceipt.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [actor.actorId]);
      const wh = (await memberships(tx, actor, t)).find((m) => m.role === "WH");
      if (!wh) deny();
      const [allowed] = await tx.$queryRaw<
        unknown[]
      >`SELECT l.id FROM supply_line l JOIN supply_request r ON r.tenant_id=l.tenant_id AND r.id=l.request_id WHERE l.tenant_id=${t}::uuid AND l.id=${d.lineId}::uuid AND ${scope(wh.id)}`;
      if (!allowed) deny();
      return "WH";
    },
    apply: async (tx) => post(tx, actor, d, correlationId),
  });
}
async function post(
  tx: Tx,
  actor: Identity,
  d: Command,
  correlationId: string,
) {
  const t = d.tenantId;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${t}::uuid::text,68300))`;
  const [line] = await tx.$queryRaw<
    (Basis & {
      materialId: string;
      unitId: string;
      warehouse: string;
      returnable: boolean;
      version: number;
      shortage: string;
    })[]
  >`SELECT (m.usage_type='RETURNABLE') AS returnable,b.material_id AS "materialId",b.unit_id AS "unitId",r.warehouse_id AS warehouse,b.version,b.shortage::text,u.symbol,u.scale,m.tracking_mode AS "trackingMode"
 FROM supply_reservable b JOIN supply_request r ON r.tenant_id=b.tenant_id AND r.id=b.request_id
 JOIN catalog_material m ON m.tenant_id=b.tenant_id AND m.id=b.material_id JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id
 JOIN project p ON p.tenant_id=r.tenant_id AND p.id=r.project_id
 WHERE b.tenant_id=${t}::uuid AND b.id=${d.lineId}::uuid AND b.state='APPROVED' AND (p.status='ACTIVE' OR ${d.kind === "EXPIRE"}::boolean) FOR UPDATE OF m`;
  if (!line) conflict();
  checkVersion(line.version, d.expectedVersion);
  const [own] =
    d.kind === "RESERVE"
      ? []
      : await tx.$queryRaw<
          {
            location: string;
            asset: string | null;
            remaining: string;
            expiresAt: Date;
          }[]
        >`SELECT location_id AS location,asset_id AS asset,remaining::text,expires_at AS "expiresAt" FROM supply_hold WHERE tenant_id=${t}::uuid AND line_id=${d.lineId}::uuid AND hold_id=${d.holdId}::uuid AND remaining>0`;
  if (d.kind !== "RESERVE" && !own) conflict();
  const from = d.kind === "RESERVE" ? d.locationId : own?.location;
  const asset = d.kind === "RESERVE" ? d.assetId : (own?.asset ?? null);
  if (
    line.returnable &&
    asset &&
    (d.kind === "RESERVE" || d.kind === "DISPATCH")
  ) {
    const [registered] = await tx.$queryRaw<
      unknown[]
    >`SELECT 1 FROM equipment_asset WHERE tenant_id=${t}::uuid AND material_id=${line.materialId}::uuid AND asset_id=${asset}::uuid`;
    if (!registered) invalid();
  }
  if (d.kind === "DISPATCH" && !!d.returnDue !== line.returnable) invalid();
  const expiry = d.kind === "RESERVE" ? new Date(d.expiresAt) : own?.expiresAt;
  const target = d.kind === "DISPATCH" ? d.transitId : null;
  const requested = d.kind === "EXPIRE" ? own?.remaining : d.quantity;
  if (!from || !expiry || !requested) invalid();
  if (
    !validQuantity(requested, line) ||
    (line.trackingMode === "INDIVIDUAL" && !/^1(?:\.0+)?$/.test(requested))
  )
    insufficient();
  const locations = await tx.$queryRaw<
    { id: string; kind: string }[]
  >`SELECT id,kind FROM stock_location WHERE tenant_id=${t}::uuid AND warehouse_id=${line.warehouse}::uuid AND active AND id IN (${from}::uuid,${target}::uuid) ORDER BY id FOR UPDATE`;
  if (
    !locations.some(
      (l) => l.id === from && ["ZONE", "TEMP"].includes(l.kind),
    ) ||
    (target && !locations.some((l) => l.id === target && l.kind === "TRANSIT"))
  )
    invalid();
  const [basis] = await tx.$queryRaw<
    {
      version: number;
      destination: number;
      quantity: string;
      partial: boolean;
      due: boolean;
      now: Date;
    }[]
  >`WITH q AS (SELECT LEAST(${requested}::numeric,${line.shortage}::numeric,physical-held) AS possible,version FROM inventory_balance WHERE tenant_id=${t}::uuid AND location_id=${from}::uuid AND material_id=${line.materialId}::uuid AND asset_id IS NOT DISTINCT FROM ${asset}::uuid)
 SELECT q.version,coalesce(dest.version,0) AS destination,trim_scale(q.possible)::text AS quantity,q.possible<${requested}::numeric AS partial,clock_timestamp()>=${expiry} AS due,clock_timestamp() AS now FROM q LEFT JOIN inventory_balance dest ON dest.tenant_id=${t}::uuid AND dest.location_id=${target}::uuid AND dest.material_id=${line.materialId}::uuid AND dest.asset_id IS NOT DISTINCT FROM ${asset}::uuid`;
  if (!basis) insufficient();
  if (basis.due !== (d.kind === "EXPIRE")) conflict();
  const quantity = d.kind === "RESERVE" ? basis.quantity : requested;
  if (!/[1-9]/.test(quantity)) insufficient();
  const id = randomUUID(),
    version = line.version + 1;
  const base = {
    materialId: line.materialId,
    unitId: line.unitId,
    assetId: asset,
    from,
    quantity,
  };
  const first = {
    ...base,
    lineId: randomUUID(),
    to: null,
    fromVersion: basis.version,
    toVersion: 0,
    ...(d.kind === "RESERVE"
      ? { kind: "HOLD" }
      : { kind: "RELEASE", holdId: d.holdId }),
    ...(d.kind === "RELEASE" ? { reason: d.reason } : {}),
  };
  const lines = [
    first,
    ...(target
      ? [
          {
            ...base,
            lineId: randomUUID(),
            kind: "MOVE",
            to: target,
            fromVersion: basis.version + 1,
            toVersion: basis.destination,
          },
        ]
      : []),
  ];
  const doc = inventoryDocument.parse({
    tenantId: t,
    commandKey: d.commandKey,
    sourceId: id,
    reference: d.kind === "DISPATCH" ? d.document : d.lineId,
    effectiveAt: basis.now.toISOString(),
    lines,
  });
  const { result } = await recordInventory(tx, actor, doc, correlationId);
  const fact = result.lines[0]?.factId;
  if (!fact) invalid();
  const holdId = d.kind === "RESERVE" ? fact : d.holdId;
  await tx.$executeRaw`INSERT INTO supply_reservation_event(tenant_id,id,line_id,version,hold_id,fact_id,move_id,kind,expires_at,recorded_at) VALUES(${t}::uuid,${id}::uuid,${d.lineId}::uuid,${version}::int,${holdId}::uuid,${fact}::uuid,${result.lines[1]?.factId ?? null}::uuid,${d.kind},${expiry},${basis.now})`;
  if (d.kind === "DISPATCH") {
    const inserted =
      await tx.$executeRaw`INSERT INTO supply_dispatch(tenant_id,id,document,sender_id,recipient_id,carrier)
 SELECT r.tenant_id,${id}::uuid,${d.document},${actor.actorId}::uuid,r.recipient_id,${d.carrier} FROM supply_request r JOIN supply_line l ON l.tenant_id=r.tenant_id AND l.request_id=r.id WHERE r.tenant_id=${t}::uuid AND l.id=${d.lineId}::uuid ON CONFLICT DO NOTHING`;
    if (!inserted) conflict();
    if (
      d.returnDue &&
      !(await tx.$executeRaw`INSERT INTO equipment_term(tenant_id,dispatch_id,due) SELECT ${t}::uuid,${id}::uuid,${d.returnDue}::date WHERE ${d.returnDue}::date>=(clock_timestamp() AT TIME ZONE 'Asia/Bishkek')::date`)
    )
      invalid();
  }
  return {
    factId: id,
    result: {
      id,
      version,
      holdId,
      quantity,
      partial: d.kind === "RESERVE" && basis.partial,
    },
  };
}
