"use client";
import { useState } from "react";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import { icon_bell } from "@build-control/ui/icons";
import {
  ApplicationShell,
  type ShellLabels,
} from "../../../widgets/shell/shell";
import type { DirectorConfig } from "../../../widgets/shell/director";
import {
  supplyViews,
  supplySections,
  supplyTitle,
  type SupplyView,
} from "../../../widgets/shell/supply-routes";
import { workLabels, type Language } from "../../work/labels";
import {
  workSections,
  accountHref,
  profileHref,
  powersTitle,
} from "../../work/sections";
import { Avatar, avatarInitials } from "../../work/controls";
import { useSupply } from "./use-supply";
import { Board } from "./board";
import { supplyLabels } from "./labels";
import s from "../../work/work.module.css";

export function SupplyWorkspace({
  view,
  tenant,
  language,
  nav,
  shell,
}: {
  view: SupplyView;
  tenant: string;
  language: Language;
  nav: DirectorConfig["nav"];
  shell: ShellLabels;
}) {
  const { state, retry } = useSupply(view, tenant);
  const l = workLabels[language],
    { role, section } = supplyViews[view],
    d = state.status === "ready" ? state.data : null;
  const [notice, notify] = useState("");
  const [initialPlaces, resumePlaces] = useState(false);
  const account = {
      key: "profile" as const,
      label: nav.account,
      href: accountHref(role, d?.tenantId ?? ""),
    },
    title = supplyTitle(language, view),
    dir = role === "DIR";
  const label =
    role === "WH" && d?.stock?.warehouses.length === 1
      ? d.stock.warehouses[0]?.name
      : d?.name;
  return (
    <ApplicationShell
      labels={shell}
      active={section}
      pending={state.status === "loading"}
      director={d && dir ? { language, nav, tenant: d.tenantId } : undefined}
      workspace={{
        search: l.searchMenu,
        empty: l.noResults,
        account: nav.account,
      }}
      roleLabel={label ?? title}
      preferences={
        d && !dir ? (
          <div className={s.row}>
            <Link
              prefetch={false}
              aria-label={l.notices}
              href={d.inbox + (role === "WH" ? "#quick" : "")}
            >
              <Icon icon={icon_bell} decorative size={20} />
            </Link>
            <Link
              prefetch={false}
              aria-label={[
                role === "ENG" ? powersTitle[language] : nav.account,
                avatarInitials(d.name),
              ]
                .filter(Boolean)
                .join(" · ")}
              href={profileHref(role, d.tenantId)}
            >
              <Avatar name={d.name} />
            </Link>
          </div>
        ) : null
      }
      entries={
        d
          ? [
              { key: "home", label: l.home, href: d.home },
              ...workSections(role, d.tenantId, language),
              ...supplySections(role, d.tenantId, language),
              { key: "notifications", label: l.notices, href: d.inbox },
              { key: "reports", label: l.reports, href: d.reportsUrl },
              account,
            ]
          : [account]
      }
    >
      <article className={s.page} data-supply={view} data-ready={!!d}>
        {d ? (
          <>
            {notice && <p role="status">{notice}</p>}
            <Board
              d={d}
              language={language}
              initialPlaces={initialPlaces}
              refresh={() => {
                notify("");
                resumePlaces(true);
                retry();
              }}
              done={(message?: string) => {
                resumePlaces(false);
                notify(message ?? supplyLabels[language].done);
                retry();
              }}
            />
          </>
        ) : (
          <>
            <h1>{title}</h1>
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
