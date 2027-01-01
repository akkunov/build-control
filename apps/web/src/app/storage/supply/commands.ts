import { maxReceiptAssets } from "@build-control/contracts/access";
import { access } from "../../login/auth-request";
import type { Supply, Line, Order, Shipment } from "./use-supply";
export type Operation =
  | {
      kind: "EXTERNAL";
      material?: string;
      receipt?: { warehouse: string; location: string; fulfillment: string };
    }
  | { kind: "SUBMIT" }
  | {
      kind: "ACCEPT";
      move: NonNullable<Supply["shipping"]>["movements"][number];
    }
  | { kind: "RESERVE"; line: Line }
  | { kind: "RELEASE" | "DISPATCH"; line: Line; hold: Line["holds"][number] }
  | { kind: "CHECK" | "RETURN" | "REJECT" | "CONFIRM" | "CANCEL"; order: Order }
  | { kind: "GOOD" | "DAMAGED" | "REFUSE"; shipment: Shipment };
export type Fields = Record<string, string>;
export function orderChoices(d: Supply, v: Fields) {
  const place = d.stock?.locations.find(
    (a) => a.active && a.id === v.location && ["ZONE", "TEMP"].includes(a.type),
  );
  return (d.shipping?.fulfillments ?? []).filter(
    (r) =>
      r.materialId === v.material &&
      r.warehouseId === (v.location ? place?.warehouseId : v.warehouse),
  );
}
export function selectedOrder(d: Supply, v: Fields) {
  return orderChoices(d, v).find(
    (r) => r.revisionId + "/" + r.version === v.fulfillment,
  );
}
export function receiptAssets(v: Fields) {
  const size = Number(v.instances);
  return Array.from(
    {
      length:
        Number.isInteger(size) && size > 1 && size <= maxReceiptAssets
          ? size
          : 1,
    },
    (_, i) => {
      const suffix = i ? String(i + 1) : "";
      return {
        inventoryNumber: v["inventory" + suffix] ?? "",
        kit: v["kit" + suffix] ?? "",
      };
    },
  );
}
export const choiceKey = (r: { assignmentId: string; needId: string }) =>
  r.assignmentId + "/" + r.needId;
export function options(d: Supply) {
  return (d.orders?.choices ?? []).filter(
    (x) => x.warehouses.length && (d.view !== "tools" || x.returnable),
  );
}
export function eligible(d: Supply, op: Operation) {
  return (d.stock?.locations ?? []).filter(
    (x) =>
      x.active &&
      (op.kind === "EXTERNAL"
        ? ["ZONE", "TEMP", "QUARANTINE"].includes(x.type)
        : "line" in op &&
          x.warehouseId === op.line.warehouseId &&
          (op.kind === "DISPATCH"
            ? x.type === "TRANSIT"
            : ["ZONE", "TEMP"].includes(x.type) &&
              d.stock?.balances.some(
                (b) =>
                  b.locationId === x.id &&
                  b.materialId === op.line.materialId &&
                  /[1-9]/.test(b.available),
              ))),
  );
}
export function sendCommand(
  d: Supply,
  op: Operation,
  v: Fields,
  key: string,
  asset: string,
  signal: AbortSignal,
) {
  const q = (v.quantity ?? "").trim().replace(",", "."),
    reason = v.reason?.trim() ?? "",
    document = v.document?.trim() ?? "",
    locationId = v.location ?? "",
    base = { tenantId: d.tenantId, commandKey: key };
  switch (op.kind) {
    case "ACCEPT":
      return access.writeTransfers(
        {
          ...base,
          kind: op.kind,
          moveId: op.move.id,
          expectedVersion: op.move.version,
          quantity: q,
          reason,
          document,
          confirmed: true,
        },
        signal,
      );
    case "SUBMIT": {
      const x = options(d).find((x) => choiceKey(x) === v.need);
      if (!x || !x.warehouses.some((w) => w.id === v.warehouse)) throw Error();
      return access.writeRequests(
        {
          ...base,
          kind: "SUBMIT",
          projectId: x.projectId,
          assignmentId: x.assignmentId,
          recipientId: x.recipientId,
          warehouseId: v.warehouse ?? "",
          due: v.due ?? "",
          priority: v.priority ?? "",
          reason,
          lines: [{ needId: x.needId, unitId: x.unitId, quantity: q }],
        },
        signal,
      );
    }
    case "EXTERNAL": {
      const order = selectedOrder(d, v);
      if (v.fulfillment && !order) throw Error();
      const m = d.stock?.catalog?.find((x) => x.id === v.material && x.active);
      if (!m) throw Error();
      const items = receiptAssets(v);
      const balance = d.stock?.balances.find(
        (x) => x.locationId === locationId && x.materialId === m.id,
      );
      return access.writeTransfers(
        {
          ...base,
          kind: "EXTERNAL",
          ...(order
            ? {
                fulfillment: {
                  revisionId: order.revisionId,
                  version: order.version,
                },
              }
            : {}),
          locationId,
          materialId: m.id,
          unitId: m.unitId,
          expectedVersion: m.individual ? 0 : (balance?.stockVersion ?? 0),
          quantity: m.individual ? String(items.length) : q,
          document,
          reason,
          supplier: v.supplier ?? "",
          confirmed: true,
          ...(m.individual
            ? {
                assetId: asset,
                ...(items.length > 1
                  ? { additionalAssets: items.slice(1) }
                  : {}),
                inventoryNumber: v.inventory ?? "",
                kit: v.kit ?? "",
              }
            : { assetId: null }),
        },
        signal,
      );
    }
    case "RESERVE":
      return access.writeReservations(
        {
          ...base,
          kind: "RESERVE",
          lineId: op.line.id,
          expectedVersion: op.line.version,
          locationId,
          assetId: op.line.individual ? (v.asset ?? null) : null,
          quantity: q,
          expiresAt: new Date(v.expires + ":00.000+06:00").toISOString(),
        },
        signal,
      );
    case "RELEASE":
      return access.writeReservations(
        {
          ...base,
          kind: "RELEASE",
          lineId: op.line.id,
          expectedVersion: op.line.version,
          quantity: q,
          holdId: op.hold.holdId,
          reason,
        },
        signal,
      );
    case "DISPATCH":
      return access.writeTransfers(
        {
          ...base,
          kind: "DISPATCH",
          lineId: op.line.id,
          expectedVersion: op.line.version,
          holdId: op.hold.holdId,
          transitId: locationId,
          quantity: q,
          carrier: v.carrier?.trim() || null,
          document,
          confirmed: true,
          ...(op.line.returnable ? { returnDue: v.returnDue ?? "" } : {}),
        },
        signal,
      );
    case "GOOD":
    case "DAMAGED":
    case "REFUSE": {
      const event = {
        ...base,
        dispatchId: op.shipment.id,
        document,
        expectedVersion: op.shipment.version,
        quantity: q,
      };
      if (op.kind === "REFUSE")
        return access.writeTransfers(
          { ...event, kind: op.kind, reason },
          signal,
        );
      if (op.kind === "DAMAGED")
        return access.writeTransfers(
          { ...event, kind: op.kind, locationId, reason },
          signal,
        );
      return access.writeTransfers(
        { ...event, kind: op.kind, locationId },
        signal,
      );
    }
    default:
      return access.writeRequests(
        {
          ...base,
          kind: op.kind,
          id: op.order.id,
          expectedVersion: op.order.version,
          reason,
        },
        signal,
      );
  }
}
