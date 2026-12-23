"use client";
import { useEffect, useRef, useState } from "react";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import type { DirectorConfig } from "../../widgets/shell/director";
import { access, readSession } from "../login/auth-request";
import styles from "./inbox.module.css";
import s from "../catalog/catalog.module.css";
import { Overview, type Role, homeLabels } from "./overview";
export type InboxPage = Extract<
  Extract<Awaited<ReturnType<typeof access.delivery>>, { ok: true }>["data"],
  { action: "INBOX" }
>;
const copy = {
  ru: {
    title: "Уведомления",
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
    DEMAND: "Согласование заявки",
    TRANSFER: "Согласование передачи",
    CASE: "Расхождение",
    RESOLVED: "Расхождение устранено",
    SAFETY: "Неисправность",
    INSPECTION: "Обязательная проверка",
    LATE_RETURN: "Возврат оборудования",
    COUNT: "Инвентаризация",
    EXPENSE: "Перерасход",
    open: "Открыть раздел",
  },
  ky: {
    title: "Билдирмелер",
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
    DEMAND: "Өтүнмөнү макулдашуу",
    TRANSFER: "Өткөрүүнү макулдашуу",
    CASE: "Айырма",
    RESOLVED: "Айырма жоюлду",
    SAFETY: "Бузулуу",
    INSPECTION: "Милдеттүү текшерүү",
    LATE_RETURN: "Жабдууну кайтаруу",
    COUNT: "Инвентаризация",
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
  const [roles, setRoles] = useState<Role[]>([]);
  const [selected, setSelected] = useState<Role>();
  const h = homeLabels[language];
  const role = selected && roles.includes(selected) ? selected : roles[0];
  const l = copy[language],
    [page, setPage] = useState<InboxPage>(),
    [orgs, setOrgs] = useState<string[]>([]),
    [tenant, setTenant] = useState(""),
    [failed, setFailed] = useState(false),
    [busy, setBusy] = useState(false);
  const actor = useRef(""),
    active = useRef<AbortController | null>(null);
  async function refresh(
    org: string,
    item?: InboxPage["items"][number],
    silent = false,
  ) {
    if (silent && active.current) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const signal = controller.signal;
    if (!silent) {
      setBusy(true);
      if (org !== tenant) {
        setPage(undefined);
        setRoles([]);
        setSelected(undefined);
      }
    }
    try {
      const session = await readSession(signal);
      signal.throwIfAborted();
      if (
        session.kind !== "authenticated" ||
        !session.actor ||
        (actor.current && actor.current !== session.actor)
      )
        throw Error();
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
      if (!tenantId || !ids.includes(tenantId)) throw Error();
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
      if (!permitted.length) throw Error();
      setOrgs(ids);
      setTenant(tenantId);
      if (item) {
        const { caseId, kind, overdue, version } = item;
        const marked = await access.delivery(
          {
            action: "READ",
            tenantId,
            caseId,
            kind,
            overdue,
            version,
            commandKey: crypto.randomUUID(),
          },
          signal,
        );
        if (!marked.ok) throw Error();
      }
      const r = await access.delivery({ action: "INBOX", tenantId }, signal);
      signal.throwIfAborted();
      if (!r.ok || r.data.action !== "INBOX") throw Error();
      setRoles(permitted);
      setPage(r.data);
      setFailed(false);
    } catch {
      if (!signal.aborted) {
        setPage(undefined);
        setFailed(true);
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
      if (!document.hidden) void refresh(tenant, undefined, true);
    };
    const timer = setInterval(poll, 15000);
    window.addEventListener("focus", poll);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [tenant]);
  return (
    <ApplicationShell
      labels={shell}
      director={
        page?.director && (!home || role === "DIR")
          ? { language, nav }
          : undefined
      }
      active={home ? "home" : "notifications"}
      roleLabel={home ? h.home : l.title}
      preferences={page?.director ? nav.DIR : undefined}
      entries={[
        { key: "home", label: h.home, href: "/home" },
        ...(home && role === "DIR"
          ? [
              {
                key: "projects" as const,
                label: h.projects,
                href: "/projects?tenant=" + tenant,
              },
              {
                key: "exceptions" as const,
                label: h.requests,
                href: "/requests?tenant=" + tenant,
              },
            ]
          : []),
        { key: "notifications", label: l.title, href: "/inbox" },
        { key: "profile", href: "/login", label: nav.account },
      ]}
    >
      <article className={s.page}>
        <div className={s.top}>
          <h1>{home && role ? h[role] : l.title}</h1>
          {home && roles.length > 1 && (
            <label>
              {h.role}
              <select
                value={role}
                onChange={(e) =>
                  setSelected(roles.find((x) => x === e.target.value))
                }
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
            <button disabled={busy} onClick={() => void refresh(tenant)}>
              {l.refresh}
            </button>
          </div>
        </div>
        <div role="status">
          {failed
            ? l.fail
            : !page
              ? l.loading
              : !home && !page.items.length
                ? l.empty
                : null}
        </div>
        {home && page && role && (
          <Overview
            language={language}
            role={role}
            key={tenant + role}
            tenant={tenant}
            page={page}
          />
        )}
        {!home &&
          page &&
          (["urgent", "decision", "summary"] as const).map((group) => {
            const rows = page.items.filter(
              (n) =>
                (n.urgent
                  ? "urgent"
                  : n.kind === "RESOLVED"
                    ? "summary"
                    : "decision") === group,
            );
            return rows.length ? (
              <section
                className={[s.card, styles.group].join(" ")}
                data-urgent={group === "urgent"}
                key={group}
              >
                <h2>
                  {l[group]} · {rows.length}
                </h2>
                {rows.map((n) => (
                  <div
                    key={n.kind + n.caseId}
                    className={[s.top, styles.item].join(" ")}
                  >
                    <div>
                      <strong>
                        {l[n.kind]}
                        {n.overdue ? " · " + l.due : ""}
                      </strong>
                      <p>{n.subject}</p>
                    </div>
                    <div className={s.actions}>
                      {n.read ? (
                        <small>{l.read}</small>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() => void refresh(tenant, n)}
                        >
                          {l.mark}
                        </button>
                      )}
                      <a
                        href={
                          n.kind === "EXPENSE"
                            ? "/brigades"
                            : n.kind === "COUNT"
                              ? "/storage"
                              : !page.director
                                ? "/reports"
                                : n.urgent
                                  ? "/catalog"
                                  : "/requests"
                        }
                      >
                        {l.open}
                      </a>
                    </div>
                  </div>
                ))}
              </section>
            ) : null;
          })}
      </article>
    </ApplicationShell>
  );
}
