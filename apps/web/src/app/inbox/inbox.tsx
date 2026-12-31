"use client";
import { Icon } from "@build-control/ui";
import { icon_bell } from "@build-control/ui/icons";
import Link from "next/link";
import { StaffClosing } from "../projects/closure-actions";
import { Clarification } from "../requests/clarification";
import { dateText } from "../requests/queue-model";
import { queueLabels } from "../requests/queue-labels";
import { clearReports, selectReportScope } from "../brigades/queue";
import { useEffect, useRef, useState } from "react";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import type { DirectorConfig } from "../../widgets/shell/director";
import {
  access,
  AuthInterruption,
  readCabinet,
  readSession,
  type Session,
} from "../login/auth-request";
import styles from "./inbox.module.css";
import { WarehouseFeed } from "./warehouse-feed";
import { warehouseLabels, type Feedback } from "./warehouse-copy";
import { receiptStatus, stamp, type Mark, noticeId } from "./warehouse-events";
import work from "../work/work.module.css";
import s from "../catalog/catalog.module.css";
import { supplyHref, supplySections } from "../../widgets/shell/supply-routes";
import {
  workSections,
  accountHref,
  profileHref,
  powersTitle,
} from "../work/sections";
import { workHref } from "../../widgets/shell/work-routes";
import { operationalSections } from "./home-sections";
import { Overview, type Role, homeLabels } from "./overview";
export type InboxPage = Extract<
  Extract<Awaited<ReturnType<typeof access.delivery>>, { ok: true }>["data"],
  { action: "INBOX" }
>;
export const copy = {
  ru: {
    title: "Уведомления",
    search: "Поиск по уведомлениям",
    all: "Все события",
    unread: "Непрочитанные",
    late: "Просроченные",
    more: "Показать ещё",
    nothing: "Нет подходящих событий",
    clear: "Сбросить",
    close: "К событиям",
    events: "События",
    queue: "Очередь исключений",
    noneActive: "Нет открытых исключений",
    newEvents: "Новые события",
    risks: "Риски",
    summaries: "Сводки",
    approval: "Согласования",
    decisions: "Решения",
    urgent: "Эксплуатация запрещена",
    decision: "Требуют внимания",
    summary: "Решено на месте",
    read: "Прочитано",
    mark: "Отметить прочитанным",
    due: "Просрочено",
    org: "Организация",
    empty: "Нет активных уведомлений",
    fail: "Не удалось загрузить уведомления. Проверьте доступ.",
    refresh: "Обновить",
    loading: "Загрузка…",
    CLOSURE: "Закрытие объекта",
    DEMAND: "Согласование заявки",
    TRANSFER: "Согласование передачи",
    CASE: "Расхождение",
    RESOLVED: "Расхождение устранено",
    SAFETY: "Неисправность",
    INSPECTION: "Обязательная проверка",
    RETURN_REQUEST: "Просьба вернуть раньше",
    LATE_RETURN: "Возврат оборудования",
    COUNT: "Инвентаризация",
    COUNT_ACTIVE: "Инвентаризация идёт",
    RESERVE: "Заявка на материалы",
    INCOMING: "Ожидает приёмки",
    OUTGOING: "Перемещение в пути",
    DISPATCH: "Выдача в пути",
    ESCALATED: "У директора на рассмотрении",
    EXPENSE: "Перерасход",
    open: "Открыть раздел",
  },
  ky: {
    title: "Билдирмелер",
    search: "Билдирмелерден издөө",
    all: "Бардык окуялар",
    unread: "Окула элек",
    late: "Мөөнөтү өткөндөр",
    more: "Дагы көрсөтүү",
    nothing: "Тиешелүү окуялар жок",
    clear: "Тазалоо",
    close: "Окуяларга",
    events: "Окуялар",
    queue: "Өзгөчө учурлардын кезеги",
    noneActive: "Ачык өзгөчө учурлар жок",
    newEvents: "Жаңы окуялар",
    risks: "Тобокелдиктер",
    summaries: "Жыйынтыктар",
    approval: "Макулдашуулар",
    decisions: "Чечимдер",
    urgent: "Колдонууга тыюу салынат",
    decision: "Көңүл бурууну талап кылат",
    summary: "Жеринде чечилди",
    read: "Окулду",
    mark: "Окулду деп белгилөө",
    due: "Мөөнөтү өттү",
    org: "Уюм",
    empty: "Активдүү билдирмелер жок",
    fail: "Билдирмелер жүктөлгөн жок. Уруксатты текшериңиз.",
    refresh: "Жаңыртуу",
    loading: "Жүктөлүүдө…",
    CLOSURE: "Объектти жабуу",
    DEMAND: "Өтүнмөнү макулдашуу",
    TRANSFER: "Өткөрүүнү макулдашуу",
    CASE: "Айырма",
    RESOLVED: "Айырма жоюлду",
    SAFETY: "Бузулуу",
    INSPECTION: "Милдеттүү текшерүү",
    RETURN_REQUEST: "Эрте кайтаруу өтүнүчү",
    LATE_RETURN: "Жабдууну кайтаруу",
    COUNT: "Инвентаризация",
    COUNT_ACTIVE: "Инвентаризация жүрүп жатат",
    RESERVE: "Материалдарга өтүнмө",
    INCOMING: "Кабыл алууну күтөт",
    OUTGOING: "Өткөрүлүп жаткан жүк жолдо",
    DISPATCH: "Берилген жүк жолдо",
    ESCALATED: "Директор карап жатат",
    EXPENSE: "Ашыкча чыгым",
    open: "Бөлүмдү ачуу",
  },
};
export function Inbox({
  home = false,
  language,
  nav,
  shell,
}: DirectorConfig & { shell: ShellLabels; home?: boolean }) {
  const [owner, setOwner] = useState("");
  const [initials, setInitials] = useState("");
  const [roles, setRoles] = useState<Role[]>([]);
  const [selected, setSelected] = useState<Role>();
  const h = homeLabels[language];
  const [exceptions, toggle] = useState(false);

  const [answered, notify] = useState(false);
  const [query, setQuery] = useState("");
  const role = selected && roles.includes(selected) ? selected : roles[0];
  const l = copy[language],
    [snapshot, setPage] = useState<InboxPage>(),
    [orgs, setOrgs] = useState<string[]>([]),
    [tenant, setTenant] = useState(""),
    [busy, setBusy] = useState(false);
  const pendingRead = useRef<Mark | null>(null);
  const [feedback, feedbackTo] = useState<Feedback>();
  const [problem, problemTo] = useState<"denied" | "offline" | "failure">();
  const failed = !!problem;
  const page = role ? snapshot : undefined;
  const warehouse = !home && role === "WH";
  const director = page?.director && role === "DIR";
  const queue = !home && director && exceptions;
  const scoped = (path: string) =>
    "/" +
    path +
    (tenant
      ? "?tenant=" +
        encodeURIComponent(tenant) +
        ((path === "home" || path === "inbox" || path === "reports") &&
        role &&
        role !== "DIR"
          ? "&role=" + role
          : "")
      : "");
  const actor = useRef(""),
    active = useRef<AbortController | null>(null);
  function conceal(reason?: "offline" | "denied" | "failure") {
    // Keep the mounted closure editor for an existing local draft only.
    // The feed and navigation require a newly verified session and role.
    setPage((last) =>
      reason === "offline" && !home && last?.closures
        ? { ...last, items: [] }
        : undefined,
    );
    setRoles([]);
    setOrgs([]);
    setInitials("");
    setOwner("");
    problemTo(reason);
    if (reason === "denied") {
      pendingRead.current = null;
      feedbackTo(undefined);
      setQuery("");
    }
  }
  async function refresh(
    org: string,
    item?: Notice | Notice[],
    silent = false,
    requestedRole?: Role,
  ) {
    if (silent && active.current) return;
    if (requestedRole || (org && org !== tenant)) {
      pendingRead.current = null;
      feedbackTo(undefined);
      problemTo(undefined);
    }
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const signal = controller.signal;
    if (problem === "offline" && navigator.onLine) {
      problemTo(undefined);
    }
    if (!silent) {
      setBusy(true);
      if (org !== tenant || requestedRole) {
        conceal();
        setTenant(org);
        setSelected(requestedRole);
      }
    }
    async function update(session: Session, mark?: Notice | Notice[]) {
      if (session.kind === "unavailable") throw new Error();
      if (session.kind !== "authenticated" || !session.actor)
        throw new AuthInterruption("denied");
      if (actor.current && actor.current !== session.actor) {
        clearReports();
        throw new AuthInterruption("denied");
      }
      actor.current = session.actor;
      const ids = [
        ...new Set([
          ...(session.directorTenants ?? []),
          ...(session.storageTenants ?? []),
          ...(session.workScopes ?? []).map((x) => x.tenantId),
        ]),
      ];
      const tenantId =
        org ||
        new URLSearchParams(window.location.search).get("tenant") ||
        ids[0];
      if (!tenantId || !ids.includes(tenantId))
        throw new AuthInterruption("denied");
      const permitted: Role[] = [];
      if (session.directorTenants?.includes(tenantId)) permitted.push("DIR");
      for (const key of ["ENG", "BRG"] as const)
        if (
          session.workScopes?.some(
            (x) => x.role === key && x.tenantId === tenantId,
          )
        )
          permitted.push(key);
      if (session.warehouseTenants?.includes(tenantId)) permitted.push("WH");
      if (!permitted.length) throw new AuthInterruption("denied");
      setTenant(tenantId);
      const requested =
        requestedRole ??
        (org && org !== tenant
          ? undefined
          : (selected ??
            new URLSearchParams(window.location.search).get("role")));
      const chosen = requested
        ? permitted.find((r) => r === requested)
        : permitted[0];
      if (!chosen) throw new AuthInterruption("denied");
      setSelected(chosen);
      selectReportScope(session.actor, tenantId);
      if (!home && (org !== tenant || selected !== chosen)) {
        const url = scopedInbox(tenantId, chosen);
        const keep = !org ? location.hash : "";
        window.history.replaceState(history.state, "", url + keep);
        toggle(false);
        notify(false);
      }
      if (mark) {
        const rows = (Array.isArray(mark) ? mark : [mark]).map(stamp);
        const [first, ...additional] = rows;
        if (!first) throw Error();
        const previous = pendingRead.current;
        const commandKey =
          previous?.tenant === tenantId &&
          JSON.stringify(previous.rows) === JSON.stringify(rows)
            ? previous.key
            : crypto.randomUUID();
        if (chosen === "WH") {
          pendingRead.current = { tenant: tenantId, key: commandKey, rows };
          feedbackTo("checking");
        }
        try {
          const marked = await access.delivery(
            {
              action: "READ",
              viewAs: chosen,
              tenantId,
              ...first,
              ...(additional.length ? { additional } : {}),
              commandKey,
            },
            signal,
          );
          signal.throwIfAborted();
          if (!marked.ok && marked.status !== 403) throw Error();
        } catch (error) {
          signal.throwIfAborted();
          // A lost response does not tell us whether the transaction committed.
          // Reconcile with a fresh scoped list. Never queue an offline write.
          if (
            chosen !== "WH" &&
            !(error instanceof AuthInterruption && error.state === "denied")
          )
            throw error;
        }
      }
      const r = await access.delivery(
        {
          action: "INBOX",
          tenantId,
          ...(home ? { home: chosen } : { viewAs: chosen }),
        },
        signal,
      );
      signal.throwIfAborted();
      if (!r.ok && (r.status === 401 || r.status === 403))
        throw new AuthInterruption("denied");
      if (!r.ok || r.data.action !== "INBOX") throw Error();
      if (r.data.actorId !== session.actor || r.data.tenantId !== tenantId) {
        clearReports();
        throw new AuthInterruption("denied");
      }
      if (home && r.data.home?.role !== chosen) throw Error();
      const pending = pendingRead.current;
      if (chosen === "WH" && pending?.tenant === tenantId) {
        const result = receiptStatus(r.data.items, pending.rows);
        feedbackTo(
          result === "saved" && pending.rows.length > 1 ? "marked" : result,
        );
        if (result !== "pending") pendingRead.current = null;
      } else if (
        !silent &&
        page &&
        chosen === "WH" &&
        org === tenant &&
        !requestedRole
      )
        feedbackTo("refreshed");
      problemTo(undefined);
      setOwner(session.actor);
      setInitials(
        session.displayName
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((x) => Array.from(x)[0])
          .join("")
          .toUpperCase(),
      );
      setOrgs(ids);
      setRoles(permitted);
      setPage(r.data);
    }
    try {
      if (item) {
        // Acknowledgment is a command. Only the read-only path may restart.
        const session = await readSession(signal);
        signal.throwIfAborted();
        await update(session, item);
      } else await readCabinet(signal, update);
    } catch (error) {
      if (!signal.aborted) {
        const denied =
          error instanceof AuthInterruption &&
          (error.state === "denied" || error.state === "expired");
        conceal(denied ? "denied" : !navigator.onLine ? "offline" : "failure");
      }
    } finally {
      if (!signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    void refresh("");
    return () => active.current?.abort();
  }, []);
  useEffect(() => {
    const poll = () => {
      if (problem !== "denied" && !document.hidden && navigator.onLine)
        void refresh(tenant, undefined, true);
    };
    function interrupt() {
      active.current?.abort();
      active.current = null;
      setBusy(false);
      conceal(navigator.onLine ? undefined : "offline");
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) poll();
    }
    const timer = setInterval(poll, 15000);
    window.addEventListener("focus", poll);
    window.addEventListener("pagehide", interrupt);
    window.addEventListener("pageshow", restore);
    window.addEventListener("offline", interrupt);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", poll);
      window.removeEventListener("pagehide", interrupt);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("offline", interrupt);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [tenant, selected, problem]);
  useEffect(() => {
    if (!home && page && location.hash.startsWith("#notice-"))
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ block: "center" });
  }, [home, !!page]);
  return (
    <ApplicationShell
      pending={!page && !failed}
      extraMenu={
        home && role === "DIR" ? (
          <button disabled={busy} onClick={() => void refresh(tenant)}>
            {l.refresh}
          </button>
        ) : null
      }
      labels={shell}
      director={
        director
          ? {
              language,
              nav,
              tenant,
              ...(home
                ? { projectFilter: { value: query, change: setQuery } }
                : {}),
            }
          : undefined
      }
      active={
        queue ? "exceptions" : home || director ? "home" : "notifications"
      }
      roleLabel={
        queue
          ? l.approval
          : home && role && role !== "DIR"
            ? h[role]
            : home || director
              ? h.home
              : l.title
      }
      {...(role && role !== "DIR"
        ? {
            workspace: {
              search: h.findSection,
              empty: h.missing,
              account: nav.account,
            },
          }
        : {})}
      preferences={
        director ? (
          nav.DIR
        ) : role ? (
          <div className={styles.shortcuts}>
            <Link
              prefetch={false}
              aria-label={l.title}
              href={scoped("inbox") + (role === "WH" ? "#quick" : "")}
              data-new={
                (role === "WH" && page?.items.some((n) => !n.read)) || undefined
              }
            >
              <Icon icon={icon_bell} decorative size={20} />
            </Link>
            <Link
              prefetch={false}
              aria-label={
                (role === "ENG" ? powersTitle[language] : nav.account) +
                " " +
                initials
              }
              href={
                profileHref(role, tenant) +
                (home && (role === "BRG" || role === "WH") ? "#quick" : "")
              }
            >
              {initials || nav.account}
            </Link>
          </div>
        ) : undefined
      }
      entries={[
        { key: "home", label: h.home, href: scoped("home") },
        ...(home && role === "DIR"
          ? [
              {
                key: "projects" as const,
                label: h.projects,
                href: "/projects?tenant=" + tenant,
              },
              {
                key: "exceptions" as const,
                label: l.decisions,
                href: "/requests?tenant=" + tenant,
              },
              {
                key: "materials" as const,
                label: h.catalog,
                href: "/catalog?tenant=" + tenant,
              },
              {
                key: "work" as const,
                label: h.work,
                href: workHref(tenant, "work"),
              },
            ]
          : []),
        ...(role && role !== "DIR"
          ? [
              ...workSections(role, tenant, language),
              ...supplySections(role, tenant, language),
              ...operationalSections[role].map(({ key, label, path }) => ({
                key,
                label: h[label],
                href: scoped(path),
              })),
            ]
          : [
              {
                key: "notifications" as const,
                label: l.title,
                href: scoped("inbox"),
              },
            ]),
        { key: "profile", href: accountHref(role, tenant), label: nav.account },
      ]}
    >
      <article
        data-cabinet={problem ?? (page ? "ready" : "loading")}
        data-notices={!home ? role : undefined}
        className={[
          home && page
            ? styles.homePage
            : warehouse && page
              ? work.page
              : s.page,
          director ? styles.directorPage : "",
        ].join(" ")}
      >
        {(!warehouse || !page || roles.length > 1 || orgs.length > 1) && (
          <div className={s.top}>
            {((!home && !warehouse) || !page) && (
              <h1>{queue ? h.exceptions : home ? h.home : l.title}</h1>
            )}
            {roles.length > 1 && (
              <label>
                {h.role}
                <select
                  value={role}
                  disabled={busy}
                  onChange={(e) => {
                    setQuery("");
                    void refresh(
                      tenant,
                      undefined,
                      false,
                      roles.find((x) => x === e.target.value),
                    );
                  }}
                >
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {h[r]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className={s.actions}>
              {orgs.length > 1 && (
                <label>
                  {l.org}
                  <select
                    disabled={busy}
                    value={tenant}
                    onChange={(e) => {
                      setQuery("");
                      setPage(undefined);
                      void refresh(e.target.value);
                    }}
                  >
                    {orgs.map((id, i) => (
                      <option key={id} value={id}>
                        {l.org} {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!((home || warehouse) && page && !failed) && (
                <button disabled={busy} onClick={() => void refresh(tenant)}>
                  {l.refresh}
                </button>
              )}
            </div>
          </div>
        )}
        <div role="status">
          {failed
            ? home && problem
              ? h[problem]
              : problem && (selected === "WH" || problem === "offline")
                ? warehouseLabels[language][problem]
                : l.fail
            : !page
              ? l.loading
              : !home && !warehouse && !page.items.length
                ? l.empty
                : null}
        </div>
        {home && page?.home && role && (
          <Overview
            clear={() => setQuery("")}
            refresh={
              <button disabled={busy} onClick={() => void refresh(tenant)}>
                {l.refresh}
              </button>
            }
            query={query}
            more={shell.more}
            notificationLabels={l}
            language={language}
            role={role}
            key={tenant + role}
            tenant={tenant}
            page={page}
            snapshot={page.home}
            actor={owner}
          />
        )}
        {warehouse && page && (
          <WarehouseFeed
            key={tenant + role}
            page={page}
            language={language}
            labels={l}
            tenant={tenant}
            busy={busy}
            feedback={feedback}
            refresh={() => void refresh(tenant)}
            mark={(items) => void refresh(tenant, items)}
          />
        )}
        {!home &&
          snapshot?.closures &&
          (selected === "ENG" || selected === "WH") && (
            <StaffClosing
              key={"closing-" + snapshot.tenantId + selected}
              projects={snapshot.closures}
              draftOnly={!page}
              tenant={snapshot.tenantId}
              actor={snapshot.actorId}
              language={language}
              role={selected}
              refresh={() => void refresh(tenant)}
            />
          )}
        {!home && answered && (
          <p role="status">{queueLabels[language].answered}</p>
        )}
        {!home && !warehouse && page && role && (
          <NoticeCenter
            exceptions={exceptions}
            toggle={toggle}
            key={tenant + role}
            items={page.items}
            language={language}
            busy={busy}
            tenant={tenant}
            actor={owner}
            role={role}
            mark={(n) => void refresh(tenant, n)}
            done={() => {
              notify(true);
              window.history.replaceState(
                history.state,
                "",
                scopedInbox(tenant, role),
              );
              void refresh(tenant);
            }}
          />
        )}
      </article>
    </ApplicationShell>
  );
}
type Notice = InboxPage["items"][number];
const scopedInbox = (tenant: string, role: Role) =>
  "/inbox?tenant=" + tenant + (role === "DIR" ? "" : "&role=" + role);
function destination(n: Notice, role: Role, tenant: string) {
  const base = "?tenant=" + encodeURIComponent(tenant);
  const request = (group: string) =>
    "/requests" + base + "&source=" + n.caseId + "&group=" + group;
  if (n.kind === "CLOSURE") {
    if (role === "DIR")
      return "/projects" + base + "&project=" + n.caseId + "#closing";
    return "#closing-" + n.caseId;
  }
  if (role === "DIR") {
    if (n.urgent) return "/requests" + base + "#asset-" + n.caseId;
    if (n.kind === "EXPENSE")
      return (
        "/brigades" +
        base +
        (n.projectId ? "&project=" + n.projectId : "") +
        "#consumption"
      );
    if (n.kind === "COUNT") return supplyHref(tenant, "warehouse") + "#counts";
    return request(
      n.kind === "DEMAND"
        ? "REQUEST"
        : n.kind === "TRANSFER"
          ? "TRANSIT"
          : "EXCEPTION",
    );
  }
  if (role === "WH") {
    if (n.kind === "COUNT") return supplyHref(tenant, "inventory");
    if (n.kind === "CASE") return supplyHref(tenant, "quarantine") + "#control";
    return (
      supplyHref(tenant, "equipment") + (n.urgent ? "#inspections" : "#loans")
    );
  }
  if (role === "BRG") return supplyHref(tenant, "tools") + "#own";
  if (n.kind === "DEMAND") return supplyHref(tenant, "materials") + "#requests";
  return (
    "/reports" +
    base +
    "&role=" +
    role +
    "&report=" +
    (n.kind === "CASE" || n.kind === "COUNT" ? "R05" : "R06")
  );
}
function NoticeCenter({
  exceptions,
  toggle,
  items,
  language,
  busy,
  tenant,
  role,
  actor,
  mark,
  done,
}: {
  items: Notice[];
  exceptions: boolean;
  toggle: (value: boolean) => void;
  language: keyof typeof copy;
  busy: boolean;
  tenant: string;
  role: Role;
  actor: string;
  mark: (n: Notice) => void;
  done: () => void;
}) {
  const l = copy[language],
    q = queueLabels[language],
    dir = role === "DIR";
  const [selection, select] = useState(() => location.hash.slice(1));
  const [query, set] = useState(""),
    [filter, limit] = useState(() =>
      location.hash === "#unread" ? "unread" : "all",
    ),
    [count, more] = useState(12);
  const ref = useRef<HTMLHeadingElement>(null);
  function clear() {
    set("");
    limit("all");
    more(12);
  }
  useEffect(() => {
    const open = () => {
      select(location.hash.slice(1));
      clear();
      if (location.hash === "#unread") limit("unread");
    };
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  const title = (n: Notice) =>
    role === "ENG" && n.kind === "DEMAND" ? q.replyNeeded : l[n.kind];
  const visible = items.filter(
    (n) =>
      (!exceptions || n.kind !== "RESOLVED") &&
      (filter === "all" ||
        (filter === "unread" && !n.read) ||
        (filter === "risks" && n.urgent) ||
        (filter === "late" && n.overdue) ||
        (filter === "summaries" && n.kind === "RESOLVED")) &&
      [n.subject, title(n), n.project]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const gone =
    selection.startsWith("notice-") &&
    !items.some((n) => noticeId(n) === selection);
  const current = gone
    ? undefined
    : (visible.find((n) => noticeId(n) === selection) ?? visible[0]);
  const shown = current ? Math.max(count, visible.indexOf(current) + 1) : count;
  const counts = [
    ["unread", items.filter((n) => !n.read).length],
    ["risks", items.filter((n) => n.urgent).length],
    ["late", items.filter((n) => n.overdue).length],
  ] as const;
  const change = (value: string) => {
    limit(value);
    more(12);
  };
  const controls = (
    <div className={styles.noticeNav}>
      {dir && (
        <>
          <button
            type="button"
            className={styles.exceptionFilter}
            aria-pressed={exceptions}
            onClick={() => {
              clear();
              toggle(!exceptions);
            }}
          >
            {homeLabels[language].exceptions}
          </button>
          <Link prefetch={false} href={"/requests?tenant=" + tenant}>
            {l.approval}
          </Link>
        </>
      )}
    </div>
  );
  if (!items.length)
    return (
      <>
        {controls}
        {exceptions && <h2>{l.queue}</h2>}
      </>
    );
  return (
    <section className={styles.events}>
      {controls}
      <div className={styles.metrics}>
        {counts.map(([k, v]) => (
          <button
            key={k}
            data-count={k}
            onClick={() => change(filter === k ? "all" : k)}
            data-selected={filter === k}
          >
            <span>{l[k]}</span>
            <strong>{v}</strong>
          </button>
        ))}
      </div>
      <div className={styles.noticeFilters}>
        <input
          type="search"
          aria-label={l.search}
          placeholder={l.search}
          value={query}
          onChange={(e) => {
            set(e.target.value);
            more(12);
          }}
        />
        <select
          aria-label={l.events}
          value={filter}
          onChange={(e) => change(e.target.value)}
        >
          {(["all", "unread", "risks", "late", "summaries"] as const).map(
            (k) =>
              k === "summaries" && (exceptions || !dir) ? null : (
                <option key={k} value={k}>
                  {l[k]}
                </option>
              ),
          )}
        </select>
        {(!!query || filter !== "all") && (
          <button onClick={clear}>{l.clear}</button>
        )}
      </div>
      <div className={styles.grid}>
        <section>
          <h2 ref={ref} tabIndex={-1}>
            {exceptions ? l.queue : l.events} · {visible.length}
          </h2>
          {!visible.length && <p role="status">{l.nothing}</p>}
          {visible.slice(0, shown).map((n) => (
            <button
              key={noticeId(n)}
              type="button"
              className={styles.event}
              data-event={n.kind}
              data-urgent={n.urgent}
              aria-pressed={current === n}
              onClick={() => {
                select(noticeId(n));
                history.replaceState(history.state, "", "#" + noticeId(n));
                if (matchMedia("(max-width: 767px)").matches)
                  requestAnimationFrame(() =>
                    document.getElementById("notice-detail")?.focus(),
                  );
              }}
            >
              <strong>
                {title(n)}
                {n.overdue ? " · " + l.due : ""}
              </strong>
              <small>{n.subject}</small>
              <span>
                {n.urgent ? l.urgent + " · " : ""}
                {n.read ? l.read : homeLabels[language].unread}
              </span>
            </button>
          ))}
          {shown < visible.length && (
            <button onClick={() => more(shown + 12)}>{l.more}</button>
          )}
        </section>
        {gone && (
          <section role="status">
            <p>{q.requestGone}</p>
            <button
              onClick={() => {
                select("");
                history.replaceState(
                  history.state,
                  "",
                  scopedInbox(tenant, role),
                );
                clear();
              }}
            >
              {l.close}
            </button>
          </section>
        )}
        {current && (
          <section id="notice-detail" tabIndex={-1} aria-live="polite">
            <div
              id={noticeId(current)}
              key={noticeId(current) + current.version}
            >
              <h2>{current.urgent ? l.urgent : title(current)}</h2>
              <div>
                <small>
                  {current.urgent
                    ? title(current)
                    : current.project || l.events}
                  {current.overdue ? " · " + l.due : ""}
                </small>
                <p data-urgent={current.urgent}>{current.subject}</p>
              </div>
              {current.due && (
                <div className={styles.due}>
                  {current.kind === "DEMAND" && role === "ENG"
                    ? q.replyBy
                    : q.due}{" "}
                  · <time dateTime={current.due}>{dateText(current.due)}</time>
                </div>
              )}
              {current.read ? (
                <small>{l.read}</small>
              ) : (
                <button disabled={busy} onClick={() => mark(current)}>
                  {l.mark}
                </button>
              )}
              {role === "ENG" && current.kind === "DEMAND" && (
                <Clarification
                  answer
                  actor={actor}
                  id={current.caseId}
                  version={current.version}
                  tenant={tenant}
                  language={language}
                  done={() => {
                    select("");
                    clear();
                    done();
                  }}
                />
              )}
              {current.kind === "CLOSURE" && role !== "DIR" ? (
                <button
                  type="button"
                  onClick={() => {
                    const hash = destination(current, role, tenant);
                    if (location.hash === hash)
                      window.dispatchEvent(new HashChangeEvent("hashchange"));
                    else location.hash = hash;
                  }}
                >
                  {l.CLOSURE}
                </button>
              ) : (
                <Link
                  prefetch={false}
                  href={destination(current, role, tenant)}
                >
                  {current.urgent ? q.check : l.open}
                </Link>
              )}
              <button
                className={styles.return}
                onClick={() => ref.current?.focus()}
              >
                {l.close}
              </button>
            </div>
          </section>
        )}
      </div>
    </section>
  );
}
