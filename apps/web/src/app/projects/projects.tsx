"use client";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Registry } from "./registry";
import { Consolidated } from "./consolidated";
import { FulfillmentJournal } from "./fulfillment";
import w from "../work/work.module.css";
import { useCallback, useEffect, useState, useRef } from "react";
import type { ProjectLabels, AccessLabels } from "@build-control/i18n/messages";
import type { Directory } from "@build-control/contracts/access";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import { Performers } from "./performers";
import { Plans, planLabels } from "./plans";
import { Matrix } from "./matrix";
import { Closure, Closed } from "./closure";
import { closureLabels } from "./closure-labels";
import { History } from "./history";
import { Create, Detail } from "./forms";
import s from "./projects.module.css";
export type Query = Extract<
  Awaited<ReturnType<typeof access.queryProjects>>,
  { ok: true }
>["data"];
export type Project = Query["projects"][number];
export type NodeRow = NonNullable<Query["nodes"]>[number];
type Command = Parameters<typeof access.writeProject>[0];
type WithoutKey<T> = T extends Command
  ? Omit<T, "tenantId" | "commandKey">
  : never;
export type FormProps = {
  l: ProjectLabels;
  people: Directory["members"];
  director: string;
  send: (
    data: WithoutKey<Command>,
    more?: Extract<WithoutKey<Command>, { kind: "ADD_BATCH" }>[],
  ) => void;
  back: () => void;
};
type Data = {
  actor: string;
  tenant: string;
  tenants: string[];
  people: Directory["members"];
  rows: Project[];
  detail?: Query;
};
export function Projects({
  language,
  labels: l,
  shell,
  nav,
}: {
  language: keyof typeof planLabels;
  labels: ProjectLabels;
  shell: ShellLabels;
  nav: Pick<
    AccessLabels,
    "settings" | "account" | "projects" | "DIR" | "forbidden"
  >;
}) {
  const [data, setData] = useState<Data | null>(null);
  const params = useSearchParams();
  const [target, setTarget] = useState(() => ({
    tenant: params.get("tenant") ?? "",
    id: params.get("project") ?? "",
    saved: false,
  }));
  const [reviewing, indicateReview] = useState(false);
  const [showHistory, toggleHistory] = useState<boolean | "plans" | "closure">(
    false,
  );
  useEffect(() => {
    if (
      params.get("project") &&
      ["#closure", "#closing"].includes(window.location.hash)
    ) {
      indicateReview(window.location.hash === "#closing");
      toggleHistory("closure");
    }
    if (params.get("project") && window.location.hash === "#history")
      toggleHistory(true);
    if (params.get("project") && window.location.hash === "#plans")
      toggleHistory("plans");
    if (params.get("project") && window.location.hash === "#matrix")
      setMatrix(true);
  }, [params]);
  const [created, setCreated] = useState("");
  const [matrix, setMatrix] = useState(false);
  const [creating, setCreating] = useState(false);
  const [combined, consolidate] = useState<false | "overview" | "journal">(
    false,
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const denyConsolidation = useCallback(() => {
    consolidate(false);
    setData(null);
    setBusy(false);
    setMessage(nav.forbidden);
  }, [nav.forbidden]);
  const [retry, setRetry] = useState<Command | null>(null);
  const [location, selectLocation] = useState({ block: "", floor: "" });
  const restoreZone = useRef(false);
  useEffect(() => {
    if (data?.detail && restoreZone.current && !busy) {
      restoreZone.current = false;
      document.querySelector<HTMLButtonElement>("[data-zone-add]")?.focus();
    }
  }, [data, busy]);
  const sequence = useRef<Extract<Command, { kind: "ADD_BATCH" }>[]>([]);
  const [progress, report] = useState("");
  const pending = useRef<AbortController | null>(null);
  function go(tenant = "", id = "", saved = false, board = false) {
    consolidate(false);
    report("");
    sequence.current = [];
    setCreated("");
    setMatrix(board);
    setData(null);
    setMessage("");
    setCreating(false);
    toggleHistory(false);
    setBusy(true);
    setRetry(null);
    if (id !== target.id || tenant !== target.tenant)
      selectLocation({ block: "", floor: "" });
    setTarget({ tenant, id, saved });
  }
  useEffect(() => {
    const c = new AbortController(),
      signal = c.signal;
    async function load() {
      const session = await readSession(signal);
      if (signal.aborted) return;
      if (
        session.kind !== "authenticated" ||
        !session.actor ||
        !session.directorTenants?.length
      ) {
        setMessage(session.kind === "unavailable" ? l.error : nav.forbidden);
        return;
      }
      const tenants = session.directorTenants;
      const tenant = target.tenant || tenants[0]!;
      if (!tenants.includes(tenant)) {
        setMessage(nav.forbidden);
        return;
      }
      const people: Directory["members"] = [];
      let page: number | null = 0;
      do {
        const r: Awaited<ReturnType<typeof access.directory>> =
          await access.directory(
            { tenantId: tenant, ...(page ? { page } : {}) },
            signal,
          );
        if (!r.ok) throw Error();
        people.push(
          ...r.data.members.filter((m) => m.role === "ENG" && m.active),
        );
        page = r.data.nextPage;
      } while (page !== null);
      const rows: Project[] = [];
      let after: string | null = null,
        detail: Query | undefined;
      do {
        const r: Awaited<ReturnType<typeof access.queryProjects>> =
          await access.queryProjects(
            {
              tenantId: tenant,
              ...(target.id ? { projectId: target.id } : {}),
              ...(after ? { after } : {}),
            },
            signal,
          );
        if (!r.ok) {
          setMessage(
            [401, 403, 404].includes(r.status) ? nav.forbidden : l.error,
          );
          return;
        }
        rows.push(...r.data.projects);
        if (target.id) detail = r.data;
        after = r.data.next;
      } while (after);
      if (!signal.aborted)
        setData({
          actor: session.actor,
          tenant,
          tenants,
          people,
          rows,
          ...(detail ? { detail } : {}),
        });
    }
    void load()
      .catch((error) => {
        if (!signal.aborted)
          setMessage(
            error instanceof AuthInterruption && error.state === "denied"
              ? nav.forbidden
              : l.error,
          );
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    return () => {
      c.abort();
      pending.current?.abort();
      pending.current = null;
    };
  }, [target, l.error, nav.forbidden]);
  async function write(command: Command) {
    if (pending.current) return;
    const c = new AbortController();
    pending.current = c;
    setBusy(true);
    setMessage("");
    try {
      let result = await access.writeProject(command, c.signal);
      while (result.ok && !c.signal.aborted && sequence.current.length) {
        const next = sequence.current.shift()!;
        command = { ...next, expectedVersion: result.data.version };
        report(
          l.floor +
            " · " +
            (data?.detail?.nodes?.find((x) => x.id === next.parentId)?.label ??
              "") +
            " · " +
            l.saved +
            " " +
            (total.current - sequence.current.length - 1) +
            " / " +
            total.current,
        );
        result = await access.writeProject(command, c.signal);
      }
      if (c.signal.aborted) return;
      if (result.ok) {
        if (command.kind === "CREATE") {
          setCreated(result.data.projectId);
          setRetry(null);
          setBusy(false);
          return;
        }
        restoreZone.current =
          (command.kind === "ADD_NODE" ||
            command.kind === "RENAME_NODE" ||
            command.kind === "REMOVE_NODE") &&
          command.level === "ZONE";
        go(command.tenantId, result.data.projectId, true);
        return;
      }
      if ([401, 403].includes(result.status)) {
        setData(null);
        setRetry(null);
        setMessage(nav.forbidden);
      } else if (result.status >= 500) {
        setMessage(l.error);
        setRetry(command);
      } else {
        setRetry(null);
        setMessage(
          result.error.error === "NODE_IN_USE"
            ? l.used
            : result.status === 422
              ? l.invalid
              : l.conflict,
        );
      }
      setBusy(false);
    } catch (error) {
      if (!c.signal.aborted) {
        if (error instanceof AuthInterruption && error.state === "denied") {
          setData(null);
          setRetry(null);
          setMessage(nav.forbidden);
          setBusy(false);
          return;
        }
        setMessage(l.error);
        setRetry(command);
        setBusy(false);
      }
    } finally {
      if (pending.current === c) pending.current = null;
    }
  }
  const total = useRef(0);
  const props: FormProps = {
    l,
    people: data?.people ?? [],
    director: nav.DIR,
    back: () => go(data?.tenant),
    send: (input, more = []) => {
      if (data && !busy && !retry && !pending.current) {
        sequence.current = more.map((x) => ({
          ...x,
          tenantId: data.tenant,
          commandKey: crypto.randomUUID(),
        }));
        total.current = more.length + 1;
        if (more.length)
          report(l.floor + " · " + l.saved + " 0 / " + total.current);
        void write({
          ...input,
          tenantId: data.tenant,
          commandKey: crypto.randomUUID(),
        });
      }
    },
  };
  const special =
    data?.detail &&
    showHistory !== true &&
    (data.rows[0]?.status === "CLOSED" ||
      (showHistory === "closure" && data.detail.closure));
  const approval =
    !!special &&
    !matrix &&
    showHistory === "closure" &&
    (data?.rows[0]?.status === "CLOSED" ? target.saved : reviewing);
  const listing = !!data && !data.detail && !creating && !matrix && !combined;
  return (
    <ApplicationShell
      pending={busy}
      director={data ? { language, nav, tenant: data.tenant } : undefined}
      labels={shell}
      {...(data && {
        workspace: {
          search: language === "ru" ? "Поиск по меню" : "Менюдан издөө",
          empty: language === "ru" ? "Раздел не найден" : "Бөлүм табылган жок",
          account: nav.account,
        },
      })}
      active={approval ? "exceptions" : "projects"}
      roleLabel={approval ? closureLabels[language].requests : nav.projects}
      preferences={data && nav.DIR}
      entries={
        data
          ? [
              { key: "projects", label: nav.projects, href: "/projects" },
              {
                key: "teams",
                label: language === "ru" ? "Бригады" : "Бригадалар",
                href: "/brigades",
              },
              { key: "settings", label: nav.settings, href: "/access" },
              { key: "profile", label: nav.account, href: "/login" },
            ]
          : [{ key: "profile", label: nav.account, href: "/login" }]
      }
    >
      <article
        className={listing ? w.page : s.page}
        data-work-index={listing ? "projects" : undefined}
        data-projects=""
      >
        {!matrix && !listing && !special && (
          <div className={s.heading}>
            <div>
              <h1>
                {creating
                  ? l.create
                  : (data?.detail?.projects[0]?.name ?? l.title)}
              </h1>
              <small>
                {creating
                  ? l.subtitle
                  : data?.detail
                    ? data.rows[0]?.address
                    : l.intro}
              </small>
            </div>
          </div>
        )}
        {busy && <p role="status">{data ? l.saving : l.wait}</p>}
        {progress && <p role="status">{progress}</p>}
        {message && (
          <div role="alert">
            <span>{message}</span>{" "}
            {!busy && message !== nav.forbidden && message !== l.used && (
              <button
                onClick={() =>
                  retry ? void write(retry) : go(target.tenant, target.id)
                }
              >
                {retry ? l.retry : l.reload}
              </button>
            )}{" "}
            {message === nav.forbidden && (
              <Link prefetch={false} href="/login">
                {nav.account}
              </Link>
            )}
          </div>
        )}
        {data && (
          <fieldset disabled={busy || !!retry || !!progress}>
            {data.tenants.length > 1 && !creating && !data.detail && (
              <label>
                {l.org}
                <select
                  value={data.tenant}
                  onChange={(e) => go(e.target.value)}
                >
                  {data.tenants.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            )}
            {combined === "journal" ? (
              <FulfillmentJournal
                tenantId={data.tenant}
                key={data.tenant}
                language={language}
                lock={setBusy}
                onBack={() => go(data.tenant)}
                onDenied={denyConsolidation}
              />
            ) : combined ? (
              <Consolidated
                tenantId={data.tenant}
                key={data.tenant}
                language={language}
                lock={setBusy}
                onBack={() => go(data.tenant)}
                onDenied={denyConsolidation}
              />
            ) : creating ? (
              <Create
                {...props}
                language={language}
                created={!!created}
                open={(board) => go(data.tenant, created, false, board)}
              />
            ) : data.detail && matrix ? (
              <Matrix
                l={l}
                language={language}
                project={data.rows[0]!}
                tenantId={data.tenant}
                nodes={data.detail.nodes ?? []}
                initial={location.floor}
                back={() => setMatrix(false)}
                reveal={(x) => {
                  selectLocation({ block: x.parentId ?? "", floor: x.id });
                  setMatrix(false);
                  requestAnimationFrame(() => {
                    const el = document.getElementById("node-" + x.id);
                    el?.focus({ preventScroll: true });
                    el?.scrollIntoView({ block: "center" });
                  });
                }}
              />
            ) : data.detail &&
              data.rows[0]?.status === "CLOSED" &&
              showHistory !== true ? (
              <Closed
                project={data.rows[0]}
                detail={data.detail}
                tenant={data.tenant}
                language={language}
                fromReview={window.location.hash === "#closing"}
                success={target.saved && showHistory === "closure"}
                overview={() => toggleHistory(false)}
                history={() => toggleHistory(true)}
                matrix={() => setMatrix(true)}
              />
            ) : data.detail?.closure &&
              showHistory === "closure" &&
              data.rows[0] ? (
              <Closure
                key={data.tenant + target.id}
                tenant={data.tenant}
                actor={data.actor}
                language={language}
                project={data.rows[0]}
                closure={data.detail.closure}
                foreman={
                  data.people.find((x) => x.id === data.rows[0]?.foremanId)
                    ?.label ?? ""
                }
                indicateReview={indicateReview}
                initialReview={reviewing}
                refresh={() => {
                  go(data.tenant, target.id);
                  toggleHistory("closure");
                }}
                closed={() => {
                  go(data.tenant, target.id, true);
                  toggleHistory("closure");
                }}
                navigate={(dest) => {
                  if (dest === "matrix") {
                    setMatrix(true);
                    return;
                  }
                  toggleHistory(
                    dest === "plans" ? "plans" : dest === "history",
                  );
                  if (dest === "zones")
                    requestAnimationFrame(() => {
                      document
                        .querySelector<HTMLButtonElement>("[data-zone-add]")
                        ?.focus();
                    });
                }}
              />
            ) : data.detail ? (
              <>
                <p role="status">
                  {target.saved && !message && !busy ? l.saved : null}
                </p>
                <div className={s.row}>
                  <button
                    aria-pressed={!showHistory}
                    onClick={() => toggleHistory(false)}
                  >
                    {l.info}
                  </button>
                  <button
                    aria-pressed={showHistory === true}
                    onClick={() => toggleHistory(true)}
                  >
                    {l.history}
                  </button>
                  {data.rows[0]?.status !== "CLOSED" && (
                    <button
                      aria-pressed={showHistory === "plans"}
                      onClick={() => toggleHistory("plans")}
                    >
                      {planLabels[language].title}
                    </button>
                  )}
                  {data.detail.closure && (
                    <button
                      data-closure-tab=""
                      onClick={() => {
                        window.history.replaceState(
                          window.history.state,
                          "",
                          "/projects?tenant=" +
                            data.tenant +
                            "&project=" +
                            target.id +
                            "#closure",
                        );
                        indicateReview(false);
                        toggleHistory("closure");
                      }}
                    >
                      {closureLabels[language].title}
                    </button>
                  )}
                </div>
                {showHistory === "plans" ? (
                  <Plans
                    activeProject={data.rows[0]?.status === "ACTIVE"}
                    lock={setBusy}
                    key={data.tenant + target.id}
                    tenantId={data.tenant}
                    projectId={target.id}
                    nodes={data.detail.nodes ?? []}
                    l={planLabels[language]}
                  />
                ) : showHistory ? (
                  <History
                    language={language}
                    l={l}
                    director={nav.DIR}
                    tenantId={data.tenant}
                    projectId={target.id}
                    initial={data.detail.history ?? []}
                    hasMore={!!data.detail.historyMore}
                    onDenied={() => {
                      setData(null);
                      setMessage(nav.forbidden);
                    }}
                  />
                ) : (
                  <>
                    <Detail
                      matrix={() => {
                        setMatrix(true);
                        document
                          .getElementById("shell-content")
                          ?.scrollTo(0, 0);
                      }}
                      busy={busy}
                      retryPending={!!retry}
                      message={message}
                      language={language}
                      location={location}
                      selectLocation={selectLocation}
                      {...props}
                      project={data.rows[0]!}
                      nodes={data.detail.nodes ?? []}
                    />
                    <Performers
                      language={language}
                      tenantId={data.tenant}
                      projectId={target.id}
                    />
                  </>
                )}
              </>
            ) : (
              <Registry
                consolidate={() => consolidate("overview")}
                journal={() => consolidate("journal")}
                create={() => setCreating(true)}
                {...props}
                rows={data.rows}
                language={language}
                open={(id, board = false) => go(data.tenant, id, false, board)}
              />
            )}
          </fieldset>
        )}
      </article>
    </ApplicationShell>
  );
}
