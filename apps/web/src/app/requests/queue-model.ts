import type { access } from "../login/auth-request";
import type { InboxPage } from "../inbox/inbox";
import type { QueueCopy } from "./queue-labels";

export type Orders = Extract<
  Awaited<ReturnType<typeof access.queryRequests>>,
  { ok: true }
>["data"]["requests"];
export type Register = Extract<
  Awaited<ReturnType<typeof access.queryTransfers>>,
  { ok: true }
>["data"];
export type Board = {
  tenant: string;
  orders: Orders;
  transfers: Register;
  notices: InboxPage["items"];
  closures?: InboxPage["closures"];
  home: NonNullable<InboxPage["home"]>;
};
export const tabs = ["pending", "waiting", "watching", "local"] as const;
export type Tab = (typeof tabs)[number] | "history";
type Kind =
  "DEMAND" | "TRANSFER" | "CASE" | "EXPENSE" | "EXTRA" | "SAFETY" | "CLOSURE";
export type Entry = {
  id: string;
  kind: Kind;
  title: string;
  site: string;
  crew?: string;
  context: string;
  reason: string;
  date?: string | null | undefined;
  href: string;
  terms?: string;
};
// The stock register sends local DD.MM.YYYY HH:MM, the request register sends ISO days.
function stockDay(stamp: string | undefined) {
  const date = stamp?.slice(0, 10);
  return date?.includes(".") ? date.split(".").reverse().join("-") : date;
}
export const dateText = (s: string) => s.split("-").reverse().join(".");
export const todayAt = (stamp: string) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bishkek" }).format(
    new Date(stamp),
  );
export function timing(date: string | null | undefined, today: string) {
  if (!date) return "without";
  if (date < today) return "late";
  if (date === today) return "today";
  return new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10) ===
    date
    ? "tomorrow"
    : "scheduled";
}
export const entryKey = (e: Entry) => e.kind + "-" + e.id;
const amount = (value: string, unit: string) =>
  value.replace(".", ",") + " " + unit;
const hasQty = (v: string) => /[1-9]/.test(v);
const join = (...parts: (string | null | undefined)[]) =>
  parts.filter(Boolean).join(" · ");
export function makeBoard(
  { tenant, orders, transfers, notices, home, closures }: Board,
  l: QueueCopy,
) {
  const base = "?tenant=" + encodeURIComponent(tenant);
  const request = (id: string, group: string) =>
    "/requests" + base + "&source=" + id + "&group=" + group;
  const pending: Entry[] = [],
    waiting: Entry[] = [],
    watching: Entry[] = [],
    local: Entry[] = [],
    history: Entry[] = [];
  const byCase = new Map(notices.map((n) => [n.kind + "-" + n.caseId, n]));
  // The approval register remains usable when asynchronous notification dispatch lags.
  for (const r of orders) {
    const line = r.lines[0];
    if (!line) continue;
    const over = r.lines.find((x) => hasQty(x.extra));
    const entry: Entry = {
      kind: "DEMAND",
      id: r.id,
      title:
        l.demand +
        " " +
        amount(line.quantity, line.unit) +
        " · " +
        line.name +
        (r.lines.length > 1 ? " +" + (r.lines.length - 1) : ""),
      site: r.project,
      crew: r.recipient,
      context: join(r.project, r.recipient),
      reason: over ? join(l.over, amount(over.extra, over.unit)) : l.mandate,
      date: r.replyBy ?? r.due,
      href: request(r.id, "REQUEST"),
      terms: join(
        r.reason,
        r.decision,
        r.author,
        r.lines.map((x) => x.name).join(" "),
      ),
    };
    if (r.replyBy) waiting.push({ ...entry, reason: l.answer });
    else if (r.state === "REVIEW") {
      if (r.canDecide) pending.push(entry);
      else watching.push({ ...entry, reason: l.independent });
    } else if (r.state === "NEEDS_REVISION")
      waiting.push({ ...entry, reason: l.revision });
    else if (r.state !== "SUBMITTED") {
      const approved = r.state === "APPROVED";
      history.push({
        ...entry,
        reason: approved
          ? l.approved
          : r.state === "REJECTED"
            ? l.rejected
            : l.canceled,
        date: r.decidedOn,
      });
      if (
        approved &&
        r.lines.some((x) => hasQty(x.outstanding) || hasQty(x.transit))
      )
        watching.push({ ...entry, reason: l.prepare });
    }
  }
  for (const c of closures ?? []) {
    if (!c.kind) continue;
    const ended = c.kind === "CLOSE_PROJECT" || c.kind === "REJECT_CLOSURE";
    const entry: Entry = {
      id: c.id,
      kind: "CLOSURE",
      site: c.name,
      context: c.name,
      title: l.closeProject,
      reason:
        c.kind === "ASK_CLOSURE"
          ? l.waitClose
          : c.kind === "CLOSE_PROJECT"
            ? l.projectClosed
            : c.kind === "REJECT_CLOSURE"
              ? l.rejected
              : c.canDecide
                ? l.closeReason
                : l.independent,
      date: ended ? c.day : c.replyBy,
      href: "/projects" + base + "&project=" + c.id + "#closing",
      terms: c.reason ?? "",
    };
    if (ended) history.push(entry);
    else if (c.kind === "ASK_CLOSURE") waiting.push(entry);
    else if (!c.canDecide) watching.push(entry);
    else pending.push(entry);
  }
  for (const t of home.tasks)
    for (const x of t.checks) {
      if (x.kind !== "EXTRA") continue;
      pending.push({
        kind: "EXTRA",
        id: x.id,
        title: l.extra + " " + amount(x.quantity, x.unit),
        site: t.project,
        crew: t.crew,
        context: join(t.project, t.crew),
        reason: l.plan,
        date: t.deadline,
        href: "/brigades" + base + "&project=" + t.projectId + "#task-" + t.id,
        terms: join(t.work, t.workKy, t.segment, x.name),
      });
    }
  for (const r of transfers.movements) {
    if (r.approval !== "DIR") continue;
    const entry: Entry = {
      kind: "TRANSFER",
      id: r.id,
      title: join(l.move + " " + amount(r.quantity, r.unit), r.material),
      site: r.fromProject ?? r.toProject ?? "",
      context: r.from + " → " + r.to,
      reason: l.moveReason,
      href: request(r.id, "TRANSIT"),
      terms: join(r.document, r.reason),
    };
    if (r.canApprove) pending.push(entry);
    if (r.approved || r.canceled)
      history.push({ ...entry, reason: r.canceled ? l.canceled : l.approved });
    if (r.approved && !r.canceled && (!r.shipped || hasQty(r.remaining)))
      watching.push({ ...entry, reason: r.shipped ? l.accept : l.send });
  }
  for (const c of transfers.cases) {
    const info = byCase.get("CASE-" + c.id) ?? byCase.get("RESOLVED-" + c.id);
    const entry: Entry = {
      kind: "CASE",
      id: c.id,
      title: join(l.loss, c.material),
      context: join(c.location, c.document),
      site: info?.project ?? "",
      reason: l.reviewLoss,
      terms: join(c.reporter, c.reason, c.document),
      href: request(c.id, "EXCEPTION"),
    };
    const decision = c.history.findLast(
      (e) => e.action === "APPROVE" || e.action === "RETURN",
    );
    if (decision)
      history.push({
        ...entry,
        reason: decision.action === "APPROVE" ? l.approved : l.revision,
        date: stockDay(decision.at),
      });
    if (c.stage === "CLOSED" && info?.kind === "RESOLVED")
      local.push({
        ...entry,
        reason: l.done,
        date: stockDay(c.history.at(-1)?.at),
      });
    else if (
      (c.stage === "ESCALATED" && c.canApprove) ||
      c.canPost ||
      (!c.assignedReviewer && c.reviewers.length > 0)
    )
      pending.push({ ...entry, reason: c.canPost ? l.post : l.reviewLoss });
    else if (
      c.assignedReviewer &&
      (c.stage === "OPEN" || c.stage === "INVESTIGATING")
    )
      watching.push({ ...entry, reason: c.assignedReviewer });
    else if (c.stage === "RESOLUTION_APPROVED")
      watching.push({ ...entry, reason: l.post });
  }
  for (const n of byCase.values()) {
    const site = n.project ?? "";
    if (n.urgent) {
      watching.unshift({
        kind: "SAFETY",
        id: n.caseId,
        title: n.subject,
        site,
        context: join(site, l.risk),
        reason: l.inspection,
        date: n.due,
        href: "#asset-" + n.caseId,
      });
    } else if (n.kind === "EXPENSE") {
      pending.push({
        kind: "EXPENSE",
        id: n.caseId,
        title: l.expense,
        site,
        context: n.subject,
        reason: l.excess,
        href:
          "/brigades" +
          base +
          (n.projectId ? "&project=" + n.projectId : "") +
          "#consumption",
      });
    }
  }
  const byDate = (a: Entry, b: Entry) =>
    (a.date || "9999").localeCompare(b.date || "9999") ||
    entryKey(a).localeCompare(entryKey(b));
  pending.sort(byDate);
  waiting.sort(byDate);
  history.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return { pending, waiting, watching, local, history };
}
export const blank = { search: "", site: "", crew: "", kind: "", when: "" };
export function matches(e: Entry, f: typeof blank, today: string) {
  return (
    (!f.site || e.site === f.site) &&
    (!f.crew || e.crew === f.crew) &&
    (!f.kind || e.kind === f.kind) &&
    (!f.when || timing(e.date, today) === f.when) &&
    [e.title, e.site, e.context, e.crew, e.reason, e.terms]
      .join(" ")
      .toLowerCase()
      .includes(f.search.trim().toLowerCase())
  );
}
