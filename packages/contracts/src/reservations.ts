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
