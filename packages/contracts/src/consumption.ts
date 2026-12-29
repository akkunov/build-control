import { z } from "zod";
const id = z.uuid(),
  quantity = z
    .string()
    .max(128)
    .regex(/^(0|[1-9]\d*)(\.\d+)?$/)
    .regex(/[1-9]/),
  reason = z.string().trim().min(1).max(500);
export const consumptionLine = z.strictObject({
  locationId: id,
  materialId: id,
  sourceId: id.nullable(),
  quantity,
  reason: reason.nullable(),
  confirmed: z.literal(true),
});
const key = {
  commandKey: id,
  reportId: id,
  expectedVersion: z.int().positive(),
};
export const consumptionReview = z.discriminatedUnion("kind", [
  z.strictObject({ ...key, kind: z.literal("VERIFY"), quantity }),
  z.strictObject({
    ...key,
    kind: z.literal("PRESENT"),
    quantity,
    reason,
    confirmed: z.literal(true),
  }),
  z.strictObject({ ...key, kind: z.enum(["CLARIFY", "RESOLVE"]), reason }),
]);
export const consumptionCommand = z.strictObject({
  tenantId: id,
  items: z.array(consumptionReview).min(1),
});
export const consumptionResult = z.strictObject({
  id,
  version: z.int().positive(),
  posted: z.string(),
  remaining: z.string(),
  excess: z.string(),
});
export const consumptionReceipt = z.strictObject({
  results: z.array(
    z.discriminatedUnion("ok", [
      z.strictObject({
        ok: z.literal(true),
        reportId: id,
        result: consumptionResult,
      }),
      z.strictObject({ ok: z.literal(false), reportId: id, code: z.string() }),
    ]),
  ),
});
export const consumptionQuery = z.strictObject({
  viewRole: z.enum(["DIR", "ENG", "BRG"]).optional(),
  tenantId: id,
  assignmentId: id.optional(),
});
export const consumptionPage = z.strictObject({
  reports: z.array(
    z.strictObject({
      id,
      submissionId: id,
      assignmentId: id,
      material: z.string(),
      unit: z.string(),
      work: z.string(),
      quantity,
      version: z.int().positive(),
      posted: z.string(),
      remaining: z.string(),
      released: z.string(),
      allowance: z.string().nullable(),
      excess: z.string(),
      reason: reason.nullable(),
      note: reason.nullable(),
      repeat: z.boolean(),
      disputed: z.boolean(),
      resolved: z.boolean(),
      clarification: z.boolean(),
    }),
  ),
});
