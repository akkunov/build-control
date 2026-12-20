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
