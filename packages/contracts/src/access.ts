import { workIndex } from "@build-control/contracts/reports";
import { consumptionLine } from "@build-control/contracts/consumption";
export * from "@build-control/contracts/consumption";
export * from "@build-control/contracts/allocations";
export * from "@build-control/contracts/reservations";
export * from "@build-control/contracts/requests";
export * from "@build-control/contracts/norms";
export * from "@build-control/contracts/storage";
export * from "@build-control/contracts/reports";
export * from "@build-control/contracts/audit";
export * from "@build-control/contracts/catalog";
import { z } from "zod";
export const actions = [
  "manageOrganization",
  "approveStructure",
  "planWork",
  "assignCrews",
  "submitWork",
  "acceptWork",
  "manageDefects",
  "resubmitWork",
  "additionalVolume",
  "createWarehouse",
  "materialCatalog",
  "individualNorms",
  "materialRequest",
  "approveDemand",
  "approveException",
  "warehouseIssue",
  "confirmReceipt",
  "allocateCrew",
  "reportUsage",
  "confirmUsage",
  "reviewVariance",
  "transfer",
  "crossProject",
  "reassignReservation",
  "reportLoss",
  "quarantine",
  "adjustDiscrepancy",
  "writeOffOwnLoss",
  "registerEquipment",
  "extendReturn",
  "checkFitness",
  "startInventory",
  "confirmInventory",
  "closeProject",
  "auditExport",
  "deletePosted",
  "finance",
] as const;
export const role = z.enum(["DIR", "ENG", "BRG", "WH"]);
export const kind = z.enum(["project", "crew", "warehouse"]);
export const decimal = z.string().regex(/^(0|[1-9]\d{0,17})(\.\d{1,6})?$/);
export const delegationSchema = z
  .strictObject({
    action: z.enum(actions),
    effect: z.enum(["allow", "deny"]),
    material: z.uuid(),
    subject: z.enum(["material", "category"]),
    basis: z.uuid(),
    unit: z.string().trim().min(1).max(64),
    absolute: decimal,
    percent: decimal,
    from: z.iso.datetime(),
    until: z.iso.datetime(),
    periodStart: z.iso.datetime(),
    periodEnd: z.iso.datetime(),
    crossProject: z.boolean(),
  })
  .refine(
    (p) =>
      Date.parse(p.from) < Date.parse(p.until) &&
      Date.parse(p.periodStart) < Date.parse(p.periodEnd),
  );
// Structural and technical decisions have no material quantity to accumulate.
export const scopeActions = [
  "approveStructure",
  "planWork",
  "acceptWork",
  "manageDefects",
  "checkFitness",
  "startInventory",
] as const;
export const scopePolicy = z
  .strictObject({
    subject: z.literal("scope"),
    action: z.enum(scopeActions),
    effect: z.enum(["allow", "deny"]),
    from: z.iso.datetime(),
    until: z.iso.datetime(),
  })
  .refine((p) => Date.parse(p.from) < Date.parse(p.until));
export type ScopePolicy = z.infer<typeof scopePolicy>;
export const accessPolicy = z.union([scopePolicy, delegationSchema]);
const tenantRequest = z.strictObject({ tenantId: z.uuid() });
export const directoryRequest = tenantRequest.extend({
  page: z.int().min(0).max(21474836).optional(),
});
export const scopeRequest = tenantRequest.extend({
  kind,
  id: z.uuid().optional(),
  after: z.uuid().optional(),
});
export const scopeResponse = z.strictObject({
  resources: z.array(z.strictObject({ id: z.uuid(), kind, label: z.string() })),
  next: z.uuid().nullable(),
});
const binding = z.strictObject({
  membershipId: z.uuid(),
  role,
  kind,
  resourceId: z.uuid(),
  active: z.boolean(),
  policies: z.array(accessPolicy).max(64),
});
export const revision = z.strictObject({
  version: z.int().positive(),
  generation: z.uuid(),
});
export const assignmentSchema = binding
  .extend({
    tenantId: z.uuid(),
    expectedVersion: z.int().min(0).max(2147483646),
    generation: z.uuid().nullable(),
    commandKey: z.uuid(),
    reason: z.string().trim().min(1).max(500),
  })
  .refine(
    (v) =>
      (v.generation === null) === (v.expectedVersion === 0) &&
      (v.active || v.policies.length === 0) &&
      (v.role === "DIR" ||
        { ENG: "project", BRG: "crew", WH: "warehouse" }[v.role] === v.kind),
  );
export const directoryResponse = z.strictObject({
  nextPage: z.int().positive().nullable(),
  members: z.array(
    z.strictObject({
      id: z.uuid(),
      label: z.string(),
      role,
      active: z.boolean(),
    }),
  ),
  resources: z.array(z.strictObject({ id: z.uuid(), kind, label: z.string() })),
  assignments: z.array(binding.extend(revision.shape)),
  history: z.array(
    z.strictObject({
      membershipId: z.uuid(),
      role,
      resourceId: z.uuid(),
      version: z.int(),
      active: z.boolean(),
      reason: z.string(),
      policies: z.array(accessPolicy),
      at: z.iso.datetime(),
    }),
  ),
});
export const commandFailure = z.strictObject({
  error: z.enum([
    "UNAUTHORIZED",
    "FORBIDDEN",
    "POLICY_DENIED",
    "TARGET_UNAVAILABLE",
    "IDENTITY_BUSY",
    "KEY_CONFLICT",
    "VERSION_CONFLICT",
    "NODE_IN_USE",
    "INVALID_REQUEST",
    "INVALID_QUANTITY",
    "UNAVAILABLE",
  ]),
  correlationId: z.uuid(),
});
export type CommandErrorCode = z.infer<typeof commandFailure>["error"];
export type Assignment = z.infer<typeof assignmentSchema>;
export type Delegation = z.infer<typeof delegationSchema>;
export type Directory = z.infer<typeof directoryResponse>;

export const matrix = {
  manageOrganization: ["execute", "ownRead", "ownRead", "ownRead"],
  approveStructure: ["execute", "requestPolicy", "denied", "denied"],
  planWork: ["execute", "requestPolicy", "read", "read"],
  assignCrews: ["execute", "execute", "read", "necessaryRead"],
  submitWork: ["read", "read", "execute", "denied"],
  acceptWork: ["policy", "execute", "read", "denied"],
  manageDefects: ["policy", "execute", "request", "denied"],
  resubmitWork: ["read", "read", "execute", "denied"],
  additionalVolume: ["exception", "requestPolicy", "request", "denied"],
  createWarehouse: ["execute", "request", "denied", "request"],
  materialCatalog: ["execute", "request", "necessaryRead", "policy"],
  individualNorms: ["execute", "requestPolicy", "read", "read"],
  materialRequest: ["execute", "execute", "request", "replenish"],
  approveDemand: ["policy", "execute", "denied", "standardTool"],
  approveException: ["policy", "request", "denied", "denied"],
  warehouseIssue: ["read", "read", "denied", "execute"],
  confirmReceipt: ["denied", "recipient", "execute", "execute"],
  allocateCrew: ["read", "execute", "policy", "read"],
  reportUsage: ["read", "assist", "execute", "read"],
  confirmUsage: ["read", "execute", "denied", "read"],
  reviewVariance: ["policy", "policy", "explain", "read"],
  transfer: ["read", "policy", "ownExecute", "ownExecute"],
  crossProject: ["policy", "policy", "receive", "policy"],
  reassignReservation: ["policy", "policy", "request", "implement"],
  reportLoss: ["execute", "execute", "execute", "execute"],
  quarantine: ["read", "policy", "request", "documented"],
  adjustDiscrepancy: ["policy", "policy", "request", "policy"],
  writeOffOwnLoss: ["denied", "denied", "denied", "denied"],
  registerEquipment: ["read", "read", "denied", "execute"],
  extendReturn: ["read", "policy", "request", "policy"],
  checkFitness: ["policy", "policy", "request", "policy"],
  startInventory: ["readPolicy", "policy", "participate", "execute"],
  confirmInventory: ["policy", "policy", "participate", "policy"],
  closeProject: ["execute", "request", "denied", "request"],
  auditExport: ["execute", "read", "read", "read"],
  deletePosted: ["denied", "denied", "denied", "denied"],
  finance: ["denied", "denied", "denied", "denied"],
} as const satisfies Record<
  (typeof actions)[number],
  readonly [string, string, string, string]
>;

const level = z.enum(["BLOCK", "FLOOR", "ZONE"]);
export const projectNode = z.strictObject({
  level,
  id: z.uuid(),
  label: z.string(),
  parentId: z.uuid().nullable(),
});
const base = { tenantId: z.uuid(), commandKey: z.uuid() };
const existing = {
  reason: z.string().trim().min(1).optional(),
  ...base,
  projectId: z.uuid(),
  expectedVersion: z.number().int().positive(),
};
export const initialCellLimit = 5000;
const numbering = {
  start: z.number().int().min(-2147483648).max(2147483647),
  skipZero: z.boolean(),
};
export function floorNumber(start: number, index: number, skipZero: boolean) {
  const value = start + index;
  return skipZero && start <= 0 && value >= 0 ? value + 1 : value;
}
export function floorChanges(
  rows: { id: string; label: string }[],
  start: number,
  skipZero: boolean,
) {
  return rows
    .filter(
      (row) =>
        /^-?\d+$/.test(row.label) && Number.isSafeInteger(Number(row.label)),
    )
    .sort(
      (a, b) => Number(a.label) - Number(b.label) || a.id.localeCompare(b.id),
    )
    .map((r, i) => ({
      id: r.id,
      before: r.label,
      after: String(floorNumber(start, i, skipZero)),
    }))
    .filter((row) => row.before !== row.after);
}
const batchLabels = z
  .array(z.string().trim().min(1))
  .min(1)
  .max(initialCellLimit);
const closing = { ...existing, reason: z.string().trim().min(1).max(500) };
export const projectCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...closing,
    kind: z.enum(["REQUEST_CLOSURE", "ANSWER_CLOSURE"]),
    origin: z.enum(["ENG", "WH"]),
  }),
  z.strictObject({
    ...closing,
    kind: z.literal("ASK_CLOSURE"),
    replyBy: z.iso.date().refine((v) => !v.startsWith("0000")),
  }),
  z.strictObject({ ...closing, kind: z.literal("REJECT_CLOSURE") }),
  z.strictObject({
    ...existing,
    kind: z.literal("CLOSE_PROJECT"),
    confirmed: z.literal(true),
  }),
  z.strictObject({
    ...existing,
    kind: z.literal("EDIT_PROJECT"),
    name: z.string().trim().min(1),
    address: z.string().trim().nullable(),
  }),
  z.strictObject({
    ...existing,
    kind: z.literal("ADD_BATCH"),
    level,
    parentId: z.uuid().nullable(),
    labels: batchLabels,
  }),
  z.strictObject({
    ...existing,
    kind: z.literal("COPY_BLOCK"),
    blockId: z.uuid(),
    labels: batchLabels,
  }),
  z.strictObject({
    ...base,
    kind: z.literal("CREATE"),
    layout: z
      .strictObject({
        blocks: z.number().int().positive(),
        floors: z.number().int().positive(),
        numbering: z.strictObject(numbering).optional(),
      })
      .optional(),
    name: z.string().trim().min(1),
    address: z.string().nullable(),
    foremanId: z.uuid().nullable(),
  }),
  z.strictObject({
    ...existing,
    kind: z.literal("RENUMBER"),
    blockId: z.uuid(),
    ...numbering,
  }),
  z.strictObject({ ...existing, kind: z.literal("ACTIVATE") }),
  z.strictObject({
    ...existing,
    kind: z.literal("ASSIGN_FOREMAN"),
    foremanId: z.uuid(),
  }),
  z.strictObject({
    ...existing,
    kind: z.literal("ADD_NODE"),
    level,
    parentId: z.uuid().nullable(),
    label: z.string().trim().min(1),
  }),
  z.strictObject({
    ...existing,
    kind: z.literal("RENAME_NODE"),
    level,
    nodeId: z.uuid(),
    label: z.string().trim().min(1),
  }),
  z.strictObject({
    ...existing,
    kind: z.literal("REMOVE_NODE"),
    level,
    nodeId: z.uuid(),
  }),
]);
export const projectReceipt = z.strictObject({
  projectId: z.uuid(),
  nodeId: z.uuid().optional(),
  version: z.number().int().positive(),
});
export const eventKind = z.enum([
  "REQUEST_CLOSURE",
  "ASK_CLOSURE",
  "ANSWER_CLOSURE",
  "REJECT_CLOSURE",
  "CLOSE_PROJECT",
  "CREATE",
  "ACTIVATE",
  "ASSIGN_FOREMAN",
  "ADD_NODE",
  "REMOVE_NODE",
  "RENAME_NODE",
  "RENUMBER",
  "EDIT_PROJECT",
  "COPY_BLOCK",
  "ADD_BATCH",
]);
export const projectQuery = z.strictObject({
  tenantId: z.uuid(),
  projectId: z.uuid().optional(),
  after: z.uuid().optional(),
  historyFilter: z
    .strictObject({
      from: z.iso.date().optional(),
      to: z.iso.date().optional(),
      person: z.string().trim().optional(),
      kind: eventKind.optional(),
    })
    .optional(),
  historyBefore: z.number().int().positive().optional(),
});
export const projectHistory = z.strictObject({
  version: z.number().int(),
  kind: eventKind,
  at: z.string(),
  actor: z.string(),
  prior: z.string().nullable(),
  next: z.string().nullable(),
  actorId: z.uuid(),
  priorId: z.uuid().nullable(),
  nextId: z.uuid().nullable(),
  node: z
    .object({
      id: z.uuid(),
      level,
      parentId: z.uuid().nullable(),
      before: z.string().nullable(),
      after: z.string().nullable(),
    })
    .nullable(),
  detail: z
    .object({
      reason: z.string().optional(),
      replyBy: z.iso.date().optional(),
      origin: z.enum(["ENG", "WH"]).optional(),
      requestVersion: z.int().positive().optional(),
      counts: z
        .array(
          z.strictObject({
            warehouse: z.uuid(),
            confirmation: z.uuid(),
            document: z.string(),
          }),
        )
        .optional(),
      oldName: z.string().optional(),
      oldAddress: z.string().nullable().optional(),
      batch: z
        .object({
          level,
          labels: z.array(z.string()),
          blocks: z.number(),
          floors: z.number(),
          zones: z.number(),
        })
        .optional(),
      name: z.string().optional(),
      address: z.string().nullable().optional(),
      parent: z.string().nullable().optional(),
      layout: z
        .object({
          blocks: z.number(),
          floors: z.number(),
          numbering: z.object(numbering).optional(),
        })
        .optional(),
      changes: z
        .array(
          z.object({ id: z.uuid(), before: z.string(), after: z.string() }),
        )
        .optional(),
    })
    .nullable(),
});
export const closureBlocker = z.strictObject({
  category: z.enum([
    "WORK",
    "REQUEST",
    "HOLD",
    "TRANSIT",
    "STOCK",
    "ASSET",
    "EXCEPTION",
    "COUNT",
  ]),
  source: z.uuid(),
  label: z.string(),
  target: z
    .enum([
      "TASK",
      "PLAN",
      "DEFECT",
      "EXTRA",
      "CASE",
      "TRANSFER",
      "DEMAND",
      "CONSUMPTION",
      "LOCATION",
      "LOAN",
      "WAREHOUSE",
      "PROJECT",
    ])
    .nullable()
    .optional(),
  documentId: z.uuid().nullable().optional(),
});
export const projectPage = z.strictObject({
  closure: z
    .strictObject({
      state: z.enum(["ACTIVE", "READY_TO_CLOSE"]),
      blockers: z.array(closureBlocker),
      canDecide: z.boolean().optional(),
      messages: z
        .array(
          z.strictObject({
            kind: eventKind,
            version: z.int().positive(),
            name: z.string(),
            day: z.iso.date(),
            reason: z.string(),
            replyBy: z.iso.date().nullable(),
            origin: z.enum(["ENG", "WH"]),
          }),
        )
        .optional(),
    })
    .optional(),
  historyMore: z.boolean().optional(),
  history: z.array(projectHistory).optional(),
  nodes: z.array(projectNode).optional(),
  projects: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      address: z.string().nullable(),
      status: z.enum(["DRAFT", "ACTIVE", "CLOSED"]),
      blocks: z.number().int().nonnegative(),
      floors: z.number().int().nonnegative(),
      zones: z.number().int().nonnegative(),
      updatedAt: z.iso.datetime().nullable().optional(),
      taskTotal: z.int().nonnegative().optional(),
      taskDone: z.int().nonnegative().optional(),
      progress: z
        .array(
          z.strictObject({
            workTypeId: z.uuid(),
            label: z.string(),
            labelKy: z.string().nullable(),
            unit: z.string(),
            accepted: z.string().nullable(),
            quantity: z.string(),
          }),
        )
        .optional(),
      version: z.number().int().positive(),
      foremanId: z.uuid().nullable(),
    }),
  ),
  next: z.uuid().nullable(),
});

const planScope = { tenantId: z.uuid(), projectId: z.uuid() };
const planKey = { ...planScope, commandKey: z.uuid() };
const terms = {
  quantity: z
    .string()
    .max(128)
    .regex(/^(0|[1-9][0-9]*)(\.[0-9]+)?$/),
  deadline: z.iso.date().refine((v) => !v.startsWith("0000")),
  note: z.string().trim().max(1000).nullable(),
};
const workFields = {
  label: z.string().trim().normalize().min(1).max(180),
  labelKy: z.string().trim().normalize().min(1).max(180),
  category: z.string().trim().normalize().min(1).max(100),
  code: z.string().trim().normalize().min(1).max(48),
};
const workCode = z.string().regex(/^BC-W[0-9]{2}-[0-9]{3}$/);
const workSection = z.string().regex(/^W[0-9]{2}$/);
const workLanguage = z.enum(["ru", "ky"]);
const workEdition = z.string().regex(/^[0-9]{4}\.[0-9]{2}$/);
export const workLibraryQuery = z.strictObject({
  ...planScope,
  language: workLanguage,
  search: z.string().trim().max(180).optional(),
  category: workSection.optional(),
  after: workCode.optional(),
});
export const workLibraryPage = z.strictObject({
  edition: workEdition,
  size: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  categories: z.array(
    z.strictObject({
      code: workSection,
      name: workFields.category,
      count: z.number().int().positive(),
    }),
  ),
  items: z
    .array(
      z.strictObject({
        ...workFields,
        code: workCode,
        unitId: z.uuid().nullable(),
        symbol: z.string().min(1).max(32),
        scale: z.number().int().min(0).max(16383),
        state: z.enum([
          "AVAILABLE",
          "EXISTS",
          "INACTIVE",
          "CONFLICT",
          "UNIT_CONFLICT",
        ]),
      }),
    )
    .max(20),
  next: workCode.nullable(),
});
const workChange = {
  ...planKey,
  workTypeId: z.uuid(),
  expectedVersion: z.number().int().positive(),
  reason: z.string().trim().min(1).max(500),
};
export const planCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...planKey,
    kind: z.literal("ADOPT_WORK"),
    code: workCode,
    edition: workEdition,
    language: workLanguage,
    expectedUnitId: z.uuid().nullable(),
  }),
  z.strictObject({
    ...planKey,
    kind: z.literal("UNIT"),
    symbol: z.string().trim().min(1).max(32),
    scale: z.number().int().min(0).max(16383),
  }),
  z.strictObject({
    ...planKey,
    kind: z.literal("WORK"),
    unitId: z.uuid(),
    ...workFields,
  }),
  z.strictObject({
    ...workChange,
    ...workFields,
    kind: z.literal("EDIT_WORK"),
  }),
  z.strictObject({
    ...workChange,
    kind: z.literal("SET_ACTIVE"),
    active: z.boolean(),
  }),
  z.strictObject({
    ...planKey,
    ...terms,
    kind: z.literal("APPROVE"),
    workTypeId: z.uuid(),
    zoneId: z.uuid(),
  }),
  z.strictObject({
    ...planKey,
    ...terms,
    kind: z.literal("REVISE"),
    lineId: z.uuid(),
    expectedVersion: z.number().int().positive().max(2147483646),
  }),
]);
export const planReceipt = z.strictObject({
  id: z.uuid(),
  version: z.number().int().positive(),
});
export const planQuery = z.strictObject({
  workHistory: z.uuid().optional(),
  ...planScope,
  after: z.uuid().optional(),
  lineId: z.uuid().optional(),
  before: z.number().int().positive().max(2147483647).optional(),
});
export const planPage = z.strictObject({
  events: z
    .array(
      z.strictObject({
        version: z.number().int(),
        actor: z.string(),
        at: z.string(),
        reason: z.string().nullable(),
        label: z.string(),
        labelKy: z.string().nullable(),
        category: z.string().nullable(),
        code: z.string().nullable(),
        active: z.boolean(),
      }),
    )
    .optional(),
  units: z.array(
    z.strictObject({
      id: z.uuid(),
      symbol: z.string(),
      scale: z.number().int(),
    }),
  ),
  works: z.array(
    z.strictObject({
      id: z.uuid(),
      label: z.string(),
      unitId: z.uuid(),
      code: z.string().nullable(),
      category: z.string().nullable(),
      labelKy: z.string().nullable(),
      active: z.boolean(),
      version: z.number().int(),
    }),
  ),
  lines: z.array(
    z.strictObject({
      id: z.uuid(),
      zoneId: z.uuid(),
      workTypeId: z.uuid(),
      version: z.number().int(),
      quantity: z.string(),
      deadline: z.string(),
      note: z.string().nullable(),
      accepted: z.string().nullable().optional(),
      approvedBy: z.uuid(),
      approvedAt: z.string(),
    }),
  ),
});

const brigadeKey = { tenantId: z.uuid(), commandKey: z.uuid() };
const actionKey = {
  ...brigadeKey,
  projectId: z.uuid(),
  assignmentId: z.uuid(),
  brigadeId: z.uuid(),
  expectedVersion: z.number().int().positive(),
};
const submissionTerms = {
  quantity: terms.quantity,
  started: z.iso.date().refine((v) => !v.startsWith("0000")),
  finished: z.iso.date().refine((v) => !v.startsWith("0000")),
  comment: z.string().trim().max(1000),
  attachmentId: z.uuid().nullable(),
};
export const brigadeCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...actionKey,
    kind: z.literal("REQUEST_EXTRA"),
    as: z.enum(["ENG", "BRG"]),
    quantity: terms.quantity,
    reason: z.string().trim().min(1).max(500),
  }),
  z.strictObject({
    ...actionKey,
    kind: z.literal("DECIDE_EXTRA"),
    requestId: z.uuid(),
    approve: z.boolean(),
    reason: z.string().trim().min(1).max(500),
  }),
  z.strictObject({
    ...actionKey,
    kind: z.literal("REVIEW"),
    defect: z
      .strictObject({
        due: z.iso.date().refine((x) => !x.startsWith("0000")),
        action: z.string().trim().min(1).max(500).nullable(),
        photo: z.uuid().nullable(),
      })
      .optional(),
    submissionId: z.uuid(),
    accepted: terms.quantity,
    segment: z.string().trim().normalize().max(180),
    reason: z.string().trim().max(1000),
  }),
  z.strictObject({
    ...actionKey,
    kind: z.literal("SUBMIT"),
    correctionOf: z.uuid().optional(),
    ...submissionTerms,
    consumption: z.array(consumptionLine).optional(),
  }),
  z.strictObject({
    ...brigadeKey,
    kind: z.literal("HANDOVER"),
    projectId: z.uuid(),
    sourceId: z.uuid(),
    brigadeId: z.uuid(),
    expectedVersion: z.number().int().positive(),
    segment: z.string().trim().normalize().min(1).max(180),
    quantity: terms.quantity,
    reason: z.string().trim().min(1).max(500),
  }),
  z.strictObject({
    ...brigadeKey,
    kind: z.literal("CREATE_BRIGADE"),
    leaderId: z.uuid(),
    label: z.string().trim().min(1).max(120),
  }),
  z.strictObject({
    ...brigadeKey,
    kind: z.literal("ASSIGN"),
    projectId: z.uuid(),
    lineId: z.uuid(),
    brigadeId: z.uuid(),
    revision: z.number().int().positive(),
    segment: z.string().trim().normalize().min(1).max(180),
    description: z.string().trim().min(1).max(2000),
    materialNeed: z.string().trim().min(1).max(2000).optional(),
    quantity: terms.quantity,
    deadline: terms.deadline,
  }),
  z.strictObject({ ...actionKey, kind: z.literal("ACK") }),
  z.strictObject({ ...actionKey, kind: z.literal("START") }),
  z.strictObject({
    ...actionKey,
    kind: z.literal("OBSTACLE"),
    reason: z.string().trim().min(1).max(1000),
  }),
]);
export const brigadeReceipt = z.strictObject({
  id: z.uuid(),
  version: z.number().int().positive(),
  state: z.enum(["CREATED", "ASSIGNED", "ACKNOWLEDGED", "IN_PROGRESS"]),
});

export const brigadeQuery = z.strictObject({
  withReviews: z.boolean().optional(),
  indexRole: z.enum(["DIR", "ENG", "BRG"]).optional(),
  tenantId: z.uuid(),
  projectId: z.uuid().optional(),
  brigadeId: z.uuid().optional(),
  after: z.uuid().optional(),
  assignmentId: z.uuid().optional(),
  before: z.number().int().positive().max(2147483647).optional(),
});
const taskState = z.enum(["ASSIGNED", "ACKNOWLEDGED", "IN_PROGRESS"]);
export const brigadePage = z.strictObject({
  index: workIndex.optional(),
  lines: z.array(
    z.strictObject({
      id: z.uuid(),
      zone: z.string(),
      work: z.string(),
      workKy: z.string().nullable(),
      unit: z.string(),
      revision: z.number().int(),
      remaining: z.string(),
      deadline: z.string(),
    }),
  ),
  crews: z.array(
    z.strictObject({
      id: z.uuid(),
      label: z.string(),
      leader: z.string(),
      enabled: z.boolean(),
    }),
  ),
  tasks: z.array(
    z.strictObject({
      id: z.uuid(),
      lineId: z.uuid(),
      projectId: z.uuid(),
      project: z.string(),
      zone: z.string(),
      work: z.string(),
      workKy: z.string().nullable(),
      unit: z.string(),
      brigadeId: z.uuid(),
      brigade: z.string(),
      segment: z.string(),
      quantity: z.string(),
      deadline: z.string(),
      description: z.string(),
      materialNeed: z.string().nullable(),
      drawings: z.array(z.uuid()),
      transferable: z.string().nullable(),
      pending: z.string(),
      accepted: z.string(),
      returned: z.string(),
      defects: z.array(
        z.strictObject({
          id: z.uuid(),
          reason: z.string(),
          due: z.string().nullable(),
          action: z.string().nullable(),
          photo: z.uuid().nullable(),
          quantity: z.string(),
          overdue: z.boolean(),
          status: z.enum(["OPEN", "CHECK", "CLOSED", "REPLACED"]),
        }),
      ),
      extras: z.array(
        z.strictObject({
          id: z.uuid(),
          quantity: z.string(),
          reason: z.string(),
          requester: z.string(),
          note: z.string().nullable(),
          revision: z.number().int().nullable(),
          stale: z.boolean(),
          plan: z.string(),
          next: z.string(),
        }),
      ),
      waitingCount: z.number().int(),
      floor: z.string(),
      zoneName: z.string(),
      available: z.string(),
      state: taskState,
      version: z.number().int(),
      obstacle: z.string().nullable(),
    }),
  ),
  events: z.array(
    z.strictObject({
      version: z.number().int(),
      state: taskState,
      decision: z
        .strictObject({
          submissionId: z.uuid(),
          accepted: z.string(),
          returned: z.string(),
          reason: z.string(),
          segment: z.string(),
        })
        .nullable(),
      submission: z
        .strictObject({
          ...submissionTerms,
          id: z.uuid(),
          correctionOf: z.uuid().nullable(),
          reviewed: z.boolean(),
          corrected: z.boolean(),
        })
        .nullable(),
      handover: z.string().nullable(),
      obstacle: z.string().nullable(),
      actor: z.string(),
      at: z.string(),
    }),
  ),
});

export const auditSection = z.enum([
  "projects",
  "work",
  "crews",
  "approvals",
  "storage",
  "reports",
  "settings",
]);
export const auditKind = z.enum([
  "decisions",
  "moves",
  "access",
  "plan",
  "cross",
]);
export const auditRequest = tenantRequest.extend({
  site: z.string().trim().max(160).optional(),
  crew: z.string().trim().max(160).optional(),
  kind: auditKind.optional(),
  format: z.enum(["PDF", "XLSX"]).optional(),
  language: z.enum(["ru", "ky"]).optional(),
  mode: z.enum(["page", "detail", "chain", "export", "sections"]),
  event: z.uuid().optional(),
  after: z.uuid().optional(),
  asOf: z.iso.datetime().optional(),
  section: auditSection.optional(),
  deviations: z.boolean().optional(),
  query: z.string().trim().max(160).optional(),
  person: z.string().trim().max(120).optional(),
  subject: z.boolean().optional(),
  role: role.optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  oldest: z.boolean().optional(),
});
const auditEvent = z.strictObject({
  id: z.uuid(),
  occurredAt: z.iso.datetime(),
  operation: z.string(),
  action: z.string(),
  actor: z.string(),
  actorRole: role,
  membershipId: z.uuid(),
  scopeId: z.uuid(),
  factId: z.uuid(),
  version: z.int(),
  section: auditSection,
  deviation: z.boolean(),
  target: z.uuid().nullable(),
  subject: z.string().nullable(),
  name: z.string().nullable(),
  document: z.string().nullable(),
  reason: z.string().nullable(),
  before: z.string().nullable(),
  after: z.string().nullable(),
  state: z.string().nullable(),
  correlation: z.uuid().nullable(),
  project: z.uuid().nullable(),
});
export const auditResponse = z.strictObject({
  assignment: z
    .strictObject({
      role,
      previous: z.array(accessPolicy),
      current: z.array(accessPolicy),
    })
    .optional(),
  comparisons: z
    .array(
      z.strictObject({
        name: z.string(),
        before: z.string(),
        after: z.string(),
      }),
    )
    .optional(),
  content: z.string().optional(),
  events: z.array(auditEvent),
  next: z.uuid().nullable(),
  asOf: z.iso.datetime(),
  total: z.int(),
  sections: z.array(z.strictObject({ section: auditSection, total: z.int() })),
});
export type AuditRequest = z.infer<typeof auditRequest>;
export type AuditEvent = z.infer<typeof auditEvent>;
export type AuditResponse = z.infer<typeof auditResponse>;

// Read-only, always for the signed-in engineer. No target employee or proposed
// authorization facts are accepted from the client.
export const powerDocument = z.enum([
  "assignCrews",
  "approveDemand",
  "acceptWork",
  "confirmUsage",
  "extendReturn",
]);
const changeKind = z.enum([
  "RESPONSIBLE",
  "REPLACED",
  "GRANTED",
  "CHANGED",
  "REVOKED",
]);
export const powersRequest = tenantRequest
  .extend({
    projectId: z.uuid().optional(),
    document: powerDocument.optional(),
    documentId: z.uuid().optional(),
    after: z.uuid().optional(),
    history: z.boolean().optional(),
    kind: changeKind.optional(),
    before: z.strictObject({ at: z.iso.datetime(), id: z.uuid() }).optional(),
  })
  .refine(
    (q) =>
      (!q.document || q.projectId) &&
      (!q.documentId || q.document) &&
      (!q.after || (q.document && !q.documentId)) &&
      (!q.history || !q.document) &&
      (q.history || !(q.before || q.kind)),
  );
const powerRule = z.strictObject({
  action: z.enum(actions),
  subject: z.enum(["scope", "material", "category"]),
  effect: z.enum(["allow", "deny"]),
  from: z.iso.datetime(),
  until: z.iso.datetime(),
  limit: z
    .strictObject({
      periodStart: z.iso.datetime(),
      periodEnd: z.iso.datetime(),
      absolute: decimal,
      percent: decimal,
      unit: z.string(),
      crossProject: z.boolean(),
    })
    .nullable(),
});
const powerLine = z.strictObject({
  name: z.string(),
  unit: z.string(),
  quantity: z.string(),
  planned: z.string(),
  remaining: z.string(),
  covered: z.string(),
  extra: z.string(),
  current: z.boolean(),
  allowed: z.boolean(),
  limits: z.array(
    z.strictObject({
      rule: z.int().nonnegative(),
      used: z.string(),
      within: z.boolean(),
    }),
  ),
});
export const powersResponse = z.strictObject({
  at: z.iso.datetime(),
  projects: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      additional: z.boolean(),
      acceptDenied: z.boolean(),
    }),
  ),
  rules: z.array(powerRule),
  version: z.int().nullable(),
  history: z.array(
    z.strictObject({
      id: z.uuid(),
      at: z.iso.datetime(),
      projectId: z.uuid().nullable(),
      kind: changeKind,
      version: z.int(),
      reason: z.string().nullable(),
      rules: z.array(powerRule),
    }),
  ),
  more: z.boolean(),
  documents: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      nameKy: z.string().nullable(),
      detail: z.string(),
      amount: z.string().nullable(),
      unit: z.string().nullable(),
      due: z.string().nullable(),
      status: z.enum([
        "READY",
        "OCCUPIED",
        "AVAILABLE",
        "REVIEW",
        "NEEDS_REVISION",
        "APPROVED",
        "CANCELED_REMAINDER",
        "REJECTED",
        "SUBMITTED",
        "CLARIFY",
        "RETURNING",
        "PENDING",
        "INDEPENDENT",
        "LIMIT",
        "EXCESS",
      ]),
      version: z.int().nullable(),
      own: z.boolean(),
      lines: z.array(powerLine),
    }),
  ),
});
export type PowersRequest = z.infer<typeof powersRequest>;
export type PowersResponse = z.infer<typeof powersResponse>;
export type PowerDocument = z.infer<typeof powerDocument>;
