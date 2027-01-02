"use client";
import {
  useState,
  useRef,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import Link from "next/link";
import type { PowersResponse } from "@build-control/contracts/access";
import type { AccessLabels } from "@build-control/i18n/messages";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import { supplySections } from "../../widgets/shell/supply-routes";
import { workSections } from "../work/sections";
import { workLabels } from "../work/labels";
import { Avatar, avatarLinkLabel } from "../work/controls";
import { access, readCabinet, AuthInterruption } from "../login/auth-request";
import { clearReports } from "../brigades/queue";
import { copy } from "./labels";
import { request, type View, type Context } from "./model";
import { Workspace } from "./workspace";
import s from "../access/panel.module.css";
import css from "./powers.module.css";

type Status = "loading" | "offline" | "wrongRole" | "error" | "gone";
type Ready = {
  data: PowersResponse;
  tenant: string;
  name: string;
  tenants: string[];
  view: View;
  changed: boolean;
};
const home: View = { screen: "projects" };

export function PowersPanel({
  labels,
  language,
  shellLabels,
  theme,
}: {
  labels: AccessLabels;
  language: Context["language"];
  shellLabels: ShellLabels;
  theme: ReactNode;
}) {
  const l = copy(language, labels),
    w = workLabels[language];
  const [state, set] = useState<Status | Ready>("loading");
  const active = useRef<AbortController | null>(null),
    tenant = useRef(""),
    actor = useRef(""),
    view = useRef<View>(home),
    stack = useRef<View[]>([]);
  const previous = useRef("");
  const load = useCallback(async (v: View) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    if (v !== view.current) previous.current = "";
    view.current = v;
    set("loading");
    try {
      if (!navigator.onLine) {
        set("offline");
        return;
      }
      await readCabinet(signal, async (session) => {
        if (session.kind === "unavailable") throw Error("Session unavailable");
        if (session.kind !== "authenticated" || !session.actor)
          throw new AuthInterruption("denied");
        if (actor.current && session.actor !== actor.current) {
          clearReports();
          throw new AuthInterruption("denied");
        }
        actor.current = session.actor;
        const tenants = (session.workScopes ?? [])
          .filter((m) => m.role === "ENG")
          .map((m) => m.tenantId);
        const id = tenant.current || tenants[0];
        if (!id || !tenants.includes(id)) throw new AuthInterruption("denied");
        tenant.current = id;
        const result = await access.powers(request(v, id), signal);
        signal.throwIfAborted();
        if (!result.ok) {
          if ([401, 403].includes(result.status))
            throw new AuthInterruption("denied");
          if (result.status === 404) {
            set("gone");
            return;
          }
          throw Error("Powers unavailable");
        }
        const data = result.data;
        const revision = JSON.stringify([
          data.version,
          data.documents.map((d) => [d.id, d.version, d.status]),
          data.projects.map((p) => [p.id, p.additional, p.acceptDenied]),
        ]);
        const changed = !!previous.current && revision !== previous.current;
        previous.current = revision;
        set({
          view: v,
          tenant: id,
          name: session.displayName,
          tenants,
          data,
          changed,
        });
      });
    } catch (e) {
      if (signal.aborted) return;
      if (!navigator.onLine) set("offline");
      else if (
        e instanceof AuthInterruption &&
        (e.state === "expired" || e.state === "denied")
      ) {
        stack.current = [];
        previous.current = "";
        view.current = home;
        set("wrongRole");
      } else set("error");
    }
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    tenant.current = params.get("tenant") ?? "";
    const clear = () => {
      active.current?.abort();
      set(navigator.onLine ? "loading" : "offline");
    };
    const refresh = () => {
      if (document.hidden) clear();
      else void load(view.current);
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) refresh();
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("offline", clear);
    window.addEventListener("online", refresh);
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", restore);
    return () => {
      active.current?.abort();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("offline", clear);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", restore);
    };
  }, [load]);
  const ready = typeof state === "string" ? null : state;
  const suffix = "?tenant=" + ready?.tenant + "&role=ENG";
  const account = { key: "profile" as const, label: l.account, href: "/login" };
  const go = (v: View) => {
    if (v.screen === "projects") stack.current = [];
    else stack.current.push(view.current);
    void load(v);
  };
  const refresh = () => void load(view.current);
  return (
    <ApplicationShell
      active="powers"
      labels={shellLabels}
      pending={state === "loading"}
      workspace={{
        search: w.searchMenu,
        empty: w.noResults,
        account: l.account,
      }}
      roleLabel={ready?.name || l.ENG}
      preferences={
        <div className={css.prefs}>
          {theme}
          {ready && (
            <button
              aria-label={avatarLinkLabel(
                l.title + " · " + ready.name,
                ready.name,
              )}
              onClick={() => go(home)}
            >
              <Avatar name={ready.name} />
            </button>
          )}
        </div>
      }
      entries={
        ready
          ? [
              { key: "home", label: w.home, href: "/home" + suffix },
              ...workSections("ENG", ready.tenant, language),
              ...supplySections("ENG", ready.tenant, language),
              {
                key: "notifications",
                label: w.notices,
                href: "/inbox" + suffix,
              },
              { key: "reports", label: w.reports, href: "/reports" + suffix },
              account,
            ]
          : [account]
      }
    >
      <article
        className={s.page + " " + css.page}
        data-powers={ready?.view.screen ?? state}
        aria-busy={state === "loading"}
      >
        {ready && ready.tenants.length > 1 && (
          <label>
            {l.tenant}
            <select
              value={ready.tenant}
              onChange={(e) => {
                tenant.current = e.target.value;
                history.replaceState(
                  history.state,
                  "",
                  "/powers?tenant=" + tenant.current,
                );
                previous.current = "";
                go(home);
              }}
            >
              {ready.tenants.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
        {ready ? (
          <>
            {ready.changed && (
              <p role="status" className={s.warning}>
                {l.changedNow}
              </p>
            )}
            <Workspace
              ctx={{
                l,
                language,
                ...ready,
                go,
                refresh,
                back: () => void load(stack.current.pop() ?? home),
              }}
            />
          </>
        ) : (
          typeof state === "string" && (
            <section className={s.card}>
              <h1>{l.title}</h1>
              <p role="status">{l[state]}</p>
              {state === "offline" && <p>{l.retryNote}</p>}
              {state !== "loading" && state !== "offline" && (
                <button onClick={refresh}>{l.retry}</button>
              )}
              {state === "gone" && (
                <button data-primary="" onClick={() => go(home)}>
                  {l.allSites}
                </button>
              )}
              {state !== "loading" && (
                <Link href="/login" prefetch={false}>
                  {l.myAccount}
                </Link>
              )}
            </section>
          )
        )}
      </article>
    </ApplicationShell>
  );
}
