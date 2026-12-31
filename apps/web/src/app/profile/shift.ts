import type { Item, Profile } from "./model";

export type ShiftEvent = NonNullable<Profile["warehouseEvents"]>[number];
type Scope = {
  warehouseId?: string | undefined;
  projectId?: string | undefined;
  search?: string;
};

// Several registers can use the same UUID. Link by source, location and
// identifier, never by the document number displayed to the employee.
const source: Partial<Record<ShiftEvent["kind"], Item["kind"]>> = {
  RESERVE: "ISSUE",
  INCOMING: "RECEIVE",
  DISPATCH: "TRANSIT",
  OUTGOING: "TRANSIT",
  CASE: "CASE",
  ESCALATED: "CASE",
};
const control = new Set([
  "INSPECTION",
  "SAFETY",
  "LATE_RETURN",
  "COUNT",
  "COUNT_ACTIVE",
]);

export function shiftDocuments(
  items: Item[],
  events: ShiftEvent[],
  scope: Scope,
) {
  const term = scope.search?.trim().toLowerCase();
  function matches(row: Item | ShiftEvent) {
    return (
      (!scope.warehouseId || row.warehouseId === scope.warehouseId) &&
      (!scope.projectId || row.projectId === scope.projectId)
    );
  }
  function includes(...fields: (string | null | undefined)[]) {
    return !term || fields.some((field) => field?.toLowerCase().includes(term));
  }
  const links = new Map<string, ShiftEvent>();
  const controls: ShiftEvent[] = [];
  for (const event of events) {
    if (!event.warehouseId || !matches(event)) continue;
    const kind = source[event.kind];
    if (kind) {
      const source =
        event.kind === "DISPATCH"
          ? "DISPATCH"
          : event.kind === "OUTGOING" || event.kind === "INCOMING"
            ? "MOVEMENT"
            : event.kind === "RESERVE"
              ? "REQUEST"
              : "CASE";
      links.set(event.warehouseId + source + kind + event.caseId, event);
    }
    if (
      control.has(event.kind) &&
      includes(
        event.subject,
        event.warehouse,
        event.project,
        event.context?.document,
      )
    )
      controls.push(event);
  }
  const documents = items.filter(matches).flatMap((item) => {
    const event = item.warehouseId
      ? links.get(item.warehouseId + item.source + item.kind + item.id)
      : undefined;
    return includes(
      item.name,
      item.document,
      item.detail,
      item.project,
      event?.subject,
      event?.warehouse,
    )
      ? [{ item, event }]
      : [];
  });
  return { documents, controls };
}
