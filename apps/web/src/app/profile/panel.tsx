"use client";
import Link from "next/link";
import { useState, useCallback, useRef, useEffect } from "react";
import { Icon } from "@build-control/ui";
import { icon_bell } from "@build-control/ui/icons";
import { ApplicationShell } from "../../widgets/shell/shell";
import { supplySections } from "../../widgets/shell/supply-routes";
import { access, readCabinet, AuthInterruption } from "../login/auth-request";
import { selectReportScope, clearReports } from "../brigades/queue";
import { workSections, accountHref } from "../work/sections";
import { workLabels } from "../work/labels";
import { Avatar, avatarLinkLabel } from "../work/controls";
import {
  model,
  type ResultState,
  type Props,
  type Place,
  type View,
  type Profile,
} from "./model";
import { localDrafts } from "./drafts";
import { labels } from "./labels";
import { Workspace } from "./workspace";
import s from "./profile.module.css";

type State = "loading" | "error" | "offline" | ResultState | Profile;
type Notice = "changed" | "onlineAgain" | "draftDeleted" | "updated";
const initial: Place = { view: "overview" };
export function ProfilePanel(props: Props) {
  const { language, shell, strings } = props,
    l = labels[language],
    w = workLabels[language];
  const [state, set] = useState<State>("loading"),
    [place, show] = useState<Place>(initial),
    [notice, tell] = useState<Notice>(),
    [preference, changeTheme] = useState(props.initial);
  const actor = useRef(""),
    controller = useRef<AbortController | null>(null),
    stack = useRef<Place[]>([]),
    previous = useRef(""),
    locked = useRef(false),
    terminal = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const finish = useCallback((result: ResultState) => {
    terminal.current = true;
    controller.current?.abort();
    stack.current = [];
    previous.current = "";
    actor.current = "";
    if (result === "different" || result === "expired") clearReports();
    show(initial);
    set(result);
  }, []);
  const load = useCallback(
    async (notice?: Notice) => {
      if (locked.current || terminal.current) return;
      controller.current?.abort();
      const next = new AbortController(),
        signal = next.signal;
      controller.current = next;
      set("loading");
      tell(undefined);
      if (!navigator.onLine) {
        set("offline");
        return;
      }
      try {
        await readCabinet(signal, async (user) => {
          if (user.kind === "unavailable") throw Error();
          if (user.kind !== "authenticated" || !user.actor) {
            finish("expired");
            return;
          }
          if (actor.current && user.actor !== actor.current) {
            finish("different");
            return;
          }
          actor.current = user.actor;
          const requested = new URLSearchParams(location.search);
          const scopes = [
            ...(user.workScopes ?? []).filter((m) => m.role === "BRG"),
            ...(user.warehouseTenants ?? []).map((tenantId) => ({
              tenantId,
              role: "WH",
            })),
          ];
          const scope = scopes.find(
            (m) =>
              (!requested.has("tenant") ||
                m.tenantId === requested.get("tenant")) &&
              (!requested.has("role") || m.role === requested.get("role")),
          );
          if (!scope || (scope.role !== "WH" && scope.role !== "BRG")) {
            finish("denied");
            return;
          }
          const { role, tenantId } = scope;
          const result = await access.delivery(
            { action: "PROFILE", tenantId, role },
            signal,
          );
          signal.throwIfAborted();
          if (!result.ok) {
            if (result.status === 401 || result.status === 403) {
              finish(result.status === 401 ? "expired" : "denied");
              return;
            }
            throw Error();
          }
          const p = result.data;
          if (
            p.action !== "PROFILE" ||
            p.tenantId !== tenantId ||
            p.home.role !== role
          )
            throw Error();
          if (p.actorId !== user.actor) {
            finish("different");
            return;
          }
          selectReportScope(p.actorId, tenantId);
          const revision = JSON.stringify([
            role,
            tenantId,
            p.home.resources,
            p.home.tasks.map((t) => [t.id, t.crewId, t.projectId]),
          ]);
          if (previous.current && previous.current !== revision) {
            stack.current = [];
            show(initial);
            tell("changed");
          } else tell(notice);
          previous.current = revision;
          set(p);
        });
      } catch (error) {
        if (signal.aborted) return;
        if (
          error instanceof AuthInterruption &&
          (error.state === "denied" || error.state === "expired")
        )
          finish(error.state);
        else set(navigator.onLine ? "error" : "offline");
      }
    },
    [finish],
  );
  useEffect(() => {
    function hide() {
      if (terminal.current) return;
      if (locked.current) {
        if (!navigator.onLine) finish("unknown");
        return;
      }
      controller.current?.abort();
      set(navigator.onLine ? "loading" : "offline");
    }
    function visible() {
      if (document.hidden) hide();
      else void load();
    }
    function online() {
      if (!document.hidden) void load("onlineAgain");
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) visible();
    }
    if (location.hash === "#quick") show({ view: "quick" });
    visible();
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", restore);
    window.addEventListener("pagehide", hide);
    window.addEventListener("online", online);
    window.addEventListener("offline", hide);
    return () => {
      controller.current?.abort();
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", hide);
    };
  }, [finish, load]);
  const profile = typeof state === "string" ? null : state;
  const active = profile ? place.view : state;
  useEffect(() => {
    const heading = title.current;
    if (!heading) return;
    const main = heading.closest("main");
    if (main) main.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }, [active, place]);
  const go = (view: View, id?: string) => {
    if (locked.current) return;
    if (view === "overview" && location.hash === "#quick")
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
    if (
      view === "overview" ||
      view === "settings" ||
      view === "work" ||
      (view === "security" && profile?.home.role === "WH")
    )
      stack.current = [];
    else stack.current.push(place);
    tell(undefined);
    show(id ? { view, id } : { view });
  };
  const ctx = profile
    ? model(
        props,
        profile,
        place,
        {
          go,
          back: () => {
            if (!locked.current) {
              tell(undefined);
              show(stack.current.pop() ?? initial);
            }
          },
          refresh: () => void load("updated"),
          finish,
          lock: (value) => {
            locked.current = value;
          },
          changeTheme,
          deleted: () => {
            stack.current = stack.current.filter(
              (v) => v.view !== "draft" && v.view !== "drafts",
            );
            show({ view: "drafts" });
            tell("draftDeleted");
          },
        },
        localDrafts(profile),
        preference,
      )
    : null;
  const account = {
    key: "profile" as const,
    label: l.title,
    href: ctx ? accountHref(ctx.role, ctx.tenant) : "/login",
  };
  return (
    <ApplicationShell
      labels={shell}
      pending={state === "loading"}
      active="profile"
      workspace={{
        search: w.searchMenu,
        empty: w.noResults,
        account: ctx ? l.title : l.me,
      }}
      roleLabel={
        ctx?.resources.length ? ctx.assigned : (ctx?.roleName ?? l.title)
      }
      preferences={
        ctx ? (
          <div className={s.actions}>
            <Link
              href={ctx.inbox + (ctx.wh ? "#quick" : "")}
              prefetch={false}
              data-unread={ctx.wh && ctx.profile.unread > 0}
              aria-label={ctx.wh ? w.notices + " · " + ctx.unread : w.notices}
            >
              <Icon icon={icon_bell} size={20} decorative />
            </Link>
            <button
              onClick={() => go("overview")}
              aria-label={avatarLinkLabel(
                l.title + " · " + ctx.profile.name,
                ctx.profile.name,
              )}
            >
              <Avatar name={ctx.profile.name} />
            </button>
          </div>
        ) : null
      }
      entries={
        ctx
          ? [
              { key: "home", href: ctx.home, label: w.home },
              ...workSections(ctx.role, ctx.tenant, language),
              ...supplySections(ctx.role, ctx.tenant, language),
              { key: "notifications", href: ctx.inbox, label: w.notices },
              { key: "reports", href: ctx.reports, label: w.reports },
              account,
            ]
          : [account]
      }
    >
      <article
        className={s.page}
        data-profile-view={typeof state === "string" ? state : place.view}
        data-role={ctx?.role}
        aria-busy={state === "loading"}
      >
        {ctx ? (
          <Workspace
            ctx={ctx}
            heading={title}
            notice={
              notice === "draftDeleted"
                ? w.draftDeleted
                : notice
                  ? l[notice]
                  : null
            }
          />
        ) : (
          typeof state === "string" && (
            <div className={s.status}>
              <h1 ref={title} tabIndex={-1}>
                {l.title}
              </h1>
              <p role="status">
                {state === "passwordChanged"
                  ? strings.passwordChanged
                  : l[state]}
              </p>
              {state === "offline" && <p>{l.offlineHint}</p>}
              {(state === "error" || state === "offline") && (
                <button
                  className={s.primary}
                  onClick={() => void load("updated")}
                >
                  {l.retry}
                </button>
              )}
              {state !== "loading" && state !== "offline" && (
                <Link className={s.button} prefetch={false} href="/login">
                  {l.signIn}
                </Link>
              )}
            </div>
          )
        )}
      </article>
    </ApplicationShell>
  );
}
