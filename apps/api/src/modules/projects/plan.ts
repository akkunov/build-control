// Each snapshot belongs to one stable plan line. Resolve scope and lock the
// project before loading approved, accepted and allocated quantities.
type Basis = Readonly<{
  tenantId: string;
  projectId: string;
  lineId: string;
  zoneId: string;
  workTypeId: string;
  unitId: string;
  scale: number;
}>;
export type Volume = Basis & Readonly<{ quantity: string }>;
export type ApprovedLine = Volume & Readonly<{ revision: number }>;

function ticks(line: Basis, value: Volume): bigint {
  for (const key of [
    "tenantId",
    "projectId",
    "lineId",
    "zoneId",
    "workTypeId",
    "unitId",
    "scale",
  ] as const) {
    if (line[key] !== value[key]) throw new Error("PLAN_BASIS_MISMATCH");
  }
  const { quantity, scale } = value;
  if (typeof quantity !== "string" || !/^[0-9]+(?:\.[0-9]+)?$/.test(quantity))
    throw new Error("INVALID_QUANTITY");
  const [whole, fraction = ""] = quantity.split(".");
  // Scale is trusted unit metadata, never taken from the command payload.
  if (!Number.isSafeInteger(scale) || scale < fraction.length)
    throw new Error("INVALID_SCALE");
  return BigInt(whole + fraction.padEnd(scale, "0"));
}

export function reviseLine(
  current: ApprovedLine,
  expectedRevision: number,
  accepted: Volume,
  proposal: Volume,
): ApprovedLine {
  if (
    current.revision !== expectedRevision ||
    !Number.isSafeInteger(expectedRevision + 1)
  )
    throw new Error("VERSION_CONFLICT");
  if (ticks(current, proposal) < ticks(current, accepted))
    throw new Error("BELOW_ACCEPTED");
  return {
    ...current,
    revision: current.revision + 1,
    quantity: proposal.quantity,
  };
}

// Allocated includes completed work. Draft revisions never supply the ceiling.
export function checkAllocation(
  approved: ApprovedLine,
  allocated: Volume,
  increment: Volume,
) {
  const added = ticks(approved, increment);
  if (added === 0n) throw new Error("INVALID_QUANTITY");
  if (ticks(approved, allocated) + added > ticks(approved, approved))
    throw new Error("PLAN_EXCEEDED");
}

// Keep the exact ratio until presentation. No implicit cross-line aggregation.
export function progressRatio(approved: ApprovedLine, accepted: Volume) {
  const denominator = ticks(approved, approved);
  const numerator = ticks(approved, accepted);
  if (numerator > denominator) throw new Error("BELOW_ACCEPTED");
  return denominator === 0n ? null : { numerator, denominator };
}

// Server snapshots under the project lock. Retained quantity excludes any
// released or transferred part, but includes accepted and pending work.
export type AssignmentBalance = Readonly<{
  assignmentId: string;
  brigadeId: string;
  retained: Volume;
  accepted: Volume;
  pending: Volume;
}>;

function balance(line: ApprovedLine, assignment: AssignmentBalance) {
  const accepted = ticks(line, assignment.accepted);
  const pending = ticks(line, assignment.pending);
  const outstanding = ticks(line, assignment.retained) - accepted;
  if (outstanding < pending) throw new Error("INCONSISTENT_BALANCE");
  return { accepted, outstanding, free: outstanding - pending };
}

// acceptedTotal includes closed assignments. Only add outstanding work
// from assignments that still reserve capacity.
export function checkAssignmentCapacity(
  line: ApprovedLine,
  acceptedTotal: Volume,
  reservations: readonly AssignmentBalance[],
  increment: Volume,
) {
  const total = ticks(line, acceptedTotal);
  let accounted = 0n,
    occupied = total;
  const seen = new Set<string>();
  for (const row of reservations) {
    if (seen.has(row.assignmentId)) throw new Error("DUPLICATE_ASSIGNMENT");
    seen.add(row.assignmentId);
    const amounts = balance(line, row);
    accounted += amounts.accepted;
    occupied += amounts.outstanding;
  }
  if (accounted > total) throw new Error("INCONSISTENT_BALANCE");
  const extra = ticks(line, increment);
  if (extra === 0n) throw new Error("INVALID_QUANTITY");
  if (occupied + extra > ticks(line, line)) throw new Error("PLAN_EXCEEDED");
}

// The caller verifies the target brigade's live scope and reconciles
// materials before splitting an assignment. This function performs no I/O.
export function checkHandover(
  line: ApprovedLine,
  source: AssignmentBalance,
  targetBrigadeId: string,
  quantity: Volume,
  materials: "CLEARED" | "OPEN" | "UNKNOWN",
) {
  if (!targetBrigadeId || targetBrigadeId === source.brigadeId)
    throw new Error("INVALID_BRIGADE");
  if (materials !== "CLEARED")
    throw new Error("MATERIAL_RECONCILIATION_REQUIRED");
  const requested = ticks(line, quantity);
  if (requested === 0n) throw new Error("INVALID_QUANTITY");
  if (requested > balance(line, source).free)
    throw new Error("HANDOVER_EXCEEDED");
}
