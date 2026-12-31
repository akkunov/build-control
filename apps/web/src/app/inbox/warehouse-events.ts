import type { InboxPage } from "./inbox";

export type Notice = InboxPage["items"][number];
export const noticeId = (n: Notice) => "notice-" + n.kind + n.caseId;
export const stamp = ({ caseId, kind, version, overdue }: Notice) => ({
  caseId,
  kind,
  version,
  overdue,
});
export type Receipt = ReturnType<typeof stamp>;
export type Mark = { tenant: string; key: string; rows: Receipt[] };
export const badge = (n: Notice) =>
  n.urgent ? "danger" : n.overdue ? "late" : n.read ? "read" : "new";
export const needsAction = (n: Notice) =>
  n.urgent ||
  n.overdue ||
  !["OUTGOING", "DISPATCH", "ESCALATED", "RESOLVED", "CLOSURE"].includes(
    n.kind,
  );
export const matchesStamp = (a: Receipt, b: Receipt) =>
  a.kind === b.kind &&
  a.caseId === b.caseId &&
  a.version === b.version &&
  a.overdue === b.overdue;

export function receiptStatus(items: Notice[], rows: Receipt[]) {
  const live = new Map(items.map((n) => [n.kind + n.caseId, n]));
  let unread = false;
  for (const row of rows) {
    const item = live.get(row.kind + row.caseId);
    if (!item || !matchesStamp(row, item)) return "changed";
    if (!item.read) unread = true;
  }
  return unread ? "pending" : "saved";
}
export const tabs = ["all", "unread", "action", "read"] as const;
export type Tab = (typeof tabs)[number];
export const isTab = (s: string): s is Tab => tabs.some((t) => t === s);
export function onTab(n: Notice, tab: Tab) {
  switch (tab) {
    case "all":
      return true;
    case "read":
      return n.read;
    case "unread":
      return !n.read;
    case "action":
      return needsAction(n);
  }
}
export function searchNotices(
  items: Notice[],
  filters: {
    warehouse: string;
    project: string;
    kind: string;
    search: string;
    risks: boolean;
  },
  title: (n: Notice) => string,
) {
  const { warehouse, project, kind, search, risks } = filters;
  const term = search.trim().toLowerCase();
  return items.filter(
    (n) =>
      (!warehouse || n.warehouseId === warehouse) &&
      (!project || n.projectId === project) &&
      (!kind || n.kind === kind) &&
      (!risks || n.urgent) &&
      (!term ||
        [n.subject, n.project, n.warehouse, n.context?.document, title(n)]
          .join(" ")
          .toLowerCase()
          .includes(term)),
  );
}
