import { z } from "zod";
const id = z.uuid(),
  revision = z.int().positive(),
  level = z.enum(["BASE", "PROJECT", "LINE"]);
const decimal = z
  .string()
  .max(128)
  .regex(/^(0|[1-9]\d*)(\.\d+)?$/);
export const normsQuery = z.strictObject({ tenantId: id, materialId: id });
const key = {
  ...normsQuery.shape,
  commandKey: id,
  projectId: id,
  lineId: id,
  planRevision: revision,
};
export const normsCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...key,
    kind: z.literal("APPROVE"),
    level,
    expectedVersion: z.int().nonnegative(),
    rate: decimal.regex(/[1-9]/),
    reserve: decimal,
    includesLoss: z.boolean(),
  }),
  z.strictObject({ ...key, kind: z.literal("CALCULATE"), normId: id }),
  z.strictObject({
    ...key,
    kind: z.literal("MANUAL"),
    quantity: decimal.regex(/[1-9]/),
    reason: z.string().trim().min(1).max(500),
  }),
]);
export const normsReceipt = z.strictObject({ id, version: revision });
export const normsPage = z.strictObject({
  lines: z.array(
    z.strictObject({
      projectId: id,
      lineId: id,
      workId: id,
      workUnit: z.string(),
      estimate: z.string().nullable(),
      label: z.string(),
      volume: z.string(),
      planRevision: revision,
      normId: id.nullable(),
    }),
  ),
  revisions: z.array(
    z.strictObject({
      id,
      level,
      workId: id,
      projectId: id.nullable(),
      lineId: id.nullable(),
      revision,
      date: z.string(),
      rate: z.string(),
      reserve: z.string(),
      includesLoss: z.boolean(),
      label: z.string(),
    }),
  ),
  history: z.array(
    z.strictObject({
      id,
      projectId: id,
      lineId: id,
      planRevision: revision,
      volume: z.string(),
      label: z.string(),
      normId: id.nullable(),
      quantity: z.string(),
      reason: z.string().nullable(),
    }),
  ),
});
