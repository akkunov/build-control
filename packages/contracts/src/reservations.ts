import { z } from "zod";
const id = z.uuid(),
  quantity = z
    .string()
    .max(128)
    .regex(/^(0|[1-9]\d*)(\.\d+)?$/)
    .regex(/[1-9]/);
const key = {
  tenantId: id,
  lineId: id,
  commandKey: id,
  expectedVersion: z.int().nonnegative(),
};
export const reservationsCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...key,
    kind: z.literal("RESERVE"),
    locationId: id,
    assetId: id.nullable(),
    quantity,
    expiresAt: z.iso.datetime({ offset: true, precision: 3 }),
  }),
  z.strictObject({
    ...key,
    kind: z.literal("RELEASE"),
    holdId: id,
    quantity,
    reason: z.string().trim().min(1).max(500),
  }),
  z.strictObject({ ...key, kind: z.literal("EXPIRE"), holdId: id }),
]);
const document = z.string().trim().min(1).max(160),
  reason = z.string().trim().min(1).max(500);
export const dispatchCommand = z.strictObject({
  ...key,
  kind: z.literal("DISPATCH"),
  holdId: id,
  transitId: id,
  quantity,
  document,
  carrier: document.nullable(),
  confirmed: z.literal(true),
});
const event = {
  tenantId: id,
  commandKey: id,
  expectedVersion: key.expectedVersion,
  dispatchId: id,
  document,
};
export const transfersCommand = z.discriminatedUnion("kind", [
  dispatchCommand,
  z.strictObject({
    kind: z.literal("EXTERNAL"),
    tenantId: id,
    commandKey: id,
    locationId: id,
    materialId: id,
    unitId: id,
    assetId: id.nullable(),
    expectedVersion: key.expectedVersion,
    document,
    supplier: document,
    reason,
    confirmed: z.literal(true),
    quantity,
  }),
  z.strictObject({
    ...event,
    kind: z.literal("GOOD"),
    quantity,
    locationId: id,
  }),
  z.strictObject({
    ...event,
    kind: z.literal("DAMAGED"),
    quantity,
    locationId: id,
    reason,
  }),
  z.strictObject({ ...event, kind: z.literal("REFUSE"), quantity, reason }),
  z.strictObject({
    ...event,
    kind: z.literal("LOSS"),
    quantity,
    reason,
    refusalId: id,
  }),
  z.strictObject({ ...event, kind: z.literal("CLOSE"), reason }),
  z.strictObject({ ...event, kind: z.literal("REORDER"), reason }),
]);
export const transfersReceipt = z.strictObject({
  id,
  version: z.int().positive(),
  outcome: z.enum([
    "DISPATCH",
    "EXTERNAL",
    "GOOD",
    "DAMAGED",
    "REFUSE",
    "EXCESS",
    "LOSS",
    "CLOSE",
    "REORDER",
  ]),
  quantity,
});
export const transfersQuery = z.strictObject({ tenantId: id });
export const transfersPage = z.strictObject({
  transfers: z.array(
    z.strictObject({
      id,
      lineId: id,
      document,
      senderId: id,
      recipientId: id,
      carrier: document.nullable(),
      transitId: id,
      version: key.expectedVersion,
      shipped: quantity,
      remaining: z.string(),
      received: z.string(),
      damaged: z.string(),
      lost: z.string(),
      pending: z.string(),
      events: z.array(
        z.strictObject({
          id,
          kind: transfersReceipt.shape.outcome,
          quantity,
          document,
          reason: reason.nullable(),
        }),
      ),
    }),
  ),
});
export const reservationsReceipt = z.strictObject({
  id,
  holdId: id,
  version: z.int().positive(),
  quantity,
  partial: z.boolean(),
});
export const reservationsQuery = z.strictObject({ tenantId: id });
export const holdDetail = z.strictObject({
  holdId: id,
  location: z.string(),
  remaining: z.string(),
  dispatched: z.string(),
  expiresAt: z.string(),
  state: z.enum([
    "ACTIVE",
    "PARTIAL_USED",
    "USED",
    "EXPIRED",
    "RELEASED",
    "DUE",
  ]),
});
export const reservationsPage = z.strictObject({
  lines: z.array(
    z.strictObject({
      id,
      requestId: id,
      warehouseId: id,
      materialId: id,
      unitId: id,
      name: z.string(),
      unit: z.string(),
      version: z.int().nonnegative(),
      quantity: z.string(),
      outstanding: z.string(),
      reserved: z.string(),
      shortage: z.string(),
      holds: z.array(holdDetail),
    }),
  ),
});
