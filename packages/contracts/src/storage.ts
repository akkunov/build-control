import { z } from "zod";
const id = z.uuid(),
  name = z.string().trim().min(1).max(160);
export const storageQuery = z.strictObject({
  viewRole: z.enum(["DIR", "BRG", "WH"]).optional(),
  countDetails: z.boolean().optional(),
  countProbe: z.strictObject({ warehouseId: id, commandKey: id }).optional(),
  tenantId: id,
});
const key = { tenantId: id, commandKey: id },
  change = { ...key, id, expectedVersion: z.int().positive() };
const type = z.enum([
  "ZONE",
  "TEMP",
  "BRIGADE",
  "TRANSIT",
  "QUARANTINE",
  "SERVICE",
]);
const action = z.enum([
  "WAREHOUSE",
  "LOCATION",
  "PROPOSE",
  "ACCEPT",
  "CANCEL",
  "CLOSE",
]);
const countKey = {
  ...key,
  warehouseId: id,
  expectedVersion: z.int().nonnegative(),
  document: name,
  reason: name,
  confirmed: z.literal(true),
};
const zoneKey = { ...countKey, locationId: id };
export const countCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...countKey,
    kind: z.literal("PLAN_COUNT"),
    firstDue: z.iso.date().refine((v) => !v.startsWith("0000")),
    intervalDays: z.int().min(1).max(36500),
  }),
  z.strictObject({
    ...countKey,
    kind: z.literal("START_COUNT"),
    mode: z.enum(["OPENING", "PERIODIC", "HANDOVER", "CLOSURE", "DISPUTE"]),
  }),
  z.strictObject({ ...zoneKey, kind: z.literal("LOCK_ZONE") }),
  z.strictObject({
    ...zoneKey,
    kind: z.literal("COUNT_ZONE"),
    lines: z.array(
      z.strictObject({
        materialId: id,
        assetId: id.nullable(),
        findingNote: z.string().trim().min(1).max(500).optional(),
        checkedNumber: name.optional(),
        foundNumber: name.optional(),
        actual: z
          .string()
          .max(128)
          .regex(/^(0|[1-9]\d*)(\.\d+)?$/),
      }),
    ),
  }),
  z.strictObject({ ...zoneKey, kind: z.literal("INTERRUPT_ZONE") }),
  z.strictObject({ ...countKey, kind: z.literal("ABORT_COUNT") }),
  z.strictObject({ ...countKey, kind: z.literal("CONFIRM_COUNT") }),
]);
export const storageCommand = z.discriminatedUnion("kind", [
  ...countCommand.options,
  z.strictObject({
    ...key,
    kind: z.literal("WAREHOUSE"),
    name,
    projectId: id.nullable(),
    holderId: id,
  }),
  z.strictObject({
    ...key,
    kind: z.literal("LOCATION"),
    warehouseId: id,
    name,
    type,
    brigadeId: id.nullable(),
    holderId: id,
  }),
  z.strictObject({
    ...change,
    kind: z.literal("PROPOSE"),
    holderId: id,
    document: name,
    reason: name,
    reconciled: z.literal(true),
  }),
  z.strictObject({ ...change, kind: z.literal("ACCEPT") }),
  z.strictObject({ ...change, kind: z.literal("CANCEL") }),
  z.strictObject({ ...change, kind: z.literal("CLOSE") }),
]);
export const storageReceipt = z.strictObject({
  id,
  version: z.int().positive(),
});
const option = z.strictObject({ id, name: z.string() });
const position = z.strictObject({
  locationId: id,
  name: z.string(),
  symbol: z.string(),
});
const countLine = z.strictObject({
  materialId: id,
  assetId: id.nullable(),
  number: z.string().nullable(),
  kit: z.string().nullable(),
  checkedNumber: z.string().nullable(),
  findingNote: z.string().nullable(),
  reserved: z.string().nullable(),
  free: z.string().nullable(),
  stockVersion: z.int().nonnegative().nullable(),
  caseDocument: z.string().nullable(),
  name: z.string(),
  unit: z.string(),
  scale: z.int().nonnegative(),
  expected: z.string().nullable(),
  actual: z.string().nullable(),
  pending: z.string().nullable(),
  difference: z.string().nullable(),
});
export const storagePage = z.strictObject({
  catalog: z
    .array(
      z.strictObject({
        id,
        name: z.string(),
        unitId: id,
        unit: z.string(),
        scale: z.int().nonnegative(),
        category: z.string(),
        individual: z.boolean(),
        returnable: z.boolean(),
        active: z.boolean(),
      }),
    )
    .optional(),
  counts: z.array(
    z.strictObject({
      warehouseId: id,
      version: z.int(),
      sessionId: id.nullable(),
      mode: z.string().nullable(),
      document: z.string().nullable(),
      due: z.string().nullable(),
      intervalDays: z.int().nullable(),
      canCount: z.boolean(),
      canConfirm: z.boolean(),
      details: z
        .strictObject({
          active: z.boolean(),
          canOpen: z.boolean(),
          places: z.int().nonnegative(),
          unresolved: z.int().nonnegative(),
          recordedVersion: z.int().positive().nullable(),
          cases: z.array(
            z.strictObject({
              document: z.string(),
              location: z.string(),
              material: z.string(),
              category: z.enum(["SHORTAGE", "SURPLUS", "DAMAGE", "DOCUMENT"]),
            }),
          ),
          changes: z.array(
            z.strictObject({
              locationId: id,
              location: z.string(),
              material: z.string(),
              unit: z.string(),
              number: z.string().nullable(),
              document: z.string(),
              at: z.string(),
              physical: z.string(),
              held: z.string(),
            }),
          ),
        })
        .optional(),
      zones: z.array(
        z.strictObject({
          locationId: id,
          name: z.string(),
          type,
          measurementId: id.nullable(),
          stage: z.string(),
          lines: z.array(countLine),
        }),
      ),
      history: z.array(
        z.strictObject({
          version: z.int().positive(),
          locationId: id.nullable(),
          sessionId: id.nullable(),
          mode: z.string().nullable(),
          lines: z.array(countLine).optional(),
          closureCurrent: z.boolean().nullable().optional(),
          kind: z.string(),
          document: z.string(),
          actor: z.string(),
          location: z.string().nullable(),
          reason: z.string(),
          at: z.string(),
        }),
      ),
    }),
  ),
  countMaterials: z.array(
    z.strictObject({
      id,
      name: z.string(),
      unit: z.string(),
      scale: z.int().nonnegative(),
      individual: z.boolean(),
    }),
  ),
  balances: z.array(
    position.extend({
      stockVersion: z.int().nonnegative(),
      materialId: id,
      totals: z.strictObject({
        received: z.string(),
        consumed: z.string(),
        returned: z.string(),
        transferred: z.string(),
      }),
      disputes: z.int().nonnegative(),
      allocation: z.strictObject({
        allocated: z.string(),
        expense: z.string(),
        works: z.array(
          z.strictObject({
            id,
            work: z.string(),
            quantity: z.string(),
            state: z.enum(["ALLOCATED", "PENDING", "EXPENSE"]),
          }),
        ),
      }),
      physical: z.string(),
      held: z.string(),
      available: z.string(),
    }),
  ),
  movements: z.array(
    position.extend({
      id,
      reference: z.string(),
      quantity: z.string(),
      at: z.string(),
      kind: z.enum([
        "OPENING",
        "RECEIPT",
        "MOVE",
        "CONSUMPTION",
        "DISPOSAL",
        "CORRECTION",
      ]),
    }),
  ),
  director: z.boolean(),
  membershipId: id,
  projects: z.array(option),
  people: z.array(option.extend({ role: z.enum(["WH", "BRG"]) })),
  crews: z.array(option.extend({ projectId: id, leaderId: id })),
  warehouses: z.array(
    option.extend({
      projectId: id.nullable(),
      projectName: z.string().nullable(),
      manager: z.string(),
    }),
  ),
  locations: z.array(
    storageReceipt.extend({
      warehouseId: id,
      name: z.string(),
      type,
      active: z.boolean(),
      holderId: id,
      holder: z.string(),
      successorId: id.nullable(),
      successor: z.string().nullable(),
      document: z.string().nullable(),
      reason: z.string().nullable(),
      blockers: z.array(z.enum(["STOCK", "HOLD", "TRANSFER", "CUSTODY"])),
      candidates: z.array(z.uuid()),
    }),
  ),
  history: z.array(
    z.strictObject({
      targetId: id,
      version: z.int(),
      kind: action,
      holder: z.string(),
      successor: z.string().nullable(),
      document: z.string().nullable(),
      reason: z.string().nullable(),
      at: z.string(),
    }),
  ),
});
