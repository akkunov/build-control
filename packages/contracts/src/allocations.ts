import { z } from "zod";
const id = z.uuid(),
  qty = z
    .string()
    .max(128)
    .regex(/^(0|[1-9]\d*)(\.\d+)?$/)
    .regex(/[1-9]/);
const position = {
  tenantId: id,
  projectId: id,
  locationId: id,
  materialId: id,
  assetId: id.nullable(),
};
const key = {
  ...position,
  commandKey: id,
  expectedVersion: z.int().positive(),
};
export const allocationsCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...key,
    kind: z.literal("ALLOCATE"),
    assignmentId: id,
    quantity: qty,
  }),
  z.strictObject({
    ...key,
    kind: z.literal("REASSIGN"),
    assignmentId: id,
    sourceId: id,
    quantity: qty,
  }),
  z.strictObject({
    ...key,
    kind: z.literal("RELEASE"),
    sourceId: id,
    quantity: qty,
  }),
  z.strictObject({
    ...key,
    kind: z.enum(["APPROVE", "REJECT"]),
    requestId: id,
    reason: z.string().trim().min(1).max(500),
  }),
  z.strictObject({
    ...key,
    kind: z.literal("FINISH"),
    sourceId: id,
    quantity: qty,
    nextAssignmentId: id.nullable(),
    reason: z.string().trim().min(1).max(500),
  }),
]);
export const allocationsQuery = z.strictObject({
  viewRole: z.enum(["DIR", "ENG", "BRG"]).optional(),
  tenantId: id,
});
export const allocationSegment = z.strictObject({
  id,
  assignmentId: id,
  work: z.string(),
  quantity: qty,
  state: z.enum(["ALLOCATED", "PENDING", "EXPENSE"]),
});
export const allocationsPage = z.strictObject({
  positions: z.array(
    z.strictObject({
      ...position,
      version: z.int().positive(),
      physical: z.string(),
      available: z.string(),
      material: z.string(),
      unit: z.string(),
      segments: z.array(allocationSegment),
      consumable: z.boolean(),
      works: z.array(
        z.strictObject({ id, name: z.string(), rate: z.string().nullable() }),
      ),
    }),
  ),
});
export const allocationsReceipt = z.strictObject({
  id,
  version: z.int().positive(),
  state: z.enum(["ALLOCATED", "PENDING", "EXPENSE", "RELEASED", "REJECTED"]),
});
