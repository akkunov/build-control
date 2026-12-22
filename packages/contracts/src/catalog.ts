import { z } from "zod";
const tenantId = z.uuid();
const key = { tenantId, commandKey: z.uuid() };
const change = { ...key, id: z.uuid(), expectedVersion: z.int().positive() };
const description = {
  name: z.string().trim().min(1).max(160),
  categoryId: z.uuid(),
};
const basis = {
  unitId: z.uuid(),
  usageType: z.enum(["CONSUMABLE", "RETURNABLE"]),
  trackingMode: z.enum(["QUANTITY", "INDIVIDUAL"]),
};
export const catalogCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...key,
    kind: z.literal("CATEGORY"),
    name: z.string().trim().min(1).max(100),
  }),
  z.strictObject({
    ...key,
    kind: z.literal("UNIT"),
    symbol: z.string().trim().min(1).max(32),
    scale: z.int().min(0).max(16383),
  }),
  z.strictObject({
    ...key,
    kind: z.literal("CREATE"),
    ...description,
    ...basis,
  }),
  z.strictObject({ ...change, kind: z.literal("EDIT"), ...description }),
  z.strictObject({
    ...change,
    kind: z.literal("SET_ACTIVE"),
    active: z.boolean(),
  }),
]);
export const catalogQuery = z.strictObject({
  tenantId,
  after: z.uuid().optional(),
});
export const catalogReceipt = z.strictObject({
  id: z.uuid(),
  version: z.int().positive(),
});
export const catalogPage = z.strictObject({
  categories: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
  units: z.array(
    z.strictObject({
      id: z.uuid(),
      symbol: z.string(),
      scale: z.int().nonnegative(),
    }),
  ),
  materials: z.array(
    catalogReceipt.extend({ ...description, ...basis, active: z.boolean() }),
  ),
  next: z.uuid().nullable(),
});
