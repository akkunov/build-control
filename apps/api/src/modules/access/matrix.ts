import { matrix } from "@build-control/contracts/access";
// BUS-05 §09, in source row order. A cell describes possible operations;
// object scope and the conditions below must still be checked on the server.
export const roles = ["DIR", "ENG", "BRG", "WH"] as const;
export type Role = (typeof roles)[number];
export type Intent =
  | "execute"
  | "read"
  | "request"
  | "participate"
  | "assist"
  | "explain"
  | "receive";
type Condition =
  | "policy"
  | "own"
  | "necessary"
  | "exception"
  | "replenishment"
  | "standardTool"
  | "recipient"
  | "implementation"
  | "document";
type Rule = Partial<Record<Intent, true | readonly Condition[]>>;
const rules = {
  denied: {},
  execute: { execute: true },
  read: { read: true },
  request: { request: true },
  policy: { execute: ["policy"] },
  ownRead: { read: ["own"] },
  necessaryRead: { read: ["necessary"] },
  requestPolicy: { request: true, execute: ["policy"] },
  exception: { execute: ["exception", "policy"] },
  replenish: { read: true, request: ["replenishment"] },
  standardTool: { execute: ["standardTool", "policy"] },
  recipient: { execute: ["recipient", "policy"] },
  assist: { read: true, assist: true },
  explain: { request: true, explain: true },
  ownExecute: { execute: ["own"] },
  receive: { request: true, receive: true },
  implement: { execute: ["implementation", "policy"] },
  documented: { execute: ["document"] },
  participate: { participate: true },
  readPolicy: { read: true, execute: ["policy"] },
} as const satisfies Record<string, Rule>;

export type Action = keyof typeof matrix;
export type Scope = {
  tenantId: string;
  kind: "project" | "crew" | "warehouse";
  id: string;
};
export type Member = {
  tenantId: string;
  actorId: string;
  role: Role;
  scopes: readonly Scope[];
};

// Construct resource facts from the protected aggregate inside its transaction.
// Every endpoint of a transfer must independently pass the scope check.
export type AccessFacts = {
  tenantId: string;
  scopes: readonly Scope[];
  conditions: ReadonlySet<Exclude<Condition, "policy">>;
  policyAllows: boolean;
  explicitlyDenied: boolean;
  verifiedCompetence?: "checkFitness";
  review?: {
    kind: "dispute" | "shortage" | "technicalRequest";
    originatorId: string;
  };
};
export function permits(
  member: Member,
  action: Action,
  intent: Intent,
  facts: AccessFacts,
): boolean {
  if (
    facts.explicitlyDenied ||
    facts.tenantId !== member.tenantId ||
    facts.scopes.some((s) => s.tenantId !== member.tenantId)
  )
    return false;
  const ownOrganizationRead =
    action === "manageOrganization" &&
    intent === "read" &&
    facts.conditions.has("own");
  if (
    member.role !== "DIR" &&
    ((!facts.scopes.length && !ownOrganizationRead) ||
      !facts.scopes.every((s) =>
        member.scopes.some(
          (a) =>
            a.tenantId === s.tenantId && a.kind === s.kind && a.id === s.id,
        ),
      ))
  )
    return false;
  const qualified = matrix[action][roles.indexOf(member.role)];
  if (!qualified) return false;
  const rule: Rule = rules[qualified];
  const check = rule[intent];
  if (!check) return false;
  if (
    intent === "execute" &&
    (action === "adjustDiscrepancy" || action === "reviewVariance") &&
    !facts.review
  )
    return false;
  if (
    intent === "execute" &&
    action === "approveDemand" &&
    member.role === "ENG" &&
    !facts.policyAllows
  )
    return false;
  if (intent === "execute" && facts.review?.originatorId === member.actorId) {
    if (
      action !== "approveDemand" ||
      facts.review.kind !== "technicalRequest" ||
      member.role !== "ENG" ||
      !facts.policyAllows
    )
      return false;
  }
  return (
    check === true ||
    check.every((c) =>
      c === "policy"
        ? facts.policyAllows ||
          (action === "checkFitness" && facts.verifiedCompetence === action)
        : facts.conditions.has(c),
    )
  );
}
