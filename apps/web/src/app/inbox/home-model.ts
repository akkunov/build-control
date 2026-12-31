import { supplyHref } from "../../widgets/shell/supply-routes";
import type { InboxPage } from "./inbox";
import type { homeLabels } from "./overview";
import { summaryLabels } from "./home-copy";
import { reportKey } from "../brigades/queue";
import {
  icon_bell,
  icon_clipboard_check,
  icon_clipboard_list,
  icon_triangle_alert,
  icon_circle_check,
  icon_clock,
  icon_message_circle,
  icon_boxes,
  icon_truck,
  icon_package_plus,
  icon_package_minus,
  icon_building_2,
  icon_users,
  icon_warehouse,
  icon_history,
  icon_file_text,
  icon_wrench,
  icon_chart_column,
  icon_flag,
  icon_chevron_right,
} from "@build-control/ui/icons";

export const glyphs = {
  notice: icon_bell,
  accept: icon_clipboard_check,
  task: icon_clipboard_list,
  alert: icon_triangle_alert,
  done: icon_circle_check,
  clock: icon_clock,
  reply: icon_message_circle,
  boxes: icon_boxes,
  truck: icon_truck,
  plus: icon_package_plus,
  minus: icon_package_minus,
  project: icon_building_2,
  crew: icon_users,
  stock: icon_warehouse,
  history: icon_history,
  report: icon_file_text,
  tool: icon_wrench,
  chart: icon_chart_column,
  flag: icon_flag,
  next: icon_chevron_right,
};
type SymbolName = keyof typeof glyphs;
type Tone = "normal" | "success" | "warning" | "error";
type Notice = InboxPage["items"][number];
export type Snapshot = NonNullable<InboxPage["home"]>;
type Task = Snapshot["tasks"][number];
type Supply = Snapshot["supply"][number];
type Language = keyof typeof homeLabels;
export type List = { id?: string; title: string; rows: Row[] };
export type Row = {
  key: string;
  title: string;
  description?: string;
  badge?: string;
  icon: SymbolName;
  tone?: Tone;
  target: string | List;
};
export type Stat = List & {
  value: string | number;
  hint: string;
  icon: SymbolName;
  tone: Tone;
};
type Labels = Record<Notice["kind"], string>;
const join = (...values: (string | null | undefined)[]) =>
  values.filter(Boolean).join(" · ");
const decimal = (text: string) => text.replace(".", ",");
const amount = (qty: string, unit: string) => decimal(qty) + " " + unit;

export function overviewModel(
  snapshot: Snapshot,
  items: Notice[],
  tenant: string,
  language: Language,
  l: (typeof homeLabels)["ru"],
  labels: Labels,
  projectId: string,
  actor: string,
) {
  const { role, asOf, resources } = snapshot;
  const dir = role === "DIR",
    crew = role === "BRG",
    wh = role === "WH",
    eng = role === "ENG";
  const c = summaryLabels[language];
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bishkek",
  }).format(new Date(asOf));
  const url = (path: string) =>
    "/" +
    path +
    "?tenant=" +
    encodeURIComponent(tenant) +
    ((path === "inbox" || path === "reports") && !dir ? "&role=" + role : "");
  const report = (code: string) => url("reports") + "&report=" + code;
  const workLink = (id: string) =>
    url("brigades") + (crew ? "&crew=" : "&project=") + id;
  const warehouseLink = (id: string) => url("storage") + "&source=" + id;
  const projects = new Map<string, string>();
  for (const row of [...resources, ...snapshot.tasks, ...snapshot.supply])
    if (row.projectId && row.project) projects.set(row.projectId, row.project);
  const inProject = (v: { projectId?: string | null | undefined }) =>
    !projectId || v.projectId === projectId;
  const tasks = snapshot.tasks.filter(inProject);
  const supply = snapshot.supply.filter(inProject);
  const notices = items.filter(inProject);
  const qty = (v: Supply) =>
    v.quantity && v.unit ? amount(v.quantity, v.unit) : "";
  const ratio = (a: string | number, b: string | number) =>
    language === "ru" ? a + " " + c.of + " " + b : b + " " + c.of + " " + a;
  const progress = new Map<
    string,
    { total: number; done: number; crewId: string }
  >();
  for (const t of tasks) {
    const p = progress.get(t.projectId) ?? {
      total: 0,
      done: 0,
      crewId: t.crewId,
    };
    p.total++;
    if (t.completed) p.done++;
    progress.set(t.projectId, p);
  }
  const resourceRows: Row[] = resources
    .filter(
      (r) =>
        !projectId ||
        inProject(r) ||
        (crew && tasks.some((t) => t.crewId === r.id)) ||
        (wh && supply.some((v) => v.warehouseId === r.id)),
    )
    .map((r) => ({
      key: r.id,
      title: r.name,
      description: wh
        ? (r.project ?? "")
        : crew
          ? join(
              ...new Set(
                tasks.filter((t) => t.crewId === r.id).map((t) => t.project),
              ),
            )
          : "",
      icon: wh ? "stock" : crew ? "crew" : "project",
      target: wh
        ? warehouseLink(r.id)
        : dir
          ? url("projects") + "&project=" + r.id
          : workLink(r.id),
    }));
  const byProject: Row[] = [];
  if (!wh)
    for (const [id, name] of projects) {
      if (projectId && projectId !== id) continue;
      const p = progress.get(id);
      if (crew && !p) continue;
      const additional =
        eng && resources.some((r) => r.id === id && r.additional);
      const status = p
        ? join(
            (crew ? c.accepted + " " : "") + ratio(p.done, p.total),
            Math.round((100 * p.done) / p.total) + " %",
          )
        : ratio(0, 0);
      const crews = crew
        ? new Set(tasks.filter((t) => t.projectId === id).map((t) => t.crewId))
        : new Set<string>();
      const target = dir
        ? url("projects") + "&project=" + id
        : crews.size > 1
          ? {
              id: "project-" + id,
              title: name,
              rows: resourceRows
                .filter((row) => crews.has(row.key))
                .map((row) => ({ ...row, description: name })),
            }
          : workLink(crew && p ? p.crewId : id);
      byProject.push({
        key: id,
        title: name,
        description: additional ? c.additional : "",
        badge: status,
        icon: "project",
        target,
        tone: p && p.total === p.done ? "success" : "normal",
      });
    }
  const deadline = (date: string | null) =>
    date
      ? date < today
        ? l.overdue
        : date === today
          ? l.today
          : c.due + " " + date.split("-").reverse().join(".")
      : "";
  const noticeRow = (n: Notice): Row => ({
    key: n.kind + n.caseId + String(n.overdue),
    title: n.subject,
    description: join(labels[n.kind], n.urgent ? c.danger : ""),
    badge: n.urgent ? "" : n.overdue ? l.overdue : n.read ? "" : l.unread,
    icon: n.urgent ? "alert" : "notice",
    tone: n.urgent || n.overdue ? "error" : "normal",
    target: url("inbox") + "#notice-" + n.kind + n.caseId,
  });
  const alerts = notices.filter((n) => n.urgent).map(noticeRow);
  const unread = notices.filter((n) => !n.read).length;
  const work = (t: Task) => (language === "ky" ? (t.workKy ?? t.work) : t.work);
  function taskRow(t: Task): Row {
    return {
      key: t.id,
      title: work(t),
      description: join(t.project, crew ? "" : t.crew, t.segment),
      badge: deadline(t.deadline),
      icon: "task",
      target: workLink(crew ? t.crewId : t.projectId) + "#task-" + t.id,
    };
  }
  const active = tasks.filter((t) => !t.completed);
  const obstacles: Row[] = active
    .filter((t) => t.obstacle)
    .map((t) => ({
      ...taskRow(t),
      key: "obstacle-" + t.id,
      icon: "flag",
      title: t.obstacle ?? work(t),
      description: join(t.project, work(t), t.segment),
      tone: "warning",
    }));
  const defects: Row[] = tasks
    .filter((t) => t.defects > 0)
    .map((t) => ({
      ...taskRow(t),
      key: "defects-" + t.id,
      icon: "alert",
      tone: "error",
      badge: String(t.defects),
    }));
  const checks = tasks.flatMap((t) => t.checks.map((check) => ({ t, check })));
  const time = new Intl.DateTimeFormat(language + "-KG", {
    timeZone: "Asia/Bishkek",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  function checkRows(kind: Task["checks"][number]["kind"]): Row[] {
    return checks
      .filter((x) => x.check.kind === kind)
      .map(({ t, check }) => {
        const extra = kind === "EXTRA",
          expense = kind === "EXPENSE" || kind === "CLARIFY";
        const quantity = amount(check.quantity, check.unit);
        const title = extra
          ? c.increase + " " + quantity
          : expense
            ? join(
                kind === "CLARIFY" ? c.correct : crew ? c.report : c.expense,
                check.name,
              )
            : eng
              ? join(c.acceptWork, work(t))
              : work(t);
        const at = new Date(check.at);
        const detail = extra
          ? check.name
          : expense
            ? work(t)
            : crew
              ? time.format(at)
              : t.segment;
        const href = workLink(crew ? t.crewId : t.projectId);
        return {
          key: kind + check.id,
          title,
          description: join(t.project, crew ? "" : t.crew, detail),
          badge: extra ? deadline(t.deadline) : quantity,
          icon: extra ? "reply" : expense ? "boxes" : "accept",
          tone: extra && t.deadline < today ? "error" : "normal",
          target:
            href +
            (expense
              ? "#consumption"
              : kind === "ACCEPT"
                ? "#review-" + t.id
                : "#task-" + t.id),
        };
      });
  }
  const accept = checkRows("ACCEPT"),
    expense = checkRows("EXPENSE"),
    extra = checkRows("EXTRA"),
    clarify = checkRows("CLARIFY");
  const shipments = supply.filter(
    (s) => s.kind === "TRANSIT" || s.kind === "RECEIVE",
  );
  const reservations = supply.filter((s) => s.kind === "ISSUE");
  function supplyRow(v: Supply): Row {
    const travel = v.kind === "TRANSIT",
      intake = v.kind === "RECEIVE",
      dispatch = v.kind === "ISSUE",
      request = ["REVIEW", "SUBMITTED", "NEEDS_REVISION"].includes(v.kind);
    const quantity =
      v.reserved && v.quantity
        ? ratio(decimal(v.reserved), decimal(v.quantity)) + " " + (v.unit ?? "")
        : qty(v);
    const label = dispatch
      ? c.assemble
      : intake
        ? c.return
        : travel && crew
          ? c.receive
          : "";
    const detail = join(v.document, v.project, v.detail, quantity);
    return {
      key: v.kind + v.id,
      title: join(label, v.name),
      description: detail,
      badge: deadline(v.due),
      icon: travel
        ? "truck"
        : intake
          ? "plus"
          : dispatch
            ? "minus"
            : request
              ? "report"
              : "alert",
      tone: v.due && v.due < today ? "error" : "normal",
      target:
        wh && v.kind === "CASE"
          ? supplyHref(tenant, "quarantine")
          : wh && (dispatch || intake || travel)
            ? supplyHref(tenant, "issue") +
              "#" +
              (intake ? "receive" : travel ? "transit" : "outgoing")
            : wh && v.warehouseId
              ? warehouseLink(v.warehouseId)
              : request && dir
                ? url("requests")
                : crew
                  ? supplyHref(tenant, "supplies") +
                    (request ? "#orders" : "#deliveries")
                  : eng
                    ? supplyHref(tenant, "materials") +
                      (request ? "#requests" : "#movements")
                    : supplyHref(tenant, wh ? "stock" : "warehouse"),
    };
  }
  const travel = shipments.filter((v) => v.kind === "TRANSIT").map(supplyRow);
  const intake = shipments.filter((v) => v.kind === "RECEIVE").map(supplyRow);
  const issue = reservations.map(supplyRow);
  const control = [
    ...notices
      .filter(
        (n) =>
          ![
            "CASE",
            "RESOLVED",
            "ESCALATED",
            "INCOMING",
            "OUTGOING",
            "DISPATCH",
            "RESERVE",
          ].includes(n.kind),
      )
      .map(noticeRow),
    ...supply.filter((s) => s.kind === "CASE").map(supplyRow),
  ];
  const revision = supply
    .filter((v) => v.kind === "NEEDS_REVISION")
    .map(supplyRow);
  const answers = [
    ...revision,
    ...supply.filter((v) => v.kind === "SUBMITTED").map(supplyRow),
    ...obstacles,
  ];
  const review = supply.filter((v) => v.kind === "REVIEW");
  const director = [...extra, ...review.map(supplyRow)];
  const pending = [...accept, ...expense];
  const totalAccepted = tasks.length - active.length;
  const decisions = [
    ...notices
      .filter((n) => !n.urgent && n.kind !== "RESOLVED")
      .map((n) => {
        const row = noticeRow(n);
        const r =
          n.kind === "DEMAND"
            ? review.find((s) => s.id === n.caseId)
            : undefined;
        return r
          ? {
              ...row,
              title: r.name,
              description: join(r.project, r.detail),
              badge: deadline(r.due),
            }
          : row;
      }),
    ...extra,
  ];
  const resolved = notices.filter((n) => n.kind === "RESOLVED").map(noticeRow);
  const overdueDecisions =
    notices.filter((n) => !n.urgent && n.kind !== "RESOLVED" && n.overdue)
      .length +
    checks.filter(
      ({ check, t }) => check.kind === "EXTRA" && t.deadline < today,
    ).length;
  const totalProjects = join(c.projects, String(byProject.length));
  const first = wh ? shipments.find((v) => v.kind === "TRANSIT") : shipments[0],
    reserve = reservations.length === 1 ? reservations[0] : undefined;
  const qtyHint = (rows: Row[]) =>
    rows.length === 1 ? (rows[0]?.badge ?? "") : "";
  const stat = (
    title: string,
    rows: Row[],
    icon: SymbolName,
    hint: string,
    tone: Tone = "normal",
    value: string | number = rows.length,
  ): Stat => ({ title, rows, icon, hint, tone, value });
  const stats: Record<Snapshot["role"], Stat[]> = {
    DIR: [
      stat(
        c.decide,
        decisions,
        "task",
        join(l.overdue, String(overdueDecisions)),
        overdueDecisions ? "error" : "normal",
      ),
      stat(c.waiting, accept, "clock", c.foremen, "warning"),
      stat(
        c.defects,
        defects,
        "alert",
        c.fix,
        "error",
        tasks.reduce((a, t) => a + t.defects, 0),
      ),
      stat(
        c.done,
        byProject,
        "done",
        totalProjects,
        "success",
        ratio(totalAccepted, tasks.length),
      ),
    ],
    ENG: [
      stat(c.accept, accept, "accept", qtyHint(accept)),
      stat(c.expense, expense, "boxes", qtyHint(expense), "warning"),
      stat(c.reply, answers, "reply", answers[0]?.badge ?? "", "error"),
      stat(c.director, director, "clock", c.awaiting),
    ],
    BRG: [
      stat(
        c.open,
        active.map(taskRow),
        "task",
        join(c.projects, String(new Set(active.map((t) => t.projectId)).size)),
      ),
      stat(c.review, pending, "clock", c.checks, "warning"),
      stat(
        c.obstacle,
        obstacles,
        "alert",
        obstacles.length > 1
          ? join(
              c.projects,
              String(
                new Set(
                  active.filter((t) => t.obstacle).map((t) => t.projectId),
                ).size,
              ),
            )
          : (active.find((t) => t.obstacle)?.project ?? ""),
        "error",
      ),
      stat(
        c.transit,
        shipments.map(supplyRow),
        "truck",
        first?.document ?? "",
        "normal",
        first && shipments.length === 1 ? qty(first) : shipments.length,
      ),
    ],
    WH: [
      stat(c.arrivals, intake, "plus", c.intake),
      stat(
        c.dispatch,
        issue,
        "boxes",
        reserve?.reserved && reserve.quantity
          ? c.reserve +
              " " +
              ratio(decimal(reserve.reserved), decimal(reserve.quantity))
          : c.reserve,
      ),
      stat(
        c.transit,
        travel,
        "truck",
        travel.length === 1 && first ? join(first.document, qty(first)) : "",
      ),
      stat(c.watch, control, "alert", c.watchHint, "warning"),
    ],
  };
  const link = (
    title: string,
    icon: SymbolName,
    target: Row["target"],
  ): Row => ({ key: title, title, icon, target });
  const group = (title: string, rows: Row[]): List => ({ title, rows });
  const all = (n: number) => c.all + " " + n;
  const list = (title: string, rows: Row[], action = all(rows.length)) => ({
    ...group(title, rows),
    action,
  });
  const drafts = crew
    ? active
        .filter((t) => {
          try {
            return !!sessionStorage.getItem(
              reportKey(actor, tenant, t.crewId, t.id),
            );
          } catch {
            return false;
          }
        })
        .map(taskRow)
    : [];
  const actionRows = active.map(taskRow);
  const requests = group(c.request, [
    ...supply
      .filter((s) => ["SUBMITTED", "NEEDS_REVISION", "REVIEW"].includes(s.kind))
      .map(supplyRow),
    ...extra,
  ]);
  const deliveries = group(c.check, shipments.map(supplyRow));
  const inbox = link(join(l.notice, String(unread)), "notice", url("inbox"));
  const quick = dir
    ? [
        link(c.crews, "crew", url("brigades") + "&view=teams"),
        link(c.supplies, "stock", supplyHref(tenant, "warehouse")),
        link(c.history, "history", url("audit")),
      ]
    : eng
      ? [
          link(
            c.request,
            "boxes",
            supplyHref(tenant, "materials") + "#requests",
          ),
          link(
            c.jobs,
            "task",
            projectId
              ? group(c.jobs, resourceRows)
              : url("brigades") + "&view=jobs",
          ),
          link(c.check, "truck", deliveries),
          inbox,
        ]
      : crew
        ? [
            link(c.submit, "accept", group(c.submit, actionRows)),
            link(
              c.request,
              "boxes",
              supplyHref(tenant, "supplies") + "#orders",
            ),
            link(c.issue, "flag", group(c.issue, actionRows)),
            link(c.drafts, "report", group(c.drafts, drafts)),
          ]
        : [
            link(c.stock, "stock", supplyHref(tenant, "stock")),
            link(c.find, "tool", report("R06")),
            link(c.inventory, "accept", supplyHref(tenant, "inventory")),
            link(c.journal, "history", report("R03")),
          ];
  const mine = eng
    ? [...accept, ...expense, ...answers]
    : crew
      ? [
          ...shipments.map(supplyRow),
          ...clarify,
          ...revision,
          ...obstacles,
          ...defects,
        ]
      : [...intake, ...issue];
  const primary = dir
    ? list(c.priority, decisions)
    : eng
      ? list(c.tasks, mine)
      : list(wh ? join(c.todo, String(mine.length)) : c.todo, mine, c.allTasks);
  const follow = dir
    ? list(
        c.foremen,
        [
          {
            ...link(c.clarifying, "reply", group(c.clarifying, revision)),
            badge: String(revision.length),
            description: revision[0]?.title ?? "",
          },
          {
            ...link(c.resolved, "done", group(c.resolved, resolved)),
            badge: String(resolved.length),
            description: resolved[0]?.title ?? "",
            tone: "success" as const,
          },
        ],
        l.notice,
      )
    : eng
      ? list(c.director, director, c.requests)
      : crew
        ? list(
            c.foreman,
            pending,
            pending.length === 2 ? c.both : all(pending.length),
          )
        : list(c.transit, travel);
  const side = wh
    ? list(c.watch, control)
    : list(crew ? c.byProject : c.progress, byProject);
  const events = crew ? [inbox, link(c.status, "report", requests)] : [];
  const assignment = resourceRows.map((row) => ({
    ...row,
    target: workLink(row.key) + "#assign",
  }));
  const single = assignment[0];
  const main = dir
    ? inbox
    : eng
      ? link(
          c.assign,
          "task",
          single && assignment.length === 1
            ? single.target
            : group(c.choose, assignment),
        )
      : crew
        ? link(c.check, "truck", deliveries)
        : link(c.take, "plus", supplyHref(tenant, "receipts"));
  return {
    projects,
    resourceRows,
    primary,
    follow,
    side,
    quick,
    events,
    main,
    stats: stats[role],
    alerts,
    url,
  };
}
