import { holdDetail } from "@build-control/contracts/reservations";
import { z } from "zod";
const id = z.uuid(),
  text = z.string().trim().min(1).max(500),
  quantity = z
    .string()
    .max(128)
    .regex(/^(0|[1-9]\d*)(\.\d+)?$/)
    .regex(/[1-9]/);
const line = z.strictObject({ needId: id, quantity, unitId: id });
const key = { tenantId: id, commandKey: id, reason: text };
const state = z.enum([
  "SUBMITTED",
  "REVIEW",
  "APPROVED",
  "REJECTED",
  "NEEDS_REVISION",
  "CANCELED_REMAINDER",
]);
export const requestsCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...key,
    kind: z.literal("SUBMIT"),
    projectId: id,
    assignmentId: id.nullable(),
    recipientId: id,
    warehouseId: id,
    due: z.iso.date(),
    priority: text,
    lines: z.array(line).min(1),
  }),
  z.strictObject({
    ...key,
    kind: z.literal("ASK"),
    id,
    expectedVersion: z.int().positive(),
    replyBy: z.iso.date(),
  }),
  z.strictObject({
    ...key,
    kind: z.enum(["ANSWER", "CHECK", "CONFIRM", "REJECT", "RETURN", "CANCEL"]),
    id,
    expectedVersion: z.int().positive(),
  }),
]);
export const requestsReceipt = z.strictObject({
  id,
  version: z.int().positive(),
  state,
});
export const requestsQuery = z.strictObject({
  viewRole: z.enum(["DIR", "ENG", "BRG"]).optional(),
  tenantId: id,
});
export const requestsPage = z.strictObject({
  choices: z
    .array(
      z.strictObject({
        projectId: id,
        project: z.string(),
        recipientId: id,
        crew: z.string(),
        assignmentId: id,
        work: z.string(),
        needId: id,
        returnable: z.boolean(),
        material: z.string(),
        unitId: id,
        unit: z.string(),
        warehouses: z.array(z.strictObject({ id, name: z.string() })),
      }),
    )
    .optional(),
  requests: z.array(
    requestsReceipt.extend({
      project: z.string(),
      recipient: z.string(),
      warehouse: z.string(),
      author: z.string(),
      reason: z.string(),
      decision: z.string(),
      due: z.string(),
      priority: z.string(),
      canDecide: z.boolean(),
      replyBy: z.iso.date().nullable().optional(),
      decidedOn: z.iso.date().nullable().optional(),
      dialogue: z
        .array(
          z.strictObject({
            version: z.int().positive(),
            author: z.string(),
            day: z.iso.date(),
            text: z.string(),
            replyBy: z.iso.date().nullable(),
          }),
        )
        .optional(),
      lines: z.array(
        z.strictObject({
          name: z.string(),
          unit: z.string(),
          quantity: z.string(),
          planned: z.string(),
          covered: z.string(),
          remaining: z.string(),
          extra: z.string(),
          outstanding: z.string(),
          reserved: z.string(),
          shortage: z.string(),
          damaged: z.string(),
          lost: z.string(),
          pendingLoss: z.string(),
          disputes: z.int().nonnegative(),
          deliveries: z.array(
            z.strictObject({
              id,
              document: z.string(),
              sender: z.string(),
              carrier: z.string().nullable(),
              remaining: z.string(),
              shipped: z.string(),
              received: z.string(),
            }),
          ),
          holds: z.array(holdDetail),
          transit: z.string(),
          received: z.string(),
        }),
      ),
    }),
  ),
});
