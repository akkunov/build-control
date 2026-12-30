import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import {
  icon_building_2,
  icon_circle_check,
  icon_clipboard_list,
  icon_chevron_left,
} from "@build-control/ui/icons";
import { Hint, Row, Search } from "../access/parts";
import { Calculator } from "../access/delegation";
import {
  target,
  stamp,
  helpKeys,
  type Context,
  type Project,
  type View,
} from "./model";
import { Actions, ActionDetail } from "./actions";
import { HelpRows } from "./help-rows";
import { History, Rules } from "./history";
import s from "../access/panel.module.css";
import css from "./powers.module.css";

function ProjectList({ ctx, projects }: { ctx: Context; projects: Project[] }) {
  const { l, go, view } = ctx;
  return (
    <div data-sites="" className={s.box + " " + css.sites}>
      {projects.map((p) => (
        <Row
          key={p.id}
          title={p.name}
          icon={icon_building_2}
          detail={
            p.additional
              ? l.extraNote
              : p.acceptDenied
                ? l.noInspect
                : l.directNote
          }
          go={() =>
            go(
              view.screen === "check"
                ? {
                    screen: view.action ? "action" : "actions",
                    projectId: p.id,
                    action: view.action,
                  }
                : { screen: "site", projectId: p.id },
            )
          }
        >
          <span className={s.badge} data-tone={p.additional ? "extra" : "live"}>
            {p.additional ? l.extra : l.lead}
          </span>
        </Row>
      ))}
    </div>
  );
}
function Overview({ ctx }: { ctx: Context }) {
  const { l, data, go, refresh } = ctx;
  const primary = data.projects.filter((p) => !p.additional),
    extra = data.projects.filter((p) => p.additional);
  return (
    <div className={s.split}>
      <div className={css.stack}>
        <section>
          <div className={s.result}>
            <h2>
              {l.personal} · {primary.length}
            </h2>
            <button
              className={s.link}
              onClick={() => go({ screen: "allSites" })}
            >
              {l.allSites}
            </button>
          </div>
          {primary.length ? (
            <ProjectList ctx={ctx} projects={primary} />
          ) : (
            <Hint>{data.projects.length ? l.unassigned : l.emptySites}</Hint>
          )}
        </section>
        {extra.length > 0 && (
          <section>
            <h2>{l.additional}</h2>
            <ProjectList ctx={ctx} projects={extra} />
          </section>
        )}
      </div>
      <div className={css.stack}>
        <section>
          <h2>{l.faq}</h2>
          <HelpRows ctx={ctx} keys={["approvals", "limits", "why"]} />
        </section>
        <section>
          <h2>{l.profile}</h2>
          <HelpRows ctx={ctx} keys={["myAccount", "changes", "contacts"]} />
          <button className={s.link} onClick={refresh}>
            {l.refresh}
          </button>
        </section>
      </div>
    </div>
  );
}
function Choose({ ctx }: { ctx: Context }) {
  const { l, view, data } = ctx;
  const [query, set] = useState("");
  const rows = data.projects.filter((p) =>
    p.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <div className={s.split}>
      <section>
        <h2>{l.pickSite}</h2>
        {(view.screen === "allSites" || data.projects.length > 5) && (
          <Search
            value={query}
            set={set}
            label={l.bySite}
            placeholder={l.bySite}
          />
        )}
        {rows.length ? (
          <ProjectList ctx={ctx} projects={rows} />
        ) : (
          <Hint>{data.projects.length ? l.noActions : l.emptySites}</Hint>
        )}
      </section>
      <section>
        <Hint title={l.noSend}>{l.laterCheck}</Hint>
        <HelpRows ctx={ctx} keys={["allActions", "missingSite"]} />
      </section>
    </div>
  );
}
function Site({ ctx, p }: { ctx: Context; p: Project }) {
  const { l, go, tenant, data } = ctx;
  return (
    <div className={s.split}>
      <section>
        <h2>{l.accessTitle}</h2>
        <div className={s.box}>
          {(
            [
              "assignCrews",
              "acceptWork",
              "confirmUsage",
              "approveDemand",
              "extendReturn",
              "closeProject",
            ] as const
          ).map((a) => (
            <Row
              key={a}
              title={l[a]}
              icon={
                a === "acceptWork" ? icon_circle_check : icon_clipboard_list
              }
              detail={
                a === "acceptWork" && p.acceptDenied
                  ? l.noInspect
                  : p.additional && (a === "acceptWork" || a === "confirmUsage")
                    ? l.mustLead
                    : ""
              }
              go={() => go({ screen: "action", action: a, projectId: p.id })}
            />
          ))}
        </div>
        <Link
          prefetch={false}
          href={target(tenant, p.id, "assignCrews") ?? "/home"}
        >
          {l.openSite}
        </Link>
      </section>
      <section>
        <h2>
          {l.rules}
          {data.version ? " · " + l.version + " " + data.version : ""}
        </h2>
        <Rules ctx={ctx} rules={data.rules} />
        <button onClick={() => go({ screen: "history", projectId: p.id })}>
          {l.changes}
        </button>
        <button onClick={() => go({ screen: "allSites" })}>{l.allSites}</button>
      </section>
    </div>
  );
}
function Help({ ctx }: { ctx: Context }) {
  const { l, go, view, tenant, name, refresh } = ctx;
  const k = view.help ?? "why";
  const texts = {
    approvals: l.technical,
    limits: l.limitText,
    why: l.whyText,
    contacts: l.contactText,
    who: l.roleHelp,
    historyHelp: l.historyText,
    myAccount: l.roleHelp,
  };
  return (
    <div className={s.split}>
      <section>
        {k === "myAccount" && (
          <div className={s.card}>
            <h2>{name}</h2>
            <span>
              {l.role} · {l.ENG}
            </span>
            <small>
              {l.tenant} · {tenant}
            </small>
            <Link prefetch={false} href="/login">
              {l.account}
            </Link>
          </div>
        )}
        <Hint>{texts[k]}</Hint>
        {(k === "limits" || k === "approvals") && (
          <button
            data-primary=""
            onClick={() => go({ screen: "check", action: "approveDemand" })}
          >
            {l.approveDemand}
          </button>
        )}
        {(k === "who" || k === "approvals") && (
          <div className={s.card}>
            <h2>{l.independent}</h2>
            <p>{l.separate}</p>
            <h2>{l.directorWhen}</h2>
            <p>{l.directorHelp}</p>
          </div>
        )}
        {k === "why" && (
          <button data-primary="" onClick={refresh}>
            {l.refresh}
          </button>
        )}
        <HelpRows
          ctx={ctx}
          keys={[
            "allActions",
            "changes",
            ...(k === "contacts"
              ? ["myAccount" as const]
              : ["contacts" as const]),
          ]}
        />
      </section>
      <section>
        {k === "limits" ? (
          <Calculator l={l} showUsage />
        ) : (
          <HelpRows
            ctx={ctx}
            keys={helpKeys.filter(
              (x) => x !== k && x !== "contacts" && x !== "myAccount",
            )}
          />
        )}
      </section>
    </div>
  );
}

export function Workspace({ ctx }: { ctx: Context }) {
  const { l, view, language, name, data, go, back } = ctx;
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.closest("main")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [view]);
  const p = data.projects.find((row) => row.id === view.projectId);
  const { screen, action } = view;
  const headings: Record<View["screen"], string> = {
    projects: l.title,
    allSites: l.allSites,
    actions: view.group ? l[view.group] : p ? l.pickAction : l.available,
    site: p?.name ?? l.project,
    action: action ? l[action] : l.action,
    check: l.checkAction,
    history: l.changeHistory,
    help: l[view.help ?? "why"],
  };
  const subtitle =
    screen === "check"
      ? l.where
      : screen === "history"
        ? l.personalOnly
        : screen === "site"
          ? name + " · " + (p?.additional ? l.extra : l.lead)
          : p
            ? p.name
            : screen === "actions"
              ? l.chooseHint
              : screen === "projects"
                ? name + " · " + stamp(data.at, language) + " · " + l.city
                : "";
  const check =
    screen === "projects" ||
    screen === "site" ||
    screen === "allSites" ||
    screen === "help" ||
    (screen === "actions" && !p);
  return (
    <>
      <div className={s.top}>
        {screen !== "projects" && (
          <button className={s.back} onClick={back}>
            <Icon decorative icon={icon_chevron_left} />
            {l.return}
          </button>
        )}
        <div className={s.head}>
          <div>
            <h1 ref={title} tabIndex={-1}>
              {headings[screen]}
            </h1>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {check && (
            <button
              data-primary=""
              data-check=""
              onClick={() =>
                go(
                  p
                    ? { screen: "actions", projectId: p.id }
                    : { screen: "check" },
                )
              }
            >
              {l.checkAction}
            </button>
          )}
        </div>
      </div>
      {["projects", "actions", "history"].includes(screen) &&
        !view.group &&
        (!p || screen === "history") && (
          <div
            data-tabs=""
            className={css.tabs}
            role="group"
            aria-label={l.title}
          >
            {(["projects", "actions", "history"] as const).map((k) => (
              <button
                key={k}
                data-tab={k}
                aria-pressed={screen === k}
                onClick={() => go({ screen: k })}
              >
                {l[k]}
              </button>
            ))}
          </div>
        )}
      {screen === "projects" && <Overview ctx={ctx} />}
      {(screen === "check" || screen === "allSites") && <Choose ctx={ctx} />}
      {screen === "site" && p && <Site ctx={ctx} p={p} />}
      {screen === "history" && <History ctx={ctx} />}
      {screen === "actions" && <Actions ctx={ctx} />}
      {screen === "action" && action && (
        <ActionDetail ctx={ctx} action={action} />
      )}
      {screen === "help" && <Help ctx={ctx} />}
    </>
  );
}
