"use client";
import { directorLabels } from "../../widgets/shell/director";
import Link from "next/link";
import { useState, useEffect, useRef, useCallback } from "react";
import type { Assignment } from "@build-control/contracts/access";
import type { AccessLabels } from "@build-control/i18n/messages";
import {
  access,
  readCabinet,
  readSession,
  AuthInterruption,
} from "../login/auth-request";
import { clearReports } from "../brigades/queue";
import { DateLanguage } from "../date-field";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import { settingsLabels } from "./labels";
import { sameScope, type Records } from "./access-model";
import { loadRecords } from "./records";
import { Settings } from "./settings";
import s from "./panel.module.css";

export type Change = {
  command: Assignment;
  conflict: boolean;
  wasActive: boolean;
};
type Loaded = {
  actor: string;
  tenant: string;
  tenants: string[];
  data: Records;
  change?: Change;
};
type Status = "loading" | "error" | "forbidden" | "offline";
export type Save = (
  command: Assignment,
) => Promise<"invalid" | "retryCommand" | "unavailable" | void>;
function failed(e: unknown): Status {
  if (!navigator.onLine) return "offline";
  return e instanceof AuthInterruption &&
    (e.state === "denied" || e.state === "expired")
    ? "forbidden"
    : "error";
}

export function DirectoryPanel({
  language,
  labels,
  shellLabels,
  historyView,
}: {
  language: "ru" | "ky";
  labels: AccessLabels;
  shellLabels: ShellLabels;
  historyView: boolean;
}) {
  const l = { ...labels, ...settingsLabels[language] };
  const [state, setState] = useState<Status | Loaded>("loading");
  const active = useRef<AbortController | null>(null),
    actor = useRef(""),
    selected = useRef("");
  const load = useCallback(
    async (preferred: string, previous?: { actor: string; change: Change }) => {
      active.current?.abort();
      const controller = new AbortController();
      active.current = controller;
      const { signal } = controller;
      selected.current = preferred;
      setState("loading");
      try {
        await readCabinet(signal, async (session) => {
          if (
            session.kind === "authenticated" &&
            actor.current &&
            session.actor !== actor.current
          ) {
            clearReports();
            setState("forbidden");
            return;
          }
          if (
            session.kind !== "authenticated" ||
            !session.actor ||
            !session.directorTenants?.length ||
            (previous && session.actor !== previous.actor)
          ) {
            setState(session.kind === "unavailable" ? "error" : "forbidden");
            return;
          }
          actor.current = session.actor;
          const tenants = session.directorTenants,
            tenant = preferred || tenants[0];
          if (!tenant || !tenants.includes(tenant)) {
            setState("forbidden");
            return;
          }
          selected.current = tenant;
          const data = await loadRecords(tenant, signal);
          if (!signal.aborted)
            setState({
              actor: session.actor,
              tenant,
              tenants,
              data,
              ...(previous ? { change: previous.change } : {}),
            });
        });
      } catch (e) {
        if (!signal.aborted) setState(failed(e));
      }
    },
    [],
  );
  useEffect(() => {
    function refresh() {
      if (!document.hidden)
        void load(
          selected.current ||
            new URLSearchParams(window.location.search).get("tenant") ||
            "",
        );
    }
    function clear() {
      active.current?.abort();
      setState(navigator.onLine ? "loading" : "offline");
    }
    function visibility() {
      if (document.hidden) clear();
      else refresh();
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) visibility();
    }
    refresh();
    window.addEventListener("offline", clear);
    window.addEventListener("online", refresh);
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      active.current?.abort();
      window.removeEventListener("offline", clear);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [load]);
  const current = typeof state === "string" ? null : state;
  const save: Save = async (command) => {
    const signal = active.current?.signal;
    if (!current || !signal || command.tenantId !== current.tenant) return;
    try {
      const session = await readSession(signal);
      signal.throwIfAborted();
      if (session.kind === "unavailable") return "retryCommand";
      if (
        session.kind !== "authenticated" ||
        session.actor !== current.actor ||
        !session.directorTenants?.includes(current.tenant)
      ) {
        setState("forbidden");
        return;
      }
      const result = await access.assignment(command, signal);
      if (signal.aborted) return;
      if (result.ok || result.status === 409) {
        await load(current.tenant, {
          actor: current.actor,
          change: {
            command,
            conflict: !result.ok,
            wasActive: current.data.assignments.some(
              (a) => a.active && sameScope(a, command),
            ),
          },
        });
        return;
      }
      if (result.status === 401 || result.status === 403) {
        setState("forbidden");
        return;
      }
      if (result.status === 404) return "unavailable";
      return result.status === 422 ? "invalid" : "retryCommand";
    } catch (e) {
      if (signal.aborted) return;
      const status = failed(e);
      if (status === "error") return "retryCommand";
      setState(status);
    }
  };
  return (
    <ApplicationShell
      pending={state === "loading"}
      director={
        current ? { language, tenant: current.tenant, nav: labels } : undefined
      }
      labels={shellLabels}
      active="settings"
      roleLabel={l.settings}
      preferences={null}
      entries={
        current
          ? [
              { key: "settings", label: l.settings, href: "/access" },
              {
                key: "audit",
                label: directorLabels(language).audit,
                href: "/audit",
              },
              { key: "profile", label: l.account, href: "/login" },
            ]
          : [{ key: "profile", label: l.account, href: "/login" }]
      }
    >
      <DateLanguage.Provider value={language}>
        <article className={s.page} data-settings="">
          {current && current.tenants.length > 1 && (
            <label>
              {l.tenant}
              <select
                value={current.tenant}
                onChange={(e) => {
                  const id = e.target.value;
                  window.history.replaceState(
                    window.history.state,
                    "",
                    "/access?" +
                      (historyView ? "view=history&" : "") +
                      "tenant=" +
                      encodeURIComponent(id),
                  );
                  void load(id);
                }}
              >
                {current.tenants.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          )}
          {typeof state === "string" ? (
            <div
              className={s.card}
              role={state === "loading" ? "status" : "alert"}
            >
              <h1>{l[state]}</h1>
              {state !== "loading" && (
                <button onClick={() => void load(selected.current)}>
                  {l.retry}
                </button>
              )}
              {state === "forbidden" && (
                <Link prefetch={false} href="/login">
                  {l.login}
                </Link>
              )}
            </div>
          ) : (
            <Settings
              key={state.tenant + historyView}
              {...state}
              l={l}
              language={language}
              historyView={historyView}
              save={save}
              reload={() => void load(state.tenant)}
              denied={() => setState("forbidden")}
            />
          )}
        </article>
      </DateLanguage.Provider>
    </ApplicationShell>
  );
}
