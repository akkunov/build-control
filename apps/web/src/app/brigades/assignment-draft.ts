import { assignmentKey } from "./queue";

export type AssignmentDraft = {
  revision: number;
  crew: string;
  segment: string;
  qty: string;
  date: string;
  description: string;
  need: string;
};
export function readAssignment(key: string): AssignmentDraft | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || !value) return;
    if (
      "revision" in value &&
      typeof value.revision === "number" &&
      Number.isSafeInteger(value.revision) &&
      "crew" in value &&
      typeof value.crew === "string" &&
      "segment" in value &&
      typeof value.segment === "string" &&
      value.segment.length <= 180 &&
      "qty" in value &&
      typeof value.qty === "string" &&
      "date" in value &&
      typeof value.date === "string" &&
      (!value.date || /^\d{4}-\d{2}-\d{2}$/.test(value.date)) &&
      "description" in value &&
      typeof value.description === "string" &&
      value.description.length <= 2000 &&
      "need" in value &&
      typeof value.need === "string" &&
      value.need.length <= 2000
    ) {
      return {
        revision: value.revision,
        crew: value.crew,
        segment: value.segment,
        qty: value.qty,
        date: value.date,
        description: value.description,
        need: value.need,
      };
    }
  } catch {
    /* Corrupt or unavailable tab storage does not replace server state. */
  }
}
export function writeAssignment(key: string, draft?: AssignmentDraft) {
  try {
    if (draft) sessionStorage.setItem(key, JSON.stringify(draft));
    else sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
export function assignmentDrafts(
  actor: string,
  tenant: string,
  plans: { id: string; projectId: string }[],
) {
  const entries = new Map<string, AssignmentDraft>();
  for (const plan of plans) {
    const draft = readAssignment(
      assignmentKey(actor, tenant, plan.projectId, plan.id),
    );
    if (draft) entries.set(plan.id, draft);
  }
  return entries;
}
