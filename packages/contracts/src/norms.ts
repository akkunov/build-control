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
    verified: z.literal(true),
    basis: z.string().trim().min(1).max(500),
    materialVersion: revision,
    workVersion: revision,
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
    materialVersion: revision.optional(),
    workVersion: revision.optional(),
    quantity: decimal.regex(/[1-9]/),
    reason: z.string().trim().min(1).max(500),
  }),
]);
export const normsReceipt = z.strictObject({ id, version: revision });
export const normsPage = z.strictObject({
  materialVersion: revision,
  lines: z.array(
    z.strictObject({
      projectId: id,
      lineId: id,
      workId: id,
      workUnit: z.string(),
      workVersion: revision,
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
      basis: z.string().nullable(),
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

const planScope = { tenantId: id, projectId: id, lineId: id.optional() };
export const planNeedsQuery = z.strictObject({
  ...planScope,
  search: z.string().trim().max(120).optional(),
  offset: z.int().min(0).max(1_000_000).optional(),
});
const snapshot = z.string().regex(/^[a-f0-9]{64}$/);
export const savePlanNeeds = z.strictObject({
  ...planScope,
  commandKey: id,
  snapshot,
});
export const planNeedsReceipt = z.strictObject({
  id,
  version: revision,
  saved: revision,
});
const material = {
  materialId: id,
  name: z.string(),
  nameKy: z.string().nullable(),
  code: z.string().nullable(),
  symbol: z.string(),
  materialVersion: revision,
};
const check = z.strictObject({
  rate: decimal.nullable(),
  rule: z.enum([
    "DRAWING",
    "SHEET",
    "MASONRY",
    "AREA",
    "LENGTH",
    "VOLUME",
    "PIECE",
    "ROTBAND",
    "BETOKONTAKT",
    "PASTA",
  ]),
});
const approved = z.strictObject({
  id,
  level,
  revision,
  rate: decimal,
  reserve: decimal,
  includesLoss: z.boolean(),
  basis: z.string().nullable(),
});
const draftVersion = z.int().nonnegative();
export const replenishmentCommand = z.strictObject({
  tenantId: id,
  projectId: id,
  commandKey: id,
  version: draftVersion,
  snapshot,
  kind: z.enum(["DRAFT", "DISCARD"]),
  materialIds: z.array(id),
});
export const replenishmentReceipt = z.strictObject({
  id,
  version: revision,
  saved: z.int().nonnegative(),
});
const stock = z.strictObject({
  materialId: id,
  physical: decimal,
  held: decimal,
  free: decimal,
  atCrews: decimal,
  reserved: decimal,
  unreserved: decimal,
  transit: decimal,
  allocated: decimal,
  reviewing: decimal,
  consumed: decimal,
  closed: decimal,
  pendingLoss: decimal,
  remaining: decimal,
  shortage: decimal,
  needsPrecisionReview: z.boolean(),
});
export const replenishmentPage = z.strictObject({
  snapshot,
  version: draftVersion,
  rows: z.array(stock),
  draft: z
    .strictObject({
      current: z.boolean(),
      createdAt: z.string(),
      items: z.array(z.strictObject({ ...material, quantity: decimal })),
    })
    .nullable(),
});
export const consolidatedQuery = z.strictObject({ tenantId: id });
export const fulfillmentQuery = z.strictObject({
  tenantId: id,
  filter: z.enum(["ALL", "PENDING", "CLOSED", "DRAFT"]),
  page: z.int().min(0).max(1000000),
});
export const trackingCommand = z.strictObject({
  tenantId: id,
  commandKey: id,
  revisionId: id,
  warehouseId: id,
  version: revision,
});
export const trackingReceipt = z.strictObject({ id, version: revision });
export const fulfillmentPage = z.strictObject({
  warehouses: z.array(
    z.strictObject({ id, name: z.string(), projectId: id.nullable() }),
  ),
  more: z.boolean(),
  orders: z.array(
    z.strictObject({
      id,
      projectId: id.nullable(),
      project: z.string().nullable(),
      version: revision,
      state: z.enum(["DRAFT", "ARCHIVED", "OPEN", "PARTIAL", "CLOSED"]),
      warehouse: z.string().nullable(),
      savedAt: z.string(),
      startedAt: z.string().nullable(),
      items: z.array(
        z.strictObject({
          materialId: id,
          name: z.string(),
          nameKy: z.string().nullable(),
          symbol: z.string(),
          ordered: decimal,
          delivered: decimal,
          remaining: decimal,
          precise: z.boolean(),
          receipts: z.array(
            z.strictObject({
              id,
              supplier: z.string(),
              document: z.string(),
              postedAt: z.string(),
              received: decimal,
              corrected: decimal,
            }),
          ),
        }),
      ),
    }),
  ),
});
export const consolidatedCommand = replenishmentCommand.omit({
  projectId: true,
});
export const consolidatedPage = replenishmentPage.extend({
  projects: z.array(
    z.strictObject({
      projectId: id,
      name: z.string(),
      address: z.string().nullable(),
      lines: z.int().nonnegative(),
      calculated: z.int().nonnegative(),
      pending: z.int().nonnegative(),
    }),
  ),
  rows: z.array(
    stock.extend({
      ...material,
      quantity: decimal,
      sites: z.array(
        z.strictObject({
          projectId: id,
          quantity: decimal,
          reserved: decimal,
          remaining: decimal,
          localFree: decimal,
          required: decimal,
        }),
      ),
    }),
  ),
});
export const planNeedsPage = z.strictObject({
  project: z.string(),
  replenishment: replenishmentPage.nullable(),
  snapshot,
  pending: z.int().nonnegative(),
  lines: z.array(
    z.strictObject({
      lineId: id,
      workId: id,
      workVersion: revision,
      work: z.string(),
      workKy: z.string().nullable(),
      workUnit: z.string(),
      location: z.string(),
      volume: decimal,
      planRevision: revision,
      selection: z.enum(["MATERIALS", "NO_CONSUMABLES", "UNLISTED"]),
      entries: z.array(
        z.strictObject({
          ...material,
          norm: approved.nullable(),
          quantity: decimal,
          reason: z.string().nullable(),
          saved: z.boolean(),
        }),
      ),
    }),
  ),
  totals: z.array(z.strictObject({ ...material, quantity: decimal })),
  candidates: z.array(
    z.strictObject({ ...material, suggestion: check.nullable() }),
  ),
  matches: z.int().nonnegative(),
  suggested: z.int().nonnegative(),
  suggestedSections: z.array(
    z.strictObject({ code: z.string(), ru: z.string(), ky: z.string() }),
  ),
});
