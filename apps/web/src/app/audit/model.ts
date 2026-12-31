import {
  auditQuery,
  type AuditQuery,
  type AuditPage,
  type AuditEvent,
} from "@build-control/contracts/audit";
import { displayDate } from "../date-field";
import { name, textFor, copy, type Language } from "./document-labels";

export type Query = Omit<AuditQuery, "tenantId" | "export" | "language">;
export type Screen = "log" | "sections" | "filters" | "period" | "export";
export type View = { query: Query; screen: Screen };
export const start: View = { query: {}, screen: "log" };
export type Context = {
  lang: Language;
  data: AuditPage;
  tenant: string;
  view: View;
  go: (q: Query, screen?: Screen, replace?: boolean) => void;
  back: () => void;
  refresh: () => void;
};
export function fromUrl(tenantId: string): View | null {
  const link = new URLSearchParams(location.hash.slice(1));
  const query: Query = {};
  if (link.has("entry")) query.entryId = link.get("entry") ?? "";
  if (link.has("source")) query.sourceId = link.get("source") ?? "";
  if (link.has("history")) query.historyOf = link.get("history") ?? "";
  return auditQuery.safeParse({ tenantId, ...query }).success
    ? { ...start, query }
    : null;
}
export function href(tenant: string, q: Query) {
  const hash = q.entryId
    ? "#entry=" + q.entryId
    : q.historyOf
      ? "#history=" + q.historyOf
      : q.sourceId
        ? "#source=" + q.sourceId
        : "#documents";
  return "/audit?tenant=" + encodeURIComponent(tenant) + hash;
}
export function dayAt(time: string, offset = 0) {
  const date = new Date(time);
  date.setUTCDate(date.getUTCDate() + offset);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bishkek" }).format(
    date,
  );
}
export function period(lang: Language, q: Query) {
  return !q.from && !q.through
    ? copy[lang].whole
    : [
        q.from ? displayDate(q.from) : "…",
        q.through ? displayDate(q.through) : "…",
      ].join(" – ");
}
export function shortDate(lang: Language, time: string) {
  return new Intl.DateTimeFormat([lang + "-KG", "ru-KG"], {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bishkek",
  }).format(new Date(time));
}
export function timeAt(lang: Language, time: string) {
  return new Intl.DateTimeFormat([lang + "-KG", "ru-KG"], {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Bishkek",
  }).format(new Date(time));
}
export function value(lang: Language, v: string | null) {
  return v === "true"
    ? copy[lang].yes
    : v === "false"
      ? copy[lang].no
      : v && /^\d{4}-\d\d-\d\d$/.test(v)
        ? displayDate(v)
        : (v ?? "—");
}
export function join(...a: (string | null | undefined)[]) {
  return [...new Set(a.filter(Boolean))].join(" · ");
}
export function subject(lang: Language, e: AuditEvent) {
  const s = e.subject;
  if (s === "ENG" || s === "WH" || s === "BRG" || s === "DIR")
    return name(lang, s);
  return e.section === "REPORTS" && s ? textFor(lang, s) : s;
}
export function caption(lang: Language, e: AuditEvent) {
  return (
    join(
      e.target?.name ?? subject(lang, e),
      e.reason ??
        (e.before && e.after
          ? [value(lang, e.before), value(lang, e.after)].join(" → ")
          : (e.after ?? e.brigade?.name)),
    ) || [copy[lang].version, e.version].join(" ")
  );
}
export function conditions({ lang, view: { query: q }, data }: Context) {
  const option = (choices: AuditPage["actors"], id?: string) =>
    choices.find((x) => x.id === id)?.name;
  return join(
    q.search,
    q.sourceId,
    q.deviations ? copy[lang].deviations : null,
    q.section && name(lang, q.section),
    q.role && name(lang, q.role),
    option(data.actors, q.actorId),
    q.targetId
      ? copy[lang].target + " · " + option(data.targets, q.targetId)
      : null,
    option(data.projects, q.projectId),
    option(data.brigades, q.brigadeId),
    q.action && textFor(lang, q.action),
    q.outcome && textFor(lang, q.outcome),
  );
}
export function sourceUrl(e: AuditEvent, tenant: string) {
  const base = (path: string) =>
    "/" + path + "?tenant=" + encodeURIComponent(tenant);
  const project = e.project ? "&project=" + e.project.id : "";
  switch (e.section) {
    case "SETTINGS":
      return (
        "/access?view=history&tenant=" +
        tenant +
        (e.membershipId ? "#member-" + e.membershipId : "")
      );
    case "PROJECTS":
      return base("projects") + project;
    case "WORK":
      return e.operation === "brigades.write"
        ? base("brigades") + (e.brigade ? "&crew=" + e.brigade.id : project)
        : base("projects") + project + (project ? "#plans" : "");
    case "BRIGADES":
      return base("brigades") + (e.brigade ? "&crew=" + e.brigade.id : project);
    case "REPORTS":
      return (
        base("reports") +
        (e.subject && /^R0[1-6]$/.test(e.subject) ? "&report=" + e.subject : "")
      );
    case "APPROVALS":
    case "STOCK": {
      if (e.operation.startsWith("stock."))
        return base("requests") + "&source=" + e.sourceId + "&group=EXCEPTION";
      if (e.operation.startsWith("custody."))
        return base("requests") + "&source=" + e.sourceId + "&group=TRANSIT";
      if (e.operation.startsWith("projects."))
        return base("projects") + project;
      if (e.operation.startsWith("supply."))
        return base("requests") + "&source=" + e.sourceId + "&group=REQUEST";
      if (e.operation.startsWith("equipment."))
        return base("storage") + "&view=equipment";
      if (e.operation.startsWith("catalog.")) return base("catalog");
      if (e.operation.startsWith("storage.") && e.operation !== "storage.write")
        return base("storage") + "&view=inventory";
      return (
        base("storage") +
        "&view=" +
        (e.operation.startsWith("reservation.")
          ? "reserve"
          : e.operation.startsWith("transfer.")
            ? "issue"
            : "stock")
      );
    }
  }
}
