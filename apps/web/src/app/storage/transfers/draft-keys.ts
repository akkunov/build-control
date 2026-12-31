import type { Line, Supply } from "../supply/use-supply";
import type { Operation } from "./model";
export function dispatchKey(
  d: Supply,
  line: Line,
  hold: Line["holds"][number],
) {
  return [d.draftKey, "DISPATCH", line.id, line.version, hold.holdId].join(":");
}
export function movementKey(
  d: Supply,
  op: Extract<Operation, { move: unknown }>,
) {
  return [
    d.draftKey,
    op.kind,
    op.move.id,
    op.move.version,
    ...(op.move.direction === "RETURN" && op.move.number
      ? [op.move.checks.length]
      : []),
  ].join(":");
}
export function equipmentKey(d: Supply, op: Operation) {
  if (d.role !== "WH") return;
  if (op.kind === "REQUEST_RETURN")
    return [d.draftKey, op.kind, op.loan.id, op.loan.version].join(":");
  if ("tool" in op)
    return [
      d.draftKey,
      op.kind,
      op.tool.assetId,
      op.tool.locationId,
      op.tool.technicalVersion,
      op.tool.version,
    ].join(":");
}
