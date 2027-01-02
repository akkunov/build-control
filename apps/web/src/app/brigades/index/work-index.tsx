"use client";
import { AcceptanceWorkspace } from "../acceptance/workspace";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import { icon_bell } from "@build-control/ui/icons";
import {
  ApplicationShell,
  type ShellLabels,
} from "../../../widgets/shell/shell";
import { supplySections } from "../../../widgets/shell/supply-routes";
import { workViews, type WorkView } from "../../../widgets/shell/work-routes";
import type { DirectorConfig } from "../../../widgets/shell/director";
import { workLabels, type Language } from "../../work/labels";
import {
  workSections,
  accountHref,
  profileHref,
  powersTitle,
} from "../../work/sections";
import { Avatar, avatarLinkLabel } from "../../work/controls";
import { useWorkIndex } from "./use-work-index";
import { workModel, type Model } from "./model";
import { WorkList, TeamList } from "./director-lists";
import { SiteList } from "./site-list";
import { TaskList } from "./task-list";
import { CrewList } from "./crew-list";
import s from "../../work/work.module.css";

function Content({ view, m }: { view: WorkView; m: Model }) {
  switch (view) {
    case "work":
      return <WorkList m={m} />;
    case "teams":
      return <TeamList m={m} />;
    case "sites":
      return <SiteList m={m} />;
    case "crews":
      return <CrewList m={m} />;
    case "mine":
    case "jobs":
      return <TaskList m={m} />;
  }
}
export function WorkIndex({
  view,
  tenant,
  language,
  nav,
  shell,
}: {
  view: WorkView;
  tenant: string;
  language: Language;
  nav: DirectorConfig["nav"];
  shell: ShellLabels;
}) {
  const { role, section } = workViews[view];
  const withReviews = "reviews" in workViews[view];
  const [notice, notify] = useState("");
  const { state, retry } = useWorkIndex(role, tenant, withReviews);
  const l = workLabels[language];
  const m = useMemo(
    () => (state.status === "ready" ? workModel(state.data, language) : null),
    [state, language],
  );
  const director = role === "DIR";
  const account = {
    key: "profile" as const,
    label: nav.account,
    href: accountHref(role, m?.data.tenant ?? ""),
  };
  return (
    <ApplicationShell
      labels={shell}
      active={section}
      pending={state.status === "loading"}
      director={
        m && director ? { language, nav, tenant: m.data.tenant } : undefined
      }
      workspace={{
        search: l.searchMenu,
        empty: l.noResults,
        account: nav.account,
      }}
      roleLabel={
        m && !director
          ? role === "BRG"
            ? m.crews.size === 1
              ? Array.from(m.crews.values())[0]
              : m.data.name
            : m.data.name
          : l[view]
      }
      preferences={
        m && !director ? (
          <div className={s.row}>
            <Link href={m.links.inbox} prefetch={false} aria-label={l.notices}>
              <Icon icon={icon_bell} size={20} decorative />
            </Link>
            <Link
              href={profileHref(role, m.data.tenant)}
              prefetch={false}
              aria-label={avatarLinkLabel(
                role === "ENG" ? powersTitle[language] : nav.account,
                m.data.name,
              )}
            >
              <Avatar name={m.data.name} />
            </Link>
          </div>
        ) : null
      }
      entries={
        m
          ? [
              { key: "home", label: l.home, href: m.links.home },
              ...workSections(role, m.data.tenant, language),
              ...supplySections(role, m.data.tenant, language),
              { key: "notifications", label: l.notices, href: m.links.inbox },
              { key: "reports", label: l.reports, href: m.links.reports },
              account,
            ]
          : [account]
      }
    >
      <article
        className={s.page}
        data-work-index={view}
        data-state={state.status}
      >
        {m ? (
          withReviews ? (
            <>
              {notice && <p role="status">{notice}</p>}
              <AcceptanceWorkspace
                m={m}
                view={view}
                saved={(msg) => {
                  notify(msg);
                  retry();
                }}
              />
            </>
          ) : (
            <Content view={view} m={m} />
          )
        ) : (
          <>
            <h1>{l[view]}</h1>
            {state.status === "loading" ? (
              <p role="status">{l.loading}</p>
            ) : (
              state.status !== "ready" && (
                <div className={s.blank}>
                  <p role="alert">{l[state.status]}</p>
                  <button onClick={retry}>{l.retry}</button>
                  <Link href="/home">{l.toHome}</Link>
                </div>
              )
            )}
          </>
        )}
      </article>
    </ApplicationShell>
  );
}
