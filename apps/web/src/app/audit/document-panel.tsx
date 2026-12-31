"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AuditPage } from "@build-control/contracts/audit";
import type { AccessLabels } from "@build-control/i18n/messages";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import { DateLanguage } from "../date-field";
import { downloadSheet } from "../reports/excel";
import { copy, type Language } from "./document-labels";
import { type Context, type View, start, fromUrl, href } from "./model";
import { Journal } from "./journal";
import { Details, ExportView, Filters } from "./screens";
import s from "../access/panel.module.css";
import a from "./documents.module.css";

type Ready = {
  tenant: string;
  actor: string;
  tenants: string[];
  data: AuditPage;
  view: View;
};
type State = Ready | "loading" | "offline" | "forbidden" | "missing" | "error";
export type Delivery = "busy" | "failed" | "ready" | "printed" | "stale";
function failure(e: unknown): State {
  if (!navigator.onLine) return "offline";
  return e instanceof AuthInterruption &&
    (e.state === "denied" || e.state === "expired")
    ? "forbidden"
    : "error";
}

export function AuditPanel({
  language: lang,
  labels,
  shellLabels,
}: {
  language: Language;
  labels: AccessLabels;
  shellLabels: ShellLabels;
}) {
  const l = copy[lang];
  const [state, set] = useState<State>("loading"),
    [delivery, notify] = useState<Delivery>();
  const request = useRef<AbortController | null>(null);
  const position = useRef<{ tenant: string; actor: string; view: View } | null>(
    null,
  );
  const stack = useRef(new Map<string, View>());
  const load = useCallback(
    async (
      tenant: string,
      requested?: View,
      actor?: string,
      format?: "EXCEL" | "PDF",
      expected?: number,
    ) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      const { signal } = controller;
      if (!navigator.onLine) {
        set("offline");
        return;
      }
      if (format) notify("busy");
      else {
        notify(undefined);
        set("loading");
      }
      try {
        const session = await readSession(signal);
        signal.throwIfAborted();
        if (
          session.kind !== "authenticated" ||
          !session.actor ||
          !session.directorTenants?.length ||
          (actor && actor !== session.actor)
        ) {
          set(session.kind === "unavailable" ? "error" : "forbidden");
          return;
        }
        const tenants = session.directorTenants;
        const selected = tenant || tenants[0];
        if (!selected || !tenants.includes(selected)) {
          set("forbidden");
          return;
        }
        const view = requested ?? fromUrl(selected);
        if (!view) {
          set("missing");
          return;
        }
        const current = { actor: session.actor, tenant: selected, view };
        position.current = current;
        const query = { ...view.query, tenantId: selected };
        if (format) {
          delete query.page;
        }
        const result = await access.queryAudit(
          { ...query, ...(format ? { export: format, language: lang } : {}) },
          signal,
        );
        signal.throwIfAborted();
        if (!result.ok) {
          if (result.status === 403 || result.status === 401) set("forbidden");
          else if (result.status === 404) set("missing");
          else if (format) notify("failed");
          else set("error");
          return;
        }
        const data = result.data;
        if (format) {
          if (data.total !== expected || data.asOf !== query.asOf) {
            notify("stale");
            return;
          }
          if (!data.file) {
            notify("failed");
            return;
          }
          downloadSheet(
            "audit-" + data.asOf.slice(0, 10),
            format === "EXCEL" ? "XLSX" : "PDF",
            data.file,
          );
          notify(format === "EXCEL" ? "ready" : "printed");
          return;
        }
        const pinned = { ...view, query: { ...view.query, asOf: data.asOf } };
        position.current = { ...current, view: pinned };
        set({ ...current, tenants, data, view: pinned });
        if (!view.query.search) document.querySelector("main")?.scrollTo(0, 0);
      } catch (e) {
        if (signal.aborted) return;
        const status = failure(e);
        if (format && status === "error") notify("failed");
        else set(status);
      }
    },
    [lang],
  );
  const open = useCallback(() => {
    const saved = stack.current.get(window.history.state?.auditKey);
    void load(
      new URLSearchParams(location.search).get("tenant") ?? "",
      saved,
      position.current?.actor,
    );
  }, [load]);
  useEffect(() => {
    function clear() {
      request.current?.abort();
      set(navigator.onLine ? "loading" : "offline");
    }
    function reload() {
      if (document.hidden) {
        clear();
        return;
      }
      const last = position.current;
      if (last) void load(last.tenant, last.view, last.actor);
      else open();
    }
    open();
    window.addEventListener("popstate", open);
    window.addEventListener("offline", clear);
    window.addEventListener("online", reload);
    document.addEventListener("visibilitychange", reload);
    return () => {
      request.current?.abort();
      window.removeEventListener("popstate", open);
      window.removeEventListener("offline", clear);
      window.removeEventListener("online", reload);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [open, load]);
  const current = typeof state === "string" ? null : state;
  const go: Context["go"] = (query, screen = "log", replace = false) => {
    const previous = position.current;
    if (!previous) return;
    const { actor, tenant } = previous;
    const view = { query, screen };
    const key = crypto.randomUUID();
    const oldKey = history.state?.auditKey ?? crypto.randomUUID();
    stack.current.set(oldKey, previous.view);
    history.replaceState(
      { ...history.state, auditKey: oldKey },
      "",
      href(tenant, previous.view.query),
    );
    stack.current.set(key, view);
    const next = {
      ...history.state,
      auditKey: key,
      auditParent: replace ? history.state?.auditParent : oldKey,
    };
    if (replace) history.replaceState(next, "", href(tenant, query));
    else history.pushState(next, "", href(tenant, query));
    if (current && query === previous.view.query) {
      position.current = { ...previous, view };
      set({ ...current, view });
      notify(undefined);
    } else void load(tenant, view, actor);
  };
  const back = () => {
    if (stack.current.has(history.state?.auditParent)) history.back();
    else reset();
  };
  function reset(tenant = position.current?.tenant ?? "") {
    stack.current.clear();
    history.replaceState(
      { ...history.state, auditKey: null, auditParent: null },
      "",
      tenant ? href(tenant, {}) : "/audit",
    );
    void load(tenant, start, position.current?.actor);
  }
  function refresh() {
    const last = position.current;
    if (!last) {
      open();
      return;
    }
    const query = { ...last.view.query };
    delete query.asOf;
    delete query.page;
    go(query, "log", true);
  }
  function show(ready: Ready) {
    const { tenant, data, view, actor } = ready;
    const ctx = { lang, tenant, data, view, go, back, refresh };
    if (view.screen === "filters" || view.screen === "period")
      return <Filters ctx={ctx} />;
    if (view.screen === "export")
      return (
        <ExportView
          ctx={ctx}
          status={delivery}
          download={(format) =>
            void load(tenant, view, actor, format, data.total)
          }
        />
      );
    if (view.query.entryId && data.events[0])
      return <Details ctx={ctx} event={data.events[0]} />;
    return <Journal ctx={ctx} />;
  }
  return (
    <ApplicationShell
      pending={state === "loading"}
      director={
        current
          ? { language: lang, nav: labels, tenant: current.tenant }
          : undefined
      }
      labels={shellLabels}
      active="audit"
      roleLabel={l.title}
      preferences={null}
      entries={
        current
          ? [
              { key: "audit", label: l.title, href: "/audit" },
              { key: "profile", label: l.account, href: "/login" },
            ]
          : [{ key: "profile", label: l.account, href: "/login" }]
      }
    >
      <DateLanguage.Provider value={lang}>
        <article className={s.page + " " + a.audit} data-audit="documents">
          {current && current.tenants.length > 1 && (
            <label>
              {l.tenant}
              <select
                value={current.tenant}
                onChange={(e) => reset(e.target.value)}
              >
                {current.tenants.map((t) => (
                  <option key={t} value={t}>
                    {t === current.tenant ? current.data.organization : t}
                  </option>
                ))}
              </select>
            </label>
          )}
          {typeof state === "string" ? (
            <div
              className={s.card}
              role={state === "loading" ? "status" : "alert"}
              data-status={state}
            >
              <h1>{l[state]}</h1>
              {state === "forbidden" ? (
                <Link prefetch={false} href="/login">
                  {l.login}
                </Link>
              ) : state === "missing" ? (
                <button onClick={() => reset()}>{l.log}</button>
              ) : (
                state !== "loading" && <button onClick={open}>{l.retry}</button>
              )}
            </div>
          ) : (
            show(state)
          )}
        </article>
      </DateLanguage.Provider>
    </ApplicationShell>
  );
}
