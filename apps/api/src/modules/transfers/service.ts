import { writeMaintenance } from "./maintenance.js";
import { handleLoan, readEquipment, registerAsset } from "./equipment.js";
import { readCases, writeCase } from "./cases.js";
import { stockOptions } from "./routing.js";
import { receivingOrders, validateOrderLine } from "./fulfillment.js";
import { readMoves, writeMove } from "./custody.js";
import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  transfersCommand,
  transfersQuery,
  transfersPage,
  transfersReceipt,
} from "@build-control/contracts/access";
import {
  CommandError,
  checkVersion,
  executeCommand,
} from "../../common/command.js";
import { memberships, lockActors, type Identity } from "../access/service.js";
import { dispatchReserved } from "../reservations/service.js";
import { inventoryDocument, recordInventory } from "../inventory/ledger.js";
import { validQuantity, type Basis } from "../catalog/quantity.js";
function deny(): never {
  throw new CommandError(403, "FORBIDDEN");
}
function invalid(): never {
  throw new CommandError(422, "INVALID_REQUEST");
}
function conflict(): never {
  throw new CommandError(409, "VERSION_CONFLICT");
}
const source = Prisma.sql`FROM supply_transfer s JOIN supply_line l ON l.tenant_id=s.tenant_id AND l.id=s.line_id
 JOIN supply_request r ON r.tenant_id=l.tenant_id AND r.id=l.request_id
 JOIN project_brigade b ON b.tenant_id=r.tenant_id AND b.id=r.recipient_id`;
function scope(role: string, member: string) {
  switch (role) {
    case "DIR":
      return Prisma.sql`TRUE`;
    case "BRG":
      return Prisma.sql`b.leader_id=${member}::uuid AND EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=r.tenant_id AND a.active AND a.membership_id=b.leader_id AND a.kind='crew' AND a.role='BRG' AND a.resource_id=b.id)`;
    case "ENG":
      return Prisma.sql`(EXISTS(SELECT 1 FROM project_foreman f WHERE f.tenant_id=r.tenant_id AND f.project_id=r.project_id AND f.membership_id=${member}::uuid) OR EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=r.tenant_id AND a.active AND a.membership_id=${member}::uuid AND a.role='ENG' AND a.resource_id=r.project_id))`;
    case "WH":
      return Prisma.sql`EXISTS(SELECT 1 FROM access_assignment a WHERE a.tenant_id=r.tenant_id AND a.active AND a.membership_id=${member}::uuid AND a.kind='warehouse' AND a.role='WH' AND a.resource_id=r.warehouse_id)`;
    default:
      return Prisma.sql`FALSE`;
  }
}
export async function readTransfers(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
) {
  const parsed = transfersQuery.safeParse(input);
  if (!parsed.success) invalid();
  const t = parsed.data.tenantId;
  return db.$transaction(
    async (tx) => {
      const role = parsed.data.viewRole;
      const roles = (await memberships(tx, actor, t)).filter(
        (m) => !role || m.role === role,
      );

      if (!roles.length) deny();
      const transfers =
        await tx.$queryRaw`SELECT s.id,m.name AS material,u.symbol AS unit,CASE WHEN ${role === "WH"} THEN r.warehouse_id END AS "warehouseId",(dispatch.recorded_at AT TIME ZONE 'Asia/Bishkek')::date::text AS "createdDay",p.name AS project,b.label AS recipient,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'damaged',x.kind='QUARANTINE') ORDER BY x.name,x.id)
 FROM stock_location x WHERE ${role === "BRG"} AND x.tenant_id=r.tenant_id AND x.active AND
 ((x.kind='BRIGADE' AND x.project_id=r.project_id AND x.brigade_id=b.id AND x.holder_id=b.leader_id) OR (x.kind='QUARANTINE' AND x.warehouse_id=r.warehouse_id))),'[]') AS destinations,
 s.line_id AS "lineId",s.document,s.sender_id AS "senderId",s.recipient_id AS "recipientId",s.carrier,s.transit_id AS "transitId",s.version,s.shipped::text,s.remaining::text,s.received::text,s.damaged::text,s.lost::text,(s.lost-s.decided)::text AS pending,
coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'at',to_char(e.created_at AT TIME ZONE 'Asia/Bishkek','DD.MM.YYYY HH24:MI'),'quantity',e.quantity::text,'document',e.document,'reason',e.reason) ORDER BY e.version) FROM supply_delivery e WHERE e.tenant_id=s.tenant_id AND e.dispatch_id=s.id),'[]') AS events
${source} JOIN supply_reservation_event dispatch ON dispatch.tenant_id=s.tenant_id AND dispatch.id=s.id JOIN project p ON p.tenant_id=r.tenant_id AND p.id=r.project_id JOIN catalog_material m ON m.tenant_id=s.tenant_id AND m.id=s.material_id JOIN catalog_measurement_unit u ON u.tenant_id=s.tenant_id AND u.id=s.unit_id WHERE s.tenant_id=${t}::uuid AND (${Prisma.join(
          roles.map((m) => scope(m.role, m.id)),
          " OR ",
        )}) ORDER BY s.id`;
      return transfersPage.parse({
        transfers,
        ...(parsed.data.fulfillments && role === "WH" && roles[0]
          ? { fulfillments: await receivingOrders(tx, t, roles[0].id) }
          : {}),
        ...(parsed.data.routing && (role === "WH" || role === "BRG")
          ? { stockOptions: await stockOptions(tx, t, roles) }
          : {}),
        ...(await readEquipment(tx, t, roles, actor.actorId)),
        cases: await readCases(tx, t, roles, actor.actorId),
        movements: await readMoves(tx, t, roles),
      });
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export async function writeTransfers(
  db: PrismaClient,
  actor: Identity,
  input: unknown,
  correlationId: string = randomUUID(),
) {
  const parsed = transfersCommand.safeParse(input);
  if (!parsed.success) invalid();
  const d = parsed.data;
  if (
    d.kind === "REPORT_FAULT" ||
    d.kind === "SCHEDULE_INSPECTION" ||
    d.kind === "INSPECT_ASSET" ||
    d.kind === "QUARANTINE_ASSET" ||
    d.kind === "SEND_SERVICE" ||
    d.kind === "RETURN_SERVICE" ||
    d.kind === "RESTORE_ASSET"
  )
    return writeMaintenance(db, actor, d, correlationId);
  if (
    d.kind === "REQUEST_RETURN" ||
    d.kind === "EXTEND_LOAN" ||
    d.kind === "REQUEST_EXTENSION" ||
    d.kind === "APPROVE_EXTENSION" ||
    d.kind === "REJECT_EXTENSION"
  )
    return handleLoan(db, actor, d, correlationId);
  if ("caseId" in d || d.kind === "REPORT_CASE")
    return writeCase(db, actor, d, correlationId);
  if ("moveId" in d || d.kind === "PREPARE")
    return writeMove(db, actor, d, correlationId);
  if (d.kind === "EXTERNAL" || d.kind === "REGISTER_ASSET") {
    const t = d.tenantId;
    return executeCommand(db, {
      tenantId: t,
      actorId: actor.actorId,
      scopeId: d.locationId,
      commandKey: d.commandKey,
      operation: "transfer." + d.kind,
      exclusiveTenant: d.kind === "EXTERNAL" && !!d.fulfillment,
      correlationId,
      payload: d,
      parseResult: (v) => transfersReceipt.parse(v),
      authorize: async (tx) => {
        await lockActors(tx, [actor.actorId]);
        const wh = (await memberships(tx, actor, t)).find(
          (m) => m.role === "WH",
        );
        if (!wh) deny();
        const [valid] = await tx.$queryRaw<
          unknown[]
        >`SELECT l.id FROM stock_location l JOIN access_assignment a ON a.tenant_id=l.tenant_id AND a.resource_id=l.warehouse_id AND a.kind='warehouse' AND a.role='WH' AND a.active AND a.membership_id=${wh.id}::uuid WHERE l.tenant_id=${t}::uuid AND l.id=${d.locationId}::uuid AND l.active AND l.kind IN ('ZONE','TEMP','QUARANTINE') FOR SHARE OF a`;
        if (!valid) deny();
        return "WH";
      },
      apply: async (tx) => {
        const id = randomUUID();
        if (d.kind === "REGISTER_ASSET") {
          await registerAsset(tx, actor.actorId, d);
          return {
            factId: d.assetId,
            result: transfersReceipt.parse({
              id: d.assetId,
              version: 1,
              quantity: "1",
              outcome: d.kind,
            }),
          };
        }
        if (d.fulfillment) await validateOrderLine(tx, d, d.fulfillment);
        const additional = d.additionalAssets ?? [];
        if (
          additional.length &&
          (!d.assetId ||
            !d.inventoryNumber ||
            !d.kit ||
            d.expectedVersion !== 0 ||
            d.quantity !== String(1 + additional.length))
        )
          invalid();
        const items = [
          d,
          ...additional.map((asset) => ({
            ...d,
            ...asset,
            assetId: randomUUID(),
          })),
        ];
        const doc = inventoryDocument.parse({
          tenantId: t,
          commandKey: d.commandKey,
          sourceId: id,
          reference: d.document,
          effectiveAt: new Date().toISOString(),
          lines: items.map((item) => ({
            lineId: randomUUID(),
            kind: "RECEIPT",
            materialId: d.materialId,
            unitId: d.unitId,
            assetId: item.assetId,
            quantity: additional.length ? "1" : d.quantity,
            from: null,
            to: d.locationId,
            fromVersion: 0,
            toVersion: d.expectedVersion,
            reason: d.reason,
          })),
        });
        const fact = (await recordInventory(tx, actor, doc, correlationId))
          .result.lines[0]?.factId;
        if (!fact) invalid();
        // One supplier document anchors every line. A conflicting number rolls back the entire receipt.
        for (const item of items) await registerAsset(tx, actor.actorId, item);
        if (
          !(await tx.$executeRaw`INSERT INTO supply_external(tenant_id,id,supplier,document,reason,fact_id) VALUES(${t}::uuid,${id}::uuid,${d.supplier},${d.document},${d.reason},${fact}::uuid) ON CONFLICT DO NOTHING`)
        )
          conflict();
        if (d.fulfillment)
          await tx.$executeRaw`INSERT INTO replenishment_receipt(tenant_id,external_id,revision_id,material_id)
          VALUES(${t}::uuid,${id}::uuid,${d.fulfillment.revisionId}::uuid,${d.materialId}::uuid)`;
        return {
          factId: id,
          result: transfersReceipt.parse({
            id,
            version: 1,
            quantity: d.quantity,
            outcome: d.kind,
          }),
        };
      },
    });
  }
  if (d.kind === "DISPATCH") {
    const res = await dispatchReserved(db, actor, d, correlationId);
    return transfersReceipt.parse({
      id: res.id,
      version: res.version,
      quantity: res.quantity,
      outcome: d.kind,
    });
  }
  const t = d.tenantId,
    actorId = actor.actorId,
    role =
      d.kind === "LOSS"
        ? "DIR"
        : d.kind === "CLOSE" || d.kind === "REORDER"
          ? "ENG"
          : "BRG";
  return executeCommand(db, {
    tenantId: t,
    actorId,
    scopeId: d.dispatchId,
    commandKey: d.commandKey,
    operation: "transfer." + d.kind,
    correlationId,
    payload: d,
    parseResult: (v) => transfersReceipt.parse(v),
    authorize: async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${t}::uuid::text,67812))`;
      await lockActors(tx, [actorId]);
      const member = (await memberships(tx, actor, t)).find(
        (m) => m.role === role,
      );
      if (!member) deny();
      const [row] = await tx.$queryRaw<
        { sender: string; leader: string }[]
      >`SELECT s.sender_id AS sender,u.user_id AS leader ${source} JOIN iam_membership u ON u.tenant_id=b.tenant_id AND u.id=b.leader_id WHERE s.tenant_id=${t}::uuid AND s.id=${d.dispatchId}::uuid AND ${scope(role, member.id)}`;
      if (
        !row ||
        (role !== "ENG" && row.sender === actorId) ||
        (role === "DIR" && row.leader === actorId)
      )
        deny();
      return role;
    },
    apply: async (tx) => {
      const [s] = await tx.$queryRaw<
        (Basis & {
          version: number;
          materialId: string;
          unitId: string;
          assetId: string | null;
          from: string;
          pending: string;
          over: boolean;
          destination: boolean;
        })[]
      >`SELECT s.version,s.material_id AS "materialId",s.unit_id AS "unitId",s.asset_id AS "assetId",s.transit_id AS "from",u.symbol,u.scale,m.tracking_mode AS "trackingMode",trim_scale(s.lost-s.decided)::text AS pending,
${"quantity" in d ? d.quantity : "0"}::numeric>s.remaining AS over,
EXISTS(SELECT 1 FROM stock_location x WHERE x.tenant_id=r.tenant_id AND x.id=${"locationId" in d ? d.locationId : null}::uuid AND x.active AND
((${d.kind}='GOOD' AND x.kind='BRIGADE' AND x.project_id=r.project_id AND x.brigade_id=b.id AND x.holder_id=b.leader_id)
OR (${d.kind}='DAMAGED' AND x.kind='QUARANTINE' AND x.warehouse_id=r.warehouse_id))) AS destination
${source} JOIN catalog_material m ON m.tenant_id=s.tenant_id AND m.id=s.material_id JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id WHERE s.tenant_id=${t}::uuid AND s.id=${d.dispatchId}::uuid FOR UPDATE OF m`;
      if (!s) deny();
      checkVersion(s.version, d.expectedVersion);
      const quantity = "quantity" in d ? d.quantity : s.pending;
      if (!validQuantity(quantity, s) || !/[1-9]/.test(quantity)) invalid();
      const id = randomUUID(),
        version = s.version + 1;
      const outcome =
        s.over && (d.kind === "GOOD" || d.kind === "DAMAGED")
          ? "EXCESS"
          : d.kind;
      if (s.over && outcome !== "EXCESS") invalid();
      if (d.kind === "LOSS") {
        const [proof] = await tx.$queryRaw<
          unknown[]
        >`SELECT id FROM supply_delivery WHERE tenant_id=${t}::uuid AND dispatch_id=${d.dispatchId}::uuid AND id=${d.refusalId}::uuid AND kind='REFUSE' AND actor_id<>${actorId}::uuid AND quantity>=${quantity}::numeric AND NOT EXISTS(SELECT 1 FROM supply_delivery e WHERE e.tenant_id=${t}::uuid AND e.refusal_id=${d.refusalId}::uuid)`;
        if (!proof) deny();
      }
      let fact: string | null = null;
      if (outcome === "GOOD" || outcome === "DAMAGED" || outcome === "LOSS") {
        const to = "locationId" in d ? d.locationId : null;
        if (to && !s.destination) invalid();
        const balances = await tx.$queryRaw<
          { location: string; version: number }[]
        >`SELECT location_id AS location,version FROM inventory_balance WHERE tenant_id=${t}::uuid AND material_id=${s.materialId}::uuid AND asset_id IS NOT DISTINCT FROM ${s.assetId}::uuid AND location_id IN (${s.from}::uuid,${to}::uuid)`;
        const doc = inventoryDocument.parse({
          tenantId: t,
          commandKey: d.commandKey,
          sourceId: id,
          reference: d.document,
          effectiveAt: new Date().toISOString(),
          lines: [
            {
              lineId: randomUUID(),
              kind: to ? "MOVE" : "DISPOSAL",
              materialId: s.materialId,
              unitId: s.unitId,
              assetId: s.assetId,
              quantity,
              from: s.from,
              to,
              fromVersion:
                balances.find((b) => b.location === s.from)?.version ?? 0,
              toVersion: balances.find((b) => b.location === to)?.version ?? 0,
              ...("reason" in d ? { reason: d.reason } : {}),
            },
          ],
        });
        fact =
          (
            await recordInventory(
              tx,
              actor,
              doc,
              correlationId,
              outcome === "LOSS" ? "CASE" : "NORMAL",
            )
          ).result.lines[0]?.factId ?? null;
        if (!fact) invalid();
      }
      const inserted =
        await tx.$executeRaw`INSERT INTO supply_delivery(tenant_id,id,dispatch_id,version,kind,quantity,actor_id,document,reason,fact_id,refusal_id)
VALUES(${t}::uuid,${id}::uuid,${d.dispatchId}::uuid,${version}::int,${outcome},${quantity}::numeric,${actorId}::uuid,${d.document},${"reason" in d ? d.reason : null},${fact}::uuid,${d.kind === "LOSS" ? d.refusalId : null}::uuid) ON CONFLICT DO NOTHING`;
      if (!inserted) conflict();
      return {
        factId: id,
        result: transfersReceipt.parse({ id, version, quantity, outcome }),
      };
    },
  });
}
