import { formatInputDate } from "@build-control/i18n/formatters";
import { workLabels, type Language, type Copy } from "../../work/labels";
import { inspectionFor, reviewHref } from "../../work/review-links";
import { workHref, type WorkView } from "../../../widgets/shell/work-routes";
import type { Task, Snapshot, Plan } from "./use-work-index";

export function groupBy<T>(rows: T[], key: (row: T) => string) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row),
      group = map.get(id);
    if (group) group.push(row);
    else map.set(id, [row]);
  }
  return map;
}
export const available = (p: Plan) => /[1-9]/.test(p.remaining);
export const needsReply = (t: Task) =>
  !t.completed &&
  (!!t.obstacle || t.defects > 0 || t.checks.some((c) => c.kind === "CLARIFY"));
export const waiting = (t: Task) => !!inspectionFor(t);
export const extra = (t: Task) => t.checks.some((c) => c.kind === "EXTRA");
export const soonest = (a: Task, b: Task) =>
  a.deadline.localeCompare(b.deadline);
export const quantity = (value: string, unit: string) =>
  value.replace(".", ",") + " " + unit;
export function taskStatus(t: Task, l: Copy, today: string) {
  if (t.completed) return { tone: "ok", text: l.done } as const;
  if (t.defects) return { tone: "error", text: l.fix } as const;
  if (t.obstacle) return { tone: "warn", text: l.obstacle } as const;
  if (needsReply(t)) return { tone: "warn", text: l.answered } as const;
  if (waiting(t)) return { tone: "blue", text: l.waiting } as const;
  if (t.deadline < today) return { tone: "error", text: l.overdue } as const;
  return {
    tone: "blue",
    text:
      t.state === "ASSIGNED"
        ? l.assigned
        : t.state === "ACKNOWLEDGED"
          ? l.ack
          : l.active,
  } as const;
}
export function workModel(data: Snapshot, language: Language) {
  const { asOf, tenant, role } = data;
  const l = workLabels[language];
  const zone = { timeZone: "Asia/Bishkek" };
  const today = new Intl.DateTimeFormat("sv-SE", zone).format(new Date(asOf));
  const format = new Intl.DateTimeFormat(language + "-KG", {
    ...zone,
    day: "numeric",
    month: "short",
  });
  const hasLocale =
    Intl.DateTimeFormat.supportedLocalesOf(language + "-KG").length > 0;
  const stamp = !hasLocale
    ? formatInputDate(language, new Date(today))
    : new Intl.DateTimeFormat(language + "-KG", {
        ...zone,
        day: "numeric",
        month: "long",
        ...(role === "BRG"
          ? { hour: "2-digit", minute: "2-digit" }
          : { year: "numeric" }),
      }).format(new Date(asOf));
  const day = (value: string) =>
    hasLocale
      ? format.format(new Date(value + "T00:00:00Z"))
      : formatInputDate(language, new Date(value));
  const problem = (t: Task) =>
    needsReply(t) || (!t.completed && t.deadline < today);
  const work = (r: Plan | Task) =>
    language === "ky" ? (r.workKy ?? r.work) : r.work;
  const tasks = [...data.tasks].sort(soonest);
  const active = tasks.filter((t) => !t.completed);
  const sites = new Map(data.sites.map((p) => [p.id, p.name]));
  const crews = new Map(data.crews.map((c) => [c.id, c.label]));
  for (const t of tasks) {
    sites.set(t.projectId, t.project);
    crews.set(t.crewId, t.crew);
  }
  const base = "?tenant=" + encodeURIComponent(tenant);
  const board = "/brigades" + base;
  const scoped = base + (role === "DIR" ? "" : "&role=" + role);
  const project = (id: string) => board + "&project=" + id;
  const task = (t: Task, review = false) =>
    (role === "BRG" ? board + "&crew=" + t.crewId : project(t.projectId)) +
    (review && role !== "BRG" ? "#review-" : "#task-") +
    t.id;
  return {
    l,
    language,
    today,
    day,
    stamp,
    data,
    tasks,
    active,
    sites,
    crews,
    problem,
    work,
    byCrew: groupBy(tasks, (t) => t.crewId),
    byProject: groupBy(tasks, (t) => t.projectId),
    byLine: groupBy(tasks, (t) => t.lineId),
    links: {
      check: (t: Task, check: Task["checks"][number]) =>
        role === "ENG" ? (reviewHref(tenant, check) ?? task(t)) : task(t),
      board,
      project,
      task,
      home: "/home" + scoped,
      inbox: "/inbox" + scoped,
      storage: "/storage" + base,
      reports: "/reports" + scoped,
      view: (v: WorkView) => workHref(tenant, v),
      matrix: (id: string) =>
        role === "DIR"
          ? "/projects" + base + "&project=" + id + "#matrix"
          : project(id) + "#matrix",
      plans: (id: string) => "/projects" + base + "&project=" + id + "#plans",
      assign: (p: Plan) => project(p.projectId) + "#assign-" + p.id,
    },
  };
}
export type Model = ReturnType<typeof workModel>;
