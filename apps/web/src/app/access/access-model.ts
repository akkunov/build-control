import type { Directory, Assignment } from "@build-control/contracts/access";

export type Member = Directory["members"][number];
export type Resource = Directory["resources"][number];
export type Binding = Directory["assignments"][number];
export type Policy = Assignment["policies"][number];
export type Person = Pick<Member, "id" | "label" | "active"> & {
  roles: Member["role"][];
  grants: Binding[];
  responsible: Resource[];
};
export type Records = Directory & { foremen: Map<string, string> };
export function directoryPeople(data: Records) {
  const people = new Map<string, Person>();
  for (const { id, label, role, active } of data.members) {
    const person = people.get(id);
    if (!person)
      people.set(id, {
        id,
        label,
        active,
        roles: [role],
        grants: [],
        responsible: [],
      });
    else if (!person.roles.includes(role)) person.roles.push(role);
  }
  for (const a of data.assignments)
    if (a.active) people.get(a.membershipId)?.grants.push(a);
  for (const resource of data.resources)
    if (resource.kind === "project") {
      const id = data.foremen.get(resource.id);
      if (id) people.get(id)?.responsible.push(resource);
    }
  return Array.from(people.values());
}
export function sameScope(
  a: Binding,
  b: Pick<Assignment, "role" | "membershipId" | "kind" | "resourceId">,
) {
  return (
    a.membershipId === b.membershipId &&
    a.role === b.role &&
    a.kind === b.kind &&
    a.resourceId === b.resourceId
  );
}
export function periodState(
  p: Policy,
  now: number,
): "noOverlap" | "live" | "later" | "expired" {
  const start = Math.max(
    Date.parse(p.from),
    Date.parse(p.subject === "scope" ? p.from : p.periodStart),
  );
  const end = Math.min(
    Date.parse(p.until),
    Date.parse(p.subject === "scope" ? p.until : p.periodEnd),
  );
  if (start >= end) return "noOverlap";
  return now >= end ? "expired" : now < start ? "later" : "live";
}
export function supports(role: Member["role"], kind: Resource["kind"]) {
  return (
    role === "DIR" ||
    { ENG: "project", BRG: "crew", WH: "warehouse" }[role] === kind
  );
}

// Compare in millionths, exactly as the API does. This is a preview only.
// The caller supplies commitments. Only the server can authorize a transaction.
function scaled(input: string) {
  const normalized = input.trim().replace(",", ".");
  if (!/^(0|[1-9]\d{0,17})(\.\d{1,6})?$/.test(normalized)) return;
  const [whole, part = ""] = normalized.split(".");
  return BigInt(whole! + part.padEnd(6, "0"));
}
function display(n: bigint) {
  return (
    (n / 1000000n).toString() +
    ("." + String(n % 1000000n).padStart(6, "0")).replace(/\.?0+$/, "")
  );
}
export type Estimate = {
  baseline: string;
  absolute: string;
  percent: string;
  used: string;
  quantity: string;
};
export function committedShare(used: string, cap: string) {
  const value = scaled(used),
    total = scaled(cap);
  if (value === undefined || !total) return;
  return String(value >= total ? 100n : (value * 100n) / total) + "%";
}
export function previewLimit(input: Estimate) {
  const plan = scaled(input.baseline),
    absolute = scaled(input.absolute),
    percent = scaled(input.percent),
    used = scaled(input.used),
    quantity = scaled(input.quantity);
  if (
    plan === undefined ||
    absolute === undefined ||
    percent === undefined ||
    used === undefined ||
    quantity === undefined ||
    quantity === 0n
  )
    return;
  const byPlan = plan + (plan * percent) / 100000000n;
  const zero = plan === 0n || absolute === 0n || percent === 0n;
  const cap = zero ? 0n : absolute < byPlan ? absolute : byPlan;
  const left = cap > used ? cap - used : 0n;
  return {
    cap: display(cap),
    left: display(left),
    outcome: zero ? "zero" : quantity > left ? "review" : "within",
  } as const;
}
