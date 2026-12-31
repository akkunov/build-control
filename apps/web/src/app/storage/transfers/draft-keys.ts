import type { Line, Supply } from "../supply/use-supply";
import type { Operation } from "./model";

// Only recognize the local form keys written by this role and workspace.
// A matching key is not permission to resume. The desk rechecks current actions.
const id = "[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}";
const move = new RegExp(
  `^(?:SHIP|ACCEPT|ISOLATE|REPORT_MISMATCH):${id}:\\d+(?::\\d+)?$`,
);
const tool = new RegExp(
  `^(?:REGISTER_ASSET|REPORT_FAULT|INSPECT_ASSET|SEND_SERVICE|RETURN_SERVICE|RESTORE_ASSET|QUARANTINE_ASSET):${id}:${id}:\\d+:\\d+$`,
);
const early = new RegExp(`^REQUEST_RETURN:${id}:\\d+$`);
const extension = new RegExp(`^REQUEST_EXTENSION:${id}:\\d+$`);
const isolation = new RegExp(`^REPORT_CASE:${id}/${id}/(?:${id})?$`);
const dispatch = new RegExp(`^DISPATCH:${id}:\\d+:${id}$`);

export function matchesDraft(view: Supply["view"], suffix: string) {
  if (view === "issue") return dispatch.test(suffix) || move.test(suffix);
  if (/^(PREPARE|REPORT_CASE|MISSING)$/.test(suffix)) return true;
  if (view === "tools") return extension.test(suffix);
  if (view === "quarantine") return isolation.test(suffix);
  if (view === "transfers") return move.test(suffix);
  return (
    view === "equipment" &&
    (move.test(suffix) || tool.test(suffix) || early.test(suffix))
  );
}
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
