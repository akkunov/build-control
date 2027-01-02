"use client";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import { icon_bell } from "@build-control/ui/icons";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import type { DirectorConfig } from "../../widgets/shell/director";
import { supplySections } from "../../widgets/shell/supply-routes";
import { workLabels } from "../work/labels";
import {
  workSections,
  accountHref,
  profileHref,
  powersTitle,
} from "../work/sections";
import { Avatar, avatarLinkLabel } from "../work/controls";
import { homeLabels } from "../inbox/overview";
import { copy } from "./labels";
import { info, overviewTime } from "./model";
import { useReports } from "./use-reports";
import { DirectorHeader, DirectorOverview } from "./director";
import { Catalog, Guide } from "./catalog";
import { Detail, Filters, ExportView } from "./forms";
import { Results } from "./results";
import s from "../work/work.module.css";
import c from "./reports.module.css";

export function Reports({
  language,
  nav,
  shell,
}: DirectorConfig & { shell: ShellLabels }) {
  const l = copy[language],
    w = workLabels[language],
    h = homeLabels[language];
  const d = useReports(language);
  const { scope, role, tenant, busy, error, data, view, actions: a } = d;
  const dir = role === "DIR";
  const suffix =
    "?tenant=" + encodeURIComponent(tenant) + (dir ? "" : "&role=" + role);
  const m = data?.result ? info(data.result, language) : undefined;
  const time = data?.overview
    ? overviewTime(data.overview.home.asOf, language)
    : (m?.page.localTime.slice(0, 16).replace(" ", " · ") ?? "");
  const account = {
    key: "profile" as const,
    label: nav.account,
    href: accountHref(role, tenant),
  };
  const pending = busy && !d.format;
  return (
    <ApplicationShell
      active="reports"
      labels={shell}
      pending={!scope && busy}
      director={dir ? { language, nav, tenant } : undefined}
      workspace={{
        search: w.searchMenu,
        empty: w.noResults,
        account: nav.account,
      }}
      roleLabel={role === "WH" && m?.warehouses.size === 1 ? m.area : l.title}
      preferences={
        dir ? (
          nav.DIR
        ) : scope ? (
          <div className={s.row}>
            <Link
              prefetch={false}
              aria-label={w.notices}
              href={"/inbox" + suffix + (role === "WH" ? "#quick" : "")}
            >
              <Icon icon={icon_bell} decorative size={20} />
            </Link>
            <Link
              prefetch={false}
              aria-label={avatarLinkLabel(
                role === "ENG" ? powersTitle[language] : nav.account,
                scope.name,
              )}
              href={profileHref(role, tenant)}
            >
              <Avatar name={scope.name} />
            </Link>
          </div>
        ) : null
      }
      entries={
        role
          ? [
              { key: "home", label: w.home, href: "/home" + suffix },
              ...workSections(role, tenant, language),
              ...supplySections(role, tenant, language),
              {
                key: "notifications",
                label: w.notices,
                href: "/inbox" + suffix,
              },
              { key: "reports", label: l.title, href: "/reports" + suffix },
              account,
            ]
          : [account]
      }
    >
      <article
        className={s.page + " " + c.workspace}
        ref={d.section}
        data-reports={role ?? ""}
        data-ready={!!scope && !busy}
        data-view={view}
      >
        {scope && (scope.orgs.length > 1 || scope.roles.length > 1) && (
          <div className={s.row}>
            {scope.orgs.length > 1 && (
              <select
                disabled={busy}
                aria-label={l.company}
                value={tenant}
                onChange={(e) => d.pick(e.target.value)}
              >
                {scope.orgs.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
            {scope.roles.length > 1 && (
              <select
                disabled={busy}
                aria-label={h.role}
                value={role}
                onChange={(e) =>
                  d.pick(
                    tenant,
                    scope.roles.find((x) => x === e.target.value),
                  )
                }
              >
                {scope.roles.map((x) => (
                  <option key={x} value={x}>
                    {h[x]}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        {error && (
          <div className={c.empty}>
            <p role="alert">{error}</p>
            {d.denied ? (
              <Link prefetch={false} href="/login">
                {l.account}
              </Link>
            ) : (
              <button
                onClick={() =>
                  d.format ? void d.download(d.format) : d.retry()
                }
              >
                {w.retry}
              </button>
            )}
          </div>
        )}
        {pending && <p role="status">{l.loading}</p>}
        <div hidden={pending}>
          {dir && (data?.overview || view === "result") && (
            <DirectorHeader
              l={l}
              time={time}
              refresh={() => (m ? a.run(m.query) : d.open())}
              open={d.open}
              {...(m && view === "result"
                ? {
                    code: m.code,
                    ...(m.page.rows.length
                      ? { download: () => a.show("export") }
                      : {}),
                  }
                : {})}
            />
          )}
          {data?.overview && (
            <DirectorOverview
              data={data.overview}
              language={language}
              tenant={tenant}
              catalog={() => a.show("index")}
            />
          )}
          {m && (
            <>
              {view === "index" && <Catalog m={m} a={a} />}
              {view === "result" && (
                <Results m={m} a={a} state={d.state} set={d.set} />
              )}
              {(view === "filters" || d.editing) && (
                <div hidden={view !== "filters"}>
                  <Filters m={m} a={a} />
                </div>
              )}
              {view === "detail" && d.row && <Detail m={m} a={a} row={d.row} />}
              {view === "export" && d.selected && (
                <ExportView
                  m={m}
                  selected={d.selected.page.rows}
                  state={d.state}
                  a={a}
                  progress={d.progress}
                  format={d.format}
                  start={d.download}
                  again={d.clear}
                />
              )}
              {view !== "index" &&
                view !== "detail" &&
                view !== "filters" &&
                view !== "export" &&
                view !== "result" && <Guide m={m} a={a} view={view} />}
            </>
          )}
        </div>
      </article>
    </ApplicationShell>
  );
}
