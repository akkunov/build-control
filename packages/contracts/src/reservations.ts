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
  returnDue: z.iso.date().optional(),
  confirmed: z.literal(true),
});
const event = {
  tenantId: id,
  commandKey: id,
  expectedVersion: key.expectedVersion,
  dispatchId: id,
  document,
};
const moveKey = {
  tenantId: id,
  commandKey: id,
  expectedVersion: key.expectedVersion,
  document,
  reason,
};
const step = { ...moveKey, moveId: id, confirmed: z.literal(true) };
export const maxReceiptAssets = 50;
const invoiceQuantity = z
  .string()
  .max(128)
  .regex(/^(0|[1-9]\d*)(\.\d+)?$/);
const supplierKey = z.strictObject({ id, version: key.expectedVersion });
const details = {
  legalName: z.string().trim().min(1).max(250).nullable(),
  registration: document.nullable(),
  address: z.string().trim().min(1).max(500).nullable(),
  contact: document.nullable(),
  phone: z.string().trim().min(1).max(80).nullable(),
  email: z.email().max(254).nullable(),
};
const supplierProfile = z.strictObject(details);
export const supplierDirectoryQuery = z.strictObject({
  tenantId: id,
  viewRole: z.enum(["WH", "DIR"]),
  search: z.string().trim().max(160),
  page: z.int().min(0).max(1000000),
  partnerId: id.optional(),
  openOnly: z.boolean().optional(),
  materialIds: z.array(id).optional(),
});
const editSupplier = {
  tenantId: id,
  commandKey: id,
  expectedVersion: key.expectedVersion,
};
const followup = { ...editSupplier, externalId: id, materialId: id };
export const supplierCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...editSupplier,
    kind: z.literal("PARTNER"),
    partnerId: id.nullable(),
    name: document,
    ...details,
    materialIds: z.array(id),
  }),
  z.strictObject({
    ...followup,
    kind: z.literal("PROMISE"),
    due: z.iso.date(),
  }),
  z.strictObject({
    ...followup,
    kind: z.literal("MAKEUP"),
    deliveryId: id,
    quantity: invoiceQuantity,
  }),
]);
export const supplierReceipt = z.strictObject({
  id,
  version: z.int().positive(),
});
const n = z.int().nonnegative();
const candidate = z.strictObject({ id, document, amount: invoiceQuantity });
export const supplierPage = z.strictObject({
  more: z.boolean(),
  today: z.iso.date(),
  cards: z.array(
    supplierKey.extend({
      name: document,
      ...details,
      materials: z.array(
        z.strictObject({
          id,
          name: z.string(),
          unit: z.string(),
          active: z.boolean(),
        }),
      ),
      documents: n,
      compared: n,
      matched: n,
      open: n,
      overdue: n,
      timed: n,
      onTime: n,
    }),
  ),
  differences: z.array(
    z.strictObject({
      externalId: id,
      materialId: id,
      material: z.string(),
      unit: z.string(),
      warehouse: z.string(),
      document,
      date: z.iso.date(),
      declared: invoiceQuantity,
      received: invoiceQuantity,
      note: z.string().nullable(),
      remaining: invoiceQuantity,
      credited: invoiceQuantity,
      version: n,
      due: z.iso.date().nullable(),
      delivered: z.iso.date().nullable(),
      events: z.array(
        z.strictObject({
          due: z.iso.date().nullable(),
          document: document.nullable(),
          amount: invoiceQuantity.nullable(),
          date: z.iso.date(),
        }),
      ),
      candidates: z.array(candidate),
    }),
  ),
});
export const invoiceCommand = z.strictObject({
  partner: supplierKey.optional(),
  tenantId: id,
  commandKey: id,
  locationId: id,
  supplier: document,
  document,
  reason,
  confirmed: z.literal(true),
  revisionId: id.optional(),
  lines: z
    .array(
      z.strictObject({
        materialId: id,
        unitId: id,
        expectedVersion: key.expectedVersion,
        orderVersion: key.expectedVersion.optional(),
        declared: invoiceQuantity,
        quantity: invoiceQuantity,
        note: reason.optional(),
        assets: z
          .array(z.strictObject({ inventoryNumber: document, kit: reason }))
          .min(1)
          .max(maxReceiptAssets)
          .optional(),
      }),
    )
    .min(1),
});
export const invoiceReceipt = z.strictObject({
  id,
  version: z.literal(1),
  positions: z.int().positive(),
});
export const invoiceQuery = z.strictObject({
  partnerId: id.optional(),
  tenantId: id,
  viewRole: z.enum(["WH", "DIR"]),
  supplier: z.string().trim().max(160),
  page: z.int().min(0).max(1000000),
});
export const invoicePage = z.strictObject({
  more: z.boolean(),
  invoices: z.array(
    z.strictObject({
      id,
      supplier: document,
      profile: supplierProfile.nullable(),
      document,
      reason,
      warehouse: z.string(),
      location: z.string(),
      postedAt: z.iso.datetime(),
      canAttach: z.boolean(),
      attachments: z.array(z.strictObject({ id, mediaType: z.string() })),
      lines: z.array(
        z.strictObject({
          materialId: id,
          name: z.string(),
          symbol: z.string(),
          declared: invoiceQuantity.nullable(),
          received: invoiceQuantity,
          corrected: invoiceQuantity,
          net: invoiceQuantity,
          note: z.string().nullable(),
          project: z.string().nullable(),
          revision: z.int().nullable(),
          numbers: z.array(z.string()),
        }),
      ),
    }),
  ),
});
export function normalizeInventoryNumber(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/gu, " ").toUpperCase();
}
const checkedReturn = z.strictObject({
  observed: document,
  kitComplete: z.literal(true),
  revision: key.expectedVersion,
});
export const custodyCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...moveKey,
    kind: z.literal("PREPARE"),
    fromId: id,
    loanId: id.optional(),
    returnDue: z.iso.date().optional(),
    targetId: id,
    transitId: id,
    materialId: id,
    assetId: id.nullable(),
    quantity,
    lineId: id.nullable(),
  }),
  z.strictObject({ ...step, kind: z.literal("AUTHORIZE") }),
  z.strictObject({ ...step, kind: z.literal("VOID") }),
  z.strictObject({ ...step, kind: z.literal("SHIP") }),
  z.strictObject({
    ...step,
    kind: z.literal("ACCEPT"),
    quantity,
    check: checkedReturn.optional(),
  }),
  z.strictObject({
    ...step,
    kind: z.literal("REPORT_MISMATCH"),
    observed: document,
    revision: key.expectedVersion,
    issue: z.enum(["NUMBER", "KIT"]),
  }),
  z.strictObject({
    ...step,
    kind: z.literal("ISOLATE"),
    check: checkedReturn.optional(),
    quantity,
    quarantineId: id,
  }),
]);
const caseType = z.enum(["SHORTAGE", "SURPLUS", "DAMAGE", "DOCUMENT"]);
const resolution = z.enum([
  "FOUND",
  "RELOCATE",
  "WRITE_OFF",
  "ADJUST",
  "REVERSE",
  "QUARANTINE",
  "DISMISS",
]);
const caseStep = { ...moveKey, caseId: id, confirmed: z.literal(true) };
export const caseCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...caseStep,
    kind: z.literal("ASSIGN_REVIEWER"),
    reviewerId: id,
  }),
  z.strictObject({
    ...moveKey,
    kind: z.literal("REPORT_CASE"),
    measurementId: id.optional(),
    isolation: z
      .strictObject({ locationId: id, confirmed: z.literal(true) })
      .optional(),
    category: caseType,
    locationId: id,
    materialId: id,
    assetId: id.nullable(),
    quantity,
    evidence: reason,
  }),
  z.strictObject({
    ...caseStep,
    kind: z.literal("INVESTIGATE"),
    resolution,
    targetId: id.nullable(),
    originalId: id.nullable(),
    evidence: reason,
  }),
  z.strictObject({
    ...caseStep,
    kind: z.literal("DECIDE_CASE"),
    approve: z.boolean(),
  }),
  z.strictObject({ ...caseStep, kind: z.literal("POST_CASE") }),
  z.strictObject({ ...caseStep, kind: z.literal("CLOSE_CASE") }),
]);
const technical = {
  ...moveKey,
  assetId: id,
  locationId: id,
  confirmed: z.literal(true),
};
const changePlace = { ...technical, targetId: id };
const inspectionDate = z.iso.date().refine((x) => !x.startsWith("0000"));
export const maintenanceCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...technical,
    kind: z.literal("SCHEDULE_INSPECTION"),
    inspectorId: id,
    qualification: reason,
    due: inspectionDate,
  }),
  z.strictObject({ ...technical, kind: z.literal("REPORT_FAULT") }),
  z.strictObject({
    ...technical,
    kind: z.literal("INSPECT_ASSET"),
    passed: z.boolean(),
    nextDue: inspectionDate.nullable(),
  }),
  z.strictObject({ ...changePlace, kind: z.literal("QUARANTINE_ASSET") }),
  z.strictObject({ ...changePlace, kind: z.literal("SEND_SERVICE") }),
  z.strictObject({ ...changePlace, kind: z.literal("RETURN_SERVICE") }),
  z.strictObject({ ...changePlace, kind: z.literal("RESTORE_ASSET") }),
]);
const serviceHistory = z.array(
  z.strictObject({
    kind: z.string(),
    document,
    reason,
    actor: z.string(),
    location: z.string(),
    passed: z.boolean().nullable(),
    due: z.string().nullable(),
    at: z.string(),
    qualification: reason.nullable(),
    inspector: z.string().nullable(),
  }),
);
const loanCommand = { ...moveKey, loanId: id, confirmed: z.literal(true) };
export const transfersCommand = z.discriminatedUnion("kind", [
  ...maintenanceCommand.options,
  ...caseCommand.options,
  z.strictObject({
    ...loanCommand,
    kind: z.literal("REQUEST_RETURN"),
    returnDue: inspectionDate,
  }),
  z.strictObject({
    ...loanCommand,
    kind: z.literal("EXTEND_LOAN"),
    returnDue: inspectionDate,
  }),
  z.strictObject({
    ...loanCommand,
    kind: z.literal("REQUEST_EXTENSION"),
    returnDue: inspectionDate,
  }),
  z.strictObject({
    ...loanCommand,
    kind: z.literal("APPROVE_EXTENSION"),
    requestId: id,
  }),
  z.strictObject({
    ...loanCommand,
    kind: z.literal("REJECT_EXTENSION"),
    requestId: id,
  }),
  ...custodyCommand.options,
  dispatchCommand,
  z.strictObject({
    kind: z.literal("REGISTER_ASSET"),
    ...moveKey,
    assetId: id,
    locationId: id,
    materialId: id,
    inventoryNumber: document,
    kit: reason,
    confirmed: z.literal(true),
  }),
  z.strictObject({
    kind: z.literal("EXTERNAL"),
    fulfillment: z
      .strictObject({ revisionId: id, version: z.int().nonnegative() })
      .optional(),
    additionalAssets: z
      .array(z.strictObject({ inventoryNumber: document, kit: reason }))
      .min(1)
      .max(maxReceiptAssets - 1)
      .optional(),
    inventoryNumber: document.optional(),
    kit: reason.optional(),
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
    "REPORT_CASE",
    "ASSIGN_REVIEWER",
    "INVESTIGATE",
    "DECIDE_CASE",
    "POST_CASE",
    "CLOSE_CASE",
    "DISPATCH",
    "PREPARE",
    "AUTHORIZE",
    "VOID",
    "SHIP",
    "ACCEPT",
    "ISOLATE",
    "SCHEDULE_INSPECTION",
    "REPORT_FAULT",
    "INSPECT_ASSET",
    "QUARANTINE_ASSET",
    "SEND_SERVICE",
    "RETURN_SERVICE",
    "RESTORE_ASSET",
    "REQUEST_RETURN",
    "REPORT_MISMATCH",
    "EXTEND_LOAN",
    "REQUEST_EXTENSION",
    "APPROVE_EXTENSION",
    "REJECT_EXTENSION",
    "REGISTER_ASSET",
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
export const transfersQuery = z.strictObject({
  fulfillments: z.boolean().optional(),
  routing: z.boolean().optional(),
  viewRole: z.enum(["DIR", "ENG", "BRG", "WH"]).optional(),
  tenantId: id,
});
const placeOption = z.strictObject({ id, name: z.string() });
const movementHistory = z.array(
  z.strictObject({
    document: z.string(),
    at: z.string(),
    kind: z.string(),
    from: z.string().nullable(),
    to: z.string().nullable(),
    quantity: z.string(),
  }),
);
export const transfersPage = z.strictObject({
  fulfillments: z
    .array(
      z.strictObject({
        revisionId: id,
        warehouseId: id,
        materialId: id,
        project: z.string().nullable(),
        revision: z.int().positive(),
        version: z.int().nonnegative(),
        scale: z.int().nonnegative(),
        remaining: quantity,
      }),
    )
    .optional(),
  stockOptions: z
    .array(
      z.strictObject({
        locationId: id,
        materialId: id,
        assetId: id.nullable(),
        name: z.string(),
        unit: z.string(),
        scale: z.int().nonnegative(),
        number: z.string().nullable(),
        location: z.string(),
        kind: z.string(),
        physical: quantity,
        held: z.string(),
        counting: z.boolean(),
        isolation: z.array(placeOption),
        available: z.string(),
        version: z.int().positive(),
        returnable: z.boolean(),
        targets: z.array(
          z.strictObject({
            id,
            name: z.string(),
            lineId: id.nullable(),
            brigade: z.boolean(),
            transit: z.array(placeOption),
          }),
        ),
      }),
    )
    .optional(),
  retiredEquipment: z.array(
    z.strictObject({
      assetId: id,
      name: z.string(),
      number: document,
      document,
      reason,
      location: z.string(),
      at: z.string(),
      serviceHistory,
      history: movementHistory,
      unit: z.string(),
    }),
  ),
  equipment: z.array(
    z.strictObject({
      locationId: id,
      materialId: id,
      assetId: id.nullable(),
      number: document.nullable(),
      kit: reason.nullable(),
      inspectors: z.array(z.strictObject({ id, name: z.string() })),
      canInspect: z.boolean(),
      crew: z.string().nullable(),
      counting: z.boolean(),
      canService: z.boolean(),
      technicalVersion: z.int().nonnegative(),
      condition: z
        .enum([
          "UNASSESSED",
          "FAULT",
          "QUARANTINE",
          "SERVICE",
          "AWAITING",
          "FIT",
          "FAILED",
        ])
        .nullable(),
      inspectionDue: z.string().nullable(),
      inspectionOverdue: z.boolean(),
      blocked: z.boolean(),
      inspector: z.string().nullable(),
      serviceHistory,
      name: z.string(),
      unit: z.string(),
      project: z.string().nullable(),
      location: z.string(),
      holder: z.string(),
      kind: z.string(),
      physical: quantity,
      held: z.string(),
      version: z.int().positive(),
      history: movementHistory,
    }),
  ),
  loans: z.array(
    z.strictObject({
      id,
      document,
      materialId: id,
      assetId: id.nullable(),
      locationId: id,
      number: document.nullable(),
      name: z.string(),
      unit: z.string(),
      location: z.string(),
      holder: z.string(),
      project: z.string().nullable(),
      quantity,
      remaining: z.string(),
      returning: z.string(),
      due: z.iso.date(),
      overdue: z.boolean(),
      version: z.int().positive(),
      originalDue: z.iso.date(),
      kit: reason.nullable(),
      crew: z.string().nullable(),
      today: z.iso.date(),
      canRequestReturn: z.boolean(),
      earlyReturns: z.array(
        z.strictObject({
          requested: z.iso.date(),
          planned: z.iso.date(),
          reason,
          actor: z.string(),
          at: z.string(),
          current: z.boolean(),
        }),
      ),
      canRequestExtension: z.boolean(),
      canExtend: z.boolean(),
      requests: z.array(
        z.strictObject({
          id,
          document,
          currentDue: z.iso.date(),
          requestedDue: z.iso.date(),
          reason,
          actor: z.string(),
          at: z.string(),
          status: z.enum(["PENDING", "APPROVED", "REJECTED", "SUPERSEDED"]),
          reviewer: z.string().nullable(),
          decisionReason: reason.nullable(),
          decidedAt: z.string().nullable(),
          canDecide: z.boolean(),
        }),
      ),
      extensions: z.array(
        z.strictObject({
          due: z.iso.date(),
          reason,
          document,
          actor: z.string(),
        }),
      ),
    }),
  ),
  cases: z.array(
    z.strictObject({
      id,
      category: caseType,
      createdDay: z.iso.date(),
      createdAt: z.string(),
      source: z.string().nullable(),
      number: z.string().nullable(),
      attachments: z.array(z.strictObject({ id, mediaType: z.string() })),
      canAttach: z.boolean(),
      document,
      reason,
      evidence: reason,
      location: z.string(),
      material: z.string(),
      unit: z.string(),
      quantity,
      reporter: z.string(),
      holder: z.string(),
      investigator: z.string().nullable(),
      assignedReviewer: z.string().nullable(),
      reviewers: z.array(z.strictObject({ id, name: z.string() })),
      version: z.int().positive(),
      stage: z.enum([
        "OPEN",
        "INVESTIGATING",
        "ESCALATED",
        "RESOLUTION_APPROVED",
        "RESOLVED",
        "CLOSED",
      ]),
      resolution: resolution.nullable(),
      target: z.string().nullable(),
      originalId: id.nullable(),
      canApprove: z.boolean(),
      canPost: z.boolean(),
      canInvestigate: z.boolean(),
      inQuarantine: z.boolean(),
      individual: z.boolean(),
      destinations: z.array(placeOption),
      canReturn: z.boolean(),
      history: z.array(
        z.strictObject({
          actor: z.string(),
          action: z.enum([
            "ASSIGN_REVIEWER",
            "INVESTIGATE",
            "APPROVE",
            "RETURN",
            "POST_CASE",
            "CLOSE_CASE",
          ]),
          document,
          reason,
          evidence: reason.nullable(),
          resolution: resolution.nullable(),
          at: z.string(),
          factId: id.nullable(),
        }),
      ),
    }),
  ),
  movements: z.array(
    z.strictObject({
      id,
      document,
      reason,
      version: key.expectedVersion,
      from: z.string(),
      to: z.string(),
      scale: z.int().nonnegative(),
      individual: z.boolean(),
      direction: z.enum(["CREWS", "RETURN", "ISSUE", "SERVICE", "STORES"]),
      warehouseIds: z.array(id),
      fromProject: z.string().nullable(),
      toProject: z.string().nullable(),
      createdDay: z.iso.date(),
      material: z.string(),
      unit: z.string(),
      quantity,
      received: z.string(),
      damaged: z.string(),
      remaining: z.string(),
      approval: z.enum(["NONE", "ENG", "DIR"]),
      approved: z.boolean(),
      shipped: z.boolean(),
      canceled: z.boolean(),
      requestId: z.string().nullable(),
      shortage: z.string().nullable(),
      canApprove: z.boolean(),
      canReceive: z.boolean(),
      canSend: z.boolean(),
      returnable: z.boolean(),
      number: document.nullable(),
      kit: reason.nullable(),
      checks: z.array(
        z.strictObject({
          revision: z.int().positive(),
          outcome: z.enum(["NUMBER", "KIT", "ACCEPT", "ISOLATE"]),
          document,
          observed: document,
          reason,
          actor: z.string(),
          at: z.string(),
        }),
      ),
      quarantineOnly: z.boolean(),
      canCancel: z.boolean(),
      isolation: z.array(placeOption),
      events: z.array(
        z.strictObject({
          at: z.string(),
          kind: z.enum(["AUTHORIZE", "VOID", "SHIP", "ACCEPT", "ISOLATE"]),
          document,
          reason,
          quantity: quantity.nullable(),
        }),
      ),
    }),
  ),
  transfers: z.array(
    z.strictObject({
      id,
      lineId: id,
      warehouseId: id.nullable(),
      createdDay: z.iso.date(),
      material: z.string(),
      unit: z.string(),
      project: z.string(),
      recipient: z.string(),
      destinations: z.array(
        z.strictObject({ id, name: z.string(), damaged: z.boolean() }),
      ),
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
          at: z.string(),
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
      project: z.string(),
      recipient: z.string(),
      due: z.string(),
      scale: z.int().nonnegative(),
      createdDay: z.iso.date(),
      returnable: z.boolean(),
      individual: z.boolean(),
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
      holds: z.array(
        holdDetail.extend({ locationId: id, assetId: id.nullable() }),
      ),
    }),
  ),
});
