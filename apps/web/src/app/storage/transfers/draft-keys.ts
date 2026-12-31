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
  return [d.draftKey, op.kind, op.move.id, op.move.version].join(":");
}
