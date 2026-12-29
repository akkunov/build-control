"use client";
import Link from "next/link";
import { displayDate } from "../date-field";

import { useState, useRef, useEffect, useCallback } from "react";
import { Button, Input } from "@build-control/ui";
import {
  actions,
  matrix,
  role,
  type Assignment,
  type Directory,
} from "@build-control/contracts/access";
import type { AccessLabels } from "@build-control/i18n/messages";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import { Editor } from "./editor";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import styles from "./panel.module.css";

export function DirectoryPanel({
  language,
  labels: l,
  shellLabels,
  historyView,
}: {
  language: "ru" | "ky";
  labels: AccessLabels;
  shellLabels: ShellLabels;
  historyView: boolean;
}) {
  const [data, setData] = useState<Directory | null>(null),
    [tenants, setTenants] = useState<string[]>([]),
    [tenant, setTenant] = useState("");
  const [tab, setTab] = useState<"users" | "rights" | "history">(
      historyView ? "history" : "users",
    ),
    [member, setMember] = useState<Directory["members"][number] | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [auditMember, filterHistory] = useState("");
  useEffect(() => {
    if (!historyView) return;
    const sync = () =>
      filterHistory(
        window.location.hash.startsWith("#member-")
          ? window.location.hash.slice(8)
          : "",
      );
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [historyView]);
  const auditCopy =
    language === "ky"
      ? {
          denied: "Кирүү чектелген",
          scope: "Кирүү чөйрөсү",
          records: "Жеткиликтүү жазуулар",
          match: "Табылды",
          request: "Сурам",
          missing:
            "Жазуу жеткиликсиз. Уруксат берилген окуялар гана көрсөтүлөт.",
          back: "Журналга кайтуу",
        }
      : {
          denied: "Доступ ограничен",
          scope: "Область доступа",
          records: "Доступные записи",
          match: "Найдено",
          request: "Запрос",
          missing:
            "Запись недоступна. В журнале видны только разрешённые события.",
          back: "Вернуться к журналу",
        };
  const events =
    data?.history.filter(
      (h) => !auditMember || h.membershipId === auditMember,
    ) ?? [];
  const [status, setStatus] = useState<
    | "loading"
    | "error"
    | "forbidden"
    | "offline"
    | "conflict"
    | "invalid"
    | null
  >("loading");
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState(""),
    [memberStatus, setMemberStatus] = useState("");
  const active = useRef<AbortController | null>(null);
  const selected = useRef("");
  const initializeNotice = useCallback((element: HTMLDetailsElement | null) => {
    if (element) element.open = window.matchMedia("(min-width: 48rem)").matches;
  }, []);
  const load = useCallback(async (preferred: string) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setData(null);
    setMember(null);
    setTenants([]);
    setStatus("loading");
    try {
      const session = await readSession(controller.signal);
      if (controller.signal.aborted) return;
      if (
        session.kind !== "authenticated" ||
        !session.directorTenants?.length
      ) {
        setStatus(session.kind === "unavailable" ? "error" : "forbidden");
        return;
      }
      const list = session.directorTenants;
      const id = list.includes(preferred) ? preferred : list[0]!;
      const res = await access.directory(
        {
          tenantId: id,
        },
        controller.signal,
      );
      if (!res.ok) {
        setStatus(res.status === 401 ? "forbidden" : "error");
        return;
      }
      const directory = res.data;
      while (directory.nextPage !== null) {
        const next = await access.directory(
          {
            tenantId: id,
            page: directory.nextPage,
          },
          controller.signal,
        );
        if (!next.ok) {
          setStatus(next.status === 401 ? "forbidden" : "error");
          return;
        }
        const page = next.data;
        directory.members.push(...page.members);
        directory.assignments.push(...page.assignments);
        directory.resources.push(...page.resources);
        directory.history.push(...page.history);
        directory.nextPage = page.nextPage;
      }
      if (controller.signal.aborted) return;
      selected.current = id;
      setTenants(list);
      setTenant(id);
      setData(directory);
      setStatus(null);
    } catch (e) {
      if (!controller.signal.aborted)
        setStatus(
          !navigator.onLine
            ? "offline"
            : e instanceof AuthInterruption && e.state === "denied"
              ? "forbidden"
              : "error",
        );
    }
  }, []);
  useEffect(() => {
    const refresh = () => {
      void load(
        selected.current ||
          new URLSearchParams(window.location.search).get("tenant") ||
          "",
      );
    };
    const clear = () => {
      active.current?.abort();
      setData(null);
      setMember(null);
      setTenants([]);
      setStatus(navigator.onLine ? "loading" : "offline");
    };
    const visibility = () => {
      if (document.hidden) clear();
      else refresh();
    };
    refresh();
    window.addEventListener("offline", clear);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      active.current?.abort();
      window.removeEventListener("offline", clear);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [load]);
  async function save(command: Assignment) {
    const controller = active.current;
    if (!controller) return;
    try {
      const response = await access.assignment(command, controller.signal);
      if (controller.signal.aborted) return;
      if (response.ok) {
        await load(tenant);
        return;
      }
      if (response.status === 409) {
        setData(null);
        setMember(null);
        setStatus("conflict");
        return;
      }
      if (response.status === 422) {
        setStatus("invalid");
        return;
      }
      if (response.status === 401) {
        setData(null);
        setMember(null);
        setTenants([]);
        setStatus("forbidden");
        return;
      }
      setStatus("error");
    } catch (error) {
      if (!controller.signal.aborted) {
        setData(null);
        setMember(null);
        setTenants([]);
        setStatus(
          !navigator.onLine
            ? "offline"
            : error instanceof AuthInterruption && error.state === "denied"
              ? "forbidden"
              : "error",
        );
      }
    }
  }
  const members = data?.members.filter(
    (m) =>
      (!filter || filter === m.role) &&
      (!memberStatus || memberStatus === (m.active ? "active" : "blocked")) &&
      m.label.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const directory = (
    <article className={styles.page}>
      <small>
        {data && (
          <>
            <Link
              prefetch={false}
              href="/projects"
              style={{ color: "var(--bc-action-link)" }}
            >
              {l.projects}
            </Link>{" "}
            /{" "}
          </>
        )}
        {l.settings} / {l.screen}
      </small>
      <div className={styles.heading}>
        <div>
          <h1>{l.title}</h1>
          <span className={styles.subtitle}>{l.description}</span>
        </div>
        {data && (
          <Button
            onClick={() => {
              setTab("users");
              setMember(null);
              setChoosing(true);
            }}
          >
            {l.grantTitle}
          </Button>
        )}
      </div>
      {data && choosing && (
        <label>
          {l.employee}
          <select
            aria-label={l.employee}
            value=""
            onChange={(e) => {
              const target = data.members.find(
                (m) => m.active && m.id + m.role === e.target.value,
              );
              if (target) {
                setMember(target);
                setChoosing(false);
              }
            }}
          >
            <option value="">—</option>
            {data.members
              .filter((m) => m.active)
              .map((m) => (
                <option key={m.id + m.role} value={m.id + m.role}>
                  {m.label} · {l[m.role]}
                </option>
              ))}
          </select>
        </label>
      )}
      {tenants.length > 1 && (
        <label>
          {l.tenant}
          <select value={tenant} onChange={(e) => void load(e.target.value)}>
            {tenants.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      {status && (
        <div role={status === "loading" ? "status" : "alert"}>
          <p>{l[status]}</p>
          {status !== "loading" && (
            <Button onClick={() => void load(tenant)}>{l.retry}</Button>
          )}{" "}
          {status === "forbidden" && (
            <Link prefetch={false} href="/login">
              {l.login}
            </Link>
          )}
        </div>
      )}
      {data && (
        <>
          <nav aria-label={l.title}>
            {(["users", "rights", "history"] as const).map((t) => (
              <button
                aria-pressed={t === tab}
                key={t}
                onClick={() => {
                  setTab(t);
                  setMember(null);
                }}
              >
                {l[t]}
              </button>
            ))}
          </nav>
          {tab === "users" && (
            <>
              <div className={styles.stats}>
                {[
                  [
                    l.active,
                    new Set(
                      data.members.filter((m) => m.active).map((m) => m.id),
                    ).size,
                  ],
                  [
                    l.blocked,
                    new Set(
                      data.members.filter((m) => !m.active).map((m) => m.id),
                    ).size,
                  ],
                  [l.scope, data.resources.length],
                ].map(([label, count]) => (
                  <div key={label}>
                    <small>{label}</small>
                    <strong>{count}</strong>
                  </div>
                ))}
              </div>
              <details className={styles.notice} ref={initializeNotice}>
                <summary>{l.protection}</summary>
                <p>{l.explanation}</p>
              </details>
              <div className={styles.card}>
                {member ? (
                  <Editor
                    member={member}
                    data={data}
                    tenant={tenant}
                    labels={l}
                    save={save}
                    close={() => setMember(null)}
                  />
                ) : (
                  <>
                    <div className={styles.filters}>
                      <Input
                        label={l.search}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                      <label>
                        {l.role}
                        <select
                          value={filter}
                          onChange={(e) => setFilter(e.target.value)}
                        >
                          <option value="">{l.all}</option>
                          {role.options.map((r) => (
                            <option value={r} key={r}>
                              {l[r]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {l.status}
                        <select
                          value={memberStatus}
                          onChange={(e) => setMemberStatus(e.target.value)}
                        >
                          <option value="">{l.all}</option>
                          <option value="active">{l.active}</option>
                          <option value="blocked">{l.blocked}</option>
                        </select>
                      </label>
                    </div>
                    <div className={styles.result}>
                      <small>
                        {l.found}: {members?.length ?? 0}
                      </small>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setSearch("");
                          setFilter("");
                          setMemberStatus("");
                        }}
                      >
                        {l.reset}
                      </Button>
                    </div>
                    <div className={styles.columns} aria-hidden="true">
                      <span>{l.employee}</span>
                      <span>{l.role}</span>
                      <span>{l.scope}</span>
                      <span>{l.status}</span>
                    </div>
                    {members?.length ? (
                      <ul className={styles.members}>
                        {members.map((m) => (
                          <li key={m.id + m.role}>
                            <b>{m.label}</b>
                            <span>{l[m.role]}</span>
                            <span>
                              {m.role === "DIR"
                                ? l.organizationWide
                                : data.assignments
                                    .filter(
                                      (a) =>
                                        a.active &&
                                        a.membershipId === m.id &&
                                        a.role === m.role,
                                    )
                                    .map(
                                      (a) =>
                                        data.resources.find(
                                          (r) =>
                                            r.id === a.resourceId &&
                                            r.kind === a.kind,
                                        )?.label,
                                    )
                                    .join(", ")}
                            </span>
                            <span
                              className={styles.badge}
                              data-active={m.active}
                            >
                              {m.active ? l.active : l.blocked}
                            </span>
                            <Button
                              variant="secondary"
                              disabled={!m.active}
                              onClick={() => setMember(m)}
                            >
                              {l.open}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>{l.empty}</p>
                    )}
                  </>
                )}
              </div>
            </>
          )}
          {tab === "rights" && (
            <div className={styles.card}>
              <div className={styles.scroll}>
                <table>
                  <caption>{l.rights}</caption>
                  <thead>
                    <tr>
                      <th>{l.action}</th>
                      {role.options.map((r) => (
                        <th key={r}>{l[r]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {actions
                      .filter((a) => a !== "finance")
                      .map((a) => (
                        <tr key={a}>
                          <th scope="row">{l[a]}</th>
                          {matrix[a].map((cell, i) => (
                            <td key={i}>{l[cell]}</td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {tab === "history" && (
            <div className={styles.card}>
              {auditMember && (
                <>
                  <Link
                    prefetch={false}
                    onNavigate={() => filterHistory("")}
                    href="/access?view=history"
                  >
                    {auditCopy.back}
                  </Link>
                </>
              )}
              {events.length ? (
                <ul>
                  {events.map((h, i) => (
                    <li key={i}>
                      <b>
                        <Link
                          prefetch={false}
                          onNavigate={() => filterHistory(h.membershipId)}
                          href={
                            "/access?view=history#member-" +
                            encodeURIComponent(h.membershipId)
                          }
                        >
                          {data.members.find((m) => m.id === h.membershipId)
                            ?.label ?? auditCopy.denied}
                        </Link>
                      </b>
                      <span>
                        {l[h.role]} · {h.active ? l.active : l.inactive}
                      </span>
                      <span>
                        {l.version} {h.version} · {h.reason}
                      </span>
                      {h.policies.length > 0 && (
                        <details>
                          <summary>{l.policyTitle}</summary>
                          {h.policies.map((p, index) => (
                            <p key={index}>
                              {l[p.action]} · {l[p.effect]} ·{" "}
                              {p.subject !== "scope" && (
                                <>
                                  {p.absolute} {p.unit} · {p.percent}%
                                </>
                              )}{" "}
                              · {displayDate(p.from)} — {displayDate(p.until)}
                            </p>
                          ))}
                        </details>
                      )}
                      <time dateTime={h.at}>
                        {new Intl.DateTimeFormat(
                          document.documentElement.lang || "ru-KG",
                          {
                            timeZone: "Asia/Bishkek",
                            dateStyle: "short",
                            timeStyle: "short",
                          },
                        ).format(new Date(h.at))}
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{l.empty}</p>
              )}
            </div>
          )}
        </>
      )}
    </article>
  );
  return (
    <ApplicationShell
      pending={status === "loading"}
      director={data ? { language, nav: l } : undefined}
      labels={shellLabels}
      active={tab === "history" ? "audit" : "settings"}
      roleLabel={
        <>
          <span className={styles.desktopHeading}>
            {l.settings}
            <small>{l.brand}</small>
          </span>
          <span className={styles.mobileHeading}>{l.title}</span>
        </>
      }
      entries={
        data
          ? [
              { key: "settings", label: l.settings, href: "/access" },
              { key: "audit", label: l.history, href: "/access?view=history" },
              { key: "profile", label: l.account, href: "/login" },
            ]
          : [{ key: "profile", label: l.account, href: "/login" }]
      }
      preferences={
        data && (
          <span className={styles.profile}>
            <i aria-hidden="true">{l.DIR.slice(0, 1)}</i>
            {l.DIR}
          </span>
        )
      }
    >
      {tab === "history" && data && auditMember && !events.length ? (
        <article className={styles.page}>
          <h1>{auditCopy.denied}</h1>
          <small>{l.history}</small>
          <div className={styles.stats}>
            <div>
              {auditCopy.request}
              <strong>1</strong>
            </div>
            <div>
              {auditCopy.match}
              <strong>{events.length}</strong>
            </div>
            <div>
              {auditCopy.records}
              <strong>{data.history.length}</strong>
            </div>
          </div>
          <div className={styles.auditGrid}>
            <section className={styles.card}>
              <h2>{auditCopy.scope}</h2>
              <p>
                {auditCopy.records} · {data.history.length}
              </p>
              <p>
                {l.history} · {auditCopy.match} {events.length}
              </p>
            </section>
            <section className={styles.card}>
              <h2>{l.history}</h2>
              <p role="status">{auditCopy.missing}</p>
              <Link
                prefetch={false}
                onNavigate={() => filterHistory("")}
                href="/access?view=history"
              >
                {auditCopy.back}
              </Link>
            </section>
          </div>
        </article>
      ) : (
        directory
      )}
    </ApplicationShell>
  );
}
