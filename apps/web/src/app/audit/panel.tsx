"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { useSyncExternalStore } from "react";
import { AuditPanel as DocumentPanel } from "./document-panel";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import { icon_download } from "@build-control/ui/icons";
import type {
  AuditRequest,
  AuditResponse,
} from "@build-control/contracts/access";
import type { AccessLabels } from "@build-control/i18n/messages";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import { downloadSheet } from "../reports/excel";
import { DateLanguage } from "../date-field";
import { Top, Hint } from "../access/parts";
import { labelsFor } from "./labels";
import { FilterForm, Tools, summary, type Filters } from "./filters";
import { Areas, Events, Details, sectionHref } from "./events";
import s from "../access/panel.module.css";
import a from "./audit.module.css";

type View = {
  mode: Exclude<AuditRequest["mode"], "export">;
  event?: string;
  filters: Filters;
  cursors: string[];
  asOf?: string | undefined;
};
const list = (filters: Filters = {}): View => ({
  mode: "page",
  filters,
  cursors: [],
});
type Ready = {
  data: AuditResponse;
  tenant: string;
  tenants: string[];
  view: View;
};
type Status = "loading" | "error" | "forbidden" | "offline" | "missing";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function documentsView() {
  return /^#(?:documents$|(?:entry|history|source)=)/.test(location.hash);
}

export function AuditPanel(props: Parameters<typeof EventPanel>[0]) {
  const documents = useSyncExternalStore(subscribe, documentsView, () => null);
  if (documents === null) return null;
  return documents ? <DocumentPanel {...props} /> : <EventPanel {...props} />;
}

function EventPanel({
  language,
  labels,
  shellLabels,
}: {
  language: "ru" | "ky";
  labels: AccessLabels;
  shellLabels: ShellLabels;
}) {
  const l = labelsFor(language, labels);
  const [state, set] = useState<Status | Ready>("loading");
  const [dialog, show] = useState<"period" | "filters" | "download" | null>(
    null,
  );
  const [exportState, progress] = useState<"loading" | "error" | "done" | null>(
    null,
  );
  const active = useRef<AbortController | null>(null),
    tenant = useRef(""),
    actor = useRef(""),
    stack = useRef<View[]>([]),
    view = useRef<View>(list());
  const load = useCallback(
    async (v: View, format?: "PDF" | "XLSX") => {
      active.current?.abort();
      const controller = new AbortController();
      active.current = controller;
      const { signal } = controller;
      view.current = v;
      if (format) progress("loading");
      else {
        set("loading");
        show(null);
        progress(null);
      }
      try {
        const session = await readSession(signal);
        signal.throwIfAborted();
        if (session.kind === "unavailable")
          throw new Error("Session unavailable");
        if (
          session.kind !== "authenticated" ||
          !session.actor ||
          !session.directorTenants?.length ||
          (actor.current && actor.current !== session.actor)
        )
          throw new AuthInterruption("denied");
        actor.current = session.actor;
        const tenants = session.directorTenants,
          tenantId = tenant.current || tenants[0];
        if (!tenantId || !tenants.includes(tenantId))
          throw new AuthInterruption("denied");
        tenant.current = tenantId;
        const res = await access.journal(
          {
            tenantId,
            ...v.filters,
            asOf: v.asOf,
            mode: format ? "export" : v.mode,
            event: v.event,
            after: format ? undefined : v.cursors.at(-1),
            format,
            language,
          },
          signal,
        );
        signal.throwIfAborted();
        if (!res.ok) {
          if (res.status === 401 || res.status === 403)
            throw new AuthInterruption("denied");
          if (res.status === 404) {
            set("missing");
            return;
          }
          throw new Error("Journal unavailable");
        }
        if (format) {
          if (!res.data.content) throw new Error("Missing file");
          downloadSheet("Audit", format, res.data.content);
          progress("done");
          return;
        }
        const current = { ...v, asOf: res.data.asOf };
        view.current = current;
        set({ data: res.data, tenant: tenantId, tenants, view: current });
      } catch (e) {
        if (signal.aborted) return;
        if (!navigator.onLine) set("offline");
        else if (
          e instanceof AuthInterruption &&
          (e.state === "denied" || e.state === "expired")
        ) {
          set("forbidden");
          stack.current = [];
          view.current = list();
        } else if (format) progress("error");
        else set("error");
      }
    },
    [language],
  );
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    tenant.current = params.get("tenant") ?? "";
    const event = location.hash.match(/^#event-([0-9a-f-]{36})$/i)?.[1];
    view.current = event
      ? { ...list(), mode: "detail", event }
      : list({ query: params.get("q")?.slice(0, 160) });
    function clear() {
      active.current?.abort();
      set(navigator.onLine ? "loading" : "offline");
    }
    function refresh() {
      if (document.hidden) clear();
      else void load(view.current);
    }
    refresh();
    window.addEventListener("offline", clear);
    window.addEventListener("online", refresh);
    window.addEventListener("pagehide", clear);
    function restore(e: PageTransitionEvent) {
      if (e.persisted) refresh();
    }
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active.current?.abort();
      window.removeEventListener("offline", clear);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);
  const current = typeof state === "string" ? null : state;
  function navigate(v: View, remember = false) {
    if (remember) stack.current.push(view.current);
    const hash = v.mode === "detail" ? "#event-" + v.event : "";
    window.history.replaceState(
      window.history.state,
      "",
      "/audit?tenant=" + encodeURIComponent(tenant.current) + hash,
    );
    void load(v);
  }
  function back() {
    navigate(stack.current.pop() ?? list());
  }
  function index(f: Filters = {}) {
    stack.current = [];
    navigate(list(f));
  }
  function screen({ view: v, data, tenant: id, tenants }: Ready) {
    const f = v.filters;
    const open = (event: string) =>
      navigate({ ...list(), event, mode: "detail", asOf: v.asOf }, true);
    if (v.mode === "detail" && data.events[0])
      return (
        <Details
          language={language}
          labels={labels}
          assignment={data.assignment}
          comparisons={data.comparisons ?? []}
          l={l}
          tenant={id}
          e={data.events[0]}
          back={back}
          chain={() => navigate({ ...v, mode: "chain" }, true)}
        />
      );
    if (v.mode === "chain")
      return (
        <>
          <Top title={l.chain} subtitle={l.zone} go={back} back={l.back} />
          <Events l={l} events={data.events} open={open} chain />
        </>
      );
    if (dialog === "filters" || dialog === "period")
      return (
        <FilterForm
          l={l}
          period={dialog === "period"}
          f={f}
          back={() => show(null)}
          apply={index}
        />
      );
    const stamp = l.at + " · " + l.date(data.asOf) + " " + l.time(data.asOf);
    if (dialog === "download")
      return (
        <>
          <Top
            title={l.downloadTitle}
            subtitle={stamp + " · " + l.zone}
            back={l.back}
            go={() => {
              active.current?.abort();
              show(null);
              progress(null);
            }}
          />
          <div className={s.card}>
            <h2>
              {summary(f, l) || l.all} · {data.total}
            </h2>
            <Hint>{l.exportNote}</Hint>
            <div className={s.pair}>
              {(["XLSX", "PDF"] as const).map((format) => (
                <button
                  key={format}
                  data-format={format}
                  disabled={exportState === "loading"}
                  onClick={() => void load(v, format)}
                >
                  {format === "PDF" ? l.pdf : l.excel}
                </button>
              ))}
            </div>
            {exportState && (
              <p role={exportState === "error" ? "alert" : "status"}>
                {l[exportState]}
              </p>
            )}
          </div>
        </>
      );
    const areas = v.mode === "sections",
      first = v.cursors.length * 5;
    return (
      <>
        <div className={s.head} data-heading="">
          <div>
            <h1>{l.audit}</h1>
            <p>
              {areas ? l.by + " · " + l.zone : l.subtitle} ·{" "}
              <a href="#documents">{l.documentsView}</a>
            </p>
          </div>
          {!areas && data.total > 0 && (
            <button
              data-primary=""
              data-download=""
              onClick={() => show("download")}
            >
              <Icon decorative size={16} icon={icon_download} />
              {l.download}
            </button>
          )}
        </div>
        {tenants.length > 1 && (
          <label>
            {l.tenant}
            <select
              value={id}
              onChange={(e) => {
                tenant.current = e.target.value;
                index();
              }}
            >
              {tenants.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
        <div className={s.tabs + " " + a.tabs} data-tabs="">
          <button
            aria-pressed={!areas && !f.deviations}
            onClick={() => index()}
          >
            <span className={a.full}>{l.list}</span>
            <span className={a.short}>{l.short}</span>
          </button>
          <button
            aria-pressed={!!f.deviations}
            onClick={() => index({ deviations: true })}
          >
            {l.deviations}
          </button>
          <button
            aria-pressed={areas}
            onClick={() => {
              stack.current = [];
              navigate({ ...list(), mode: "sections" });
            }}
          >
            {l.by}
          </button>
        </div>
        {areas ? (
          <Areas
            l={l}
            data={data}
            choose={(section) => navigate(list({ section }), true)}
          />
        ) : (
          <div data-results="" className={s.group}>
            <Tools l={l} f={f} apply={index} show={show} />
            {f.deviations && (
              <Hint title={l.journalHint}>
                {l.hint}
                <Link prefetch={false} href={"/requests?tenant=" + id}>
                  {l.sections.approvals}
                </Link>
              </Hint>
            )}
            {data.total ? (
              <>
                <div className={s.result} data-caption="">
                  <h2>
                    {f.section
                      ? l.sections[f.section]
                      : f.deviations
                        ? l.deviations
                        : l.all}
                  </h2>
                  <small>
                    {first + 1}–{first + data.events.length} {l.of} {data.total}
                  </small>
                </div>
                <Events l={l} events={data.events} open={open} />
                {(data.next || first > 0) && (
                  <div className={s.result} data-pager="">
                    <button
                      disabled={!first}
                      onClick={() =>
                        navigate({ ...v, cursors: v.cursors.slice(0, -1) })
                      }
                    >
                      {f.oldest ? l.older : l.newer}
                    </button>
                    <small>
                      {v.cursors.length + 1} {l.of} {Math.ceil(data.total / 5)}
                    </small>
                    <button
                      disabled={!data.next}
                      onClick={() => {
                        if (data.next)
                          navigate({
                            ...v,
                            cursors: [...v.cursors, data.next],
                          });
                      }}
                    >
                      {f.oldest ? l.newer : l.older}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <Hint title={l.emptyTitle}>{l.emptyNote}</Hint>
                <button onClick={() => index()}>{l.reset}</button>
              </>
            )}
            {f.section && (
              <Link prefetch={false} href={sectionHref(f.section, id)}>
                {l.source} · {l.sections[f.section]}
              </Link>
            )}
          </div>
        )}
        <div className={s.result}>
          <small>{stamp}</small>
          <button
            className={s.link}
            onClick={() => navigate({ ...v, asOf: undefined, cursors: [] })}
          >
            {l.refresh}
          </button>
        </div>
      </>
    );
  }
  return (
    <ApplicationShell
      pending={state === "loading"}
      director={
        current ? { language, tenant: current.tenant, nav: labels } : undefined
      }
      labels={shellLabels}
      active="audit"
      roleLabel={l.audit}
      preferences={null}
      entries={[
        { key: "audit", href: "/audit", label: l.audit },
        { key: "profile", href: "/login", label: l.account },
      ]}
    >
      <DateLanguage.Provider value={language}>
        <article className={s.page + " " + a.page} data-audit="">
          {typeof state === "string" ? (
            <div
              className={s.card}
              role={state === "loading" ? "status" : "alert"}
            >
              <h1>{l[state]}</h1>
              {state !== "loading" && (
                <button onClick={() => void load(view.current)}>
                  {l.retry}
                </button>
              )}
              {state === "forbidden" && (
                <Link href="/login" prefetch={false}>
                  {l.login}
                </Link>
              )}
              {state === "missing" && (
                <button onClick={() => index()}>{l.returnList}</button>
              )}
            </div>
          ) : (
            screen(state)
          )}
        </article>
      </DateLanguage.Provider>
    </ApplicationShell>
  );
}
