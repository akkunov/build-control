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
  ...base,
  projectId: z.uuid(),
  expectedVersion: z.number().int().positive(),
};
export const initialCellLimit = 5000;
export const projectCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...base,
    kind: z.literal("CREATE"),
    layout: z
      .strictObject({
        blocks: z.number().int().positive(),
        floors: z.number().int().positive(),
      })
      .optional(),
    name: z.string().trim().min(1),
    address: z.string().nullable(),
    foremanId: z.uuid().nullable(),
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
export const projectQuery = z.strictObject({
  tenantId: z.uuid(),
  projectId: z.uuid().optional(),
  after: z.uuid().optional(),
});
export const projectPage = z.strictObject({
  nodes: z.array(projectNode).optional(),
  projects: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      address: z.string().nullable(),
      status: z.enum(["DRAFT", "ACTIVE"]),
      blocks: z.number().int().nonnegative(),
      floors: z.number().int().nonnegative(),
      zones: z.number().int().nonnegative(),
      version: z.number().int().positive(),
      foremanId: z.uuid().nullable(),
    }),
  ),
  next: z.uuid().nullable(),
});
