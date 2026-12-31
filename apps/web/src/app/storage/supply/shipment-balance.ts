import { subtractVolume } from "../../projects/progress.ts";
import type { Shipment } from "./use-supply";
const positive = (value: string) => /[1-9]/.test(value);

export function shipmentStatus(
  x: Pick<Shipment, "remaining" | "received" | "damaged" | "lost">,
) {
  if (positive(x.remaining)) return positive(x.received) ? "partial" : "travel";
  return positive(x.lost)
    ? "shipmentLoss"
    : positive(x.damaged)
      ? positive(subtractVolume(x.received, x.damaged) ?? "0")
        ? "partialIsolation"
        : "damaged"
      : "accepted";
}

export function shipmentFilter(
  x: Pick<Shipment, "received" | "remaining" | "lost">,
  filter: string,
) {
  if (!filter) return true;
  if (filter === "travel") return positive(x.remaining);
  return (
    filter === "accepted" &&
    !positive(x.remaining) &&
    !positive(x.lost) &&
    positive(x.received)
  );
}
