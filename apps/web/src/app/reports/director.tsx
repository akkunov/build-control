import { useState } from "react";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import {
  icon_building_2,
  icon_chart_column,
  icon_chevron_right,
  icon_circle_alert,
  icon_circle_check,
  icon_clipboard_check,
  icon_download,
  icon_refresh_cw,
  icon_triangle_alert,
} from "@build-control/ui/icons";
import { Search, Picker, Pager } from "../work/controls";
import {
  workLabels,
  matches,
  ratio,
  join,
  type Language,
} from "../work/labels";
import { copy, type Labels } from "./labels";
import { codes, type Code, type Overview } from "./model";
import s from "../work/work.module.css";
import c from "./reports.module.css";

type HeaderProps = {
  l: Labels;
  time: string;
  refresh: () => void;
  open: (code?: Code) => void;
  code?: Code;
  download?: () => void;
};
export function DirectorHeader({
  l,
  time,
  refresh,
  open,
  code,
  download,
}: HeaderProps) {
  return (
    <>
      <div className={c.top}>
        <h1>{l.title}</h1>
        <div>
          <small>
            {l.stamp + " " + time.slice(0, 10)}
            <span> · </span>
            <span>{join(time.slice(-5), l.time)}</span>
          </small>
          <button onClick={refresh} aria-label={l.refresh}>
            <Icon icon={icon_refresh_cw} decorative size={16} />
          </button>
          {download && (
            <button className={s.primary} data-export="" onClick={download}>
              <Icon icon={icon_download} decorative size={16} />
              {l.download}
            </button>
          )}
        </div>
      </div>
      <div className={c.tabs}>
        <button
          data-code="overview"
          aria-pressed={!code}
          onClick={() => open()}
        >
          {l.overview}
        </button>
        {codes.map((k) => (
          <button
            key={k}
            data-code={k}
            aria-pressed={code === k}
            onClick={() => open(k)}
          >
            {l.short[k]}
          </button>
        ))}
      </div>
      <select
        className={c.mobileTab}
        name="report"
        aria-label={l.select}
        value={code ?? ""}
        onChange={(e) => open(codes.find((k) => k === e.target.value))}
      >
        <option value="">{l.overviewFull}</option>
        {codes.map((k) => (
          <option key={k} value={k}>
            {l[k]}
          </option>
        ))}
      </select>
    </>
  );
}
function totals() {
  return { done: 0, total: 0, waiting: 0, defects: 0, decisions: 0 };
}
function bySite({ home, items }: Overview) {
  const rows = home.resources.map((r) => ({ ...r, ...totals() }));
  const index = new Map(rows.map((r) => [r.id, r]));
  const all = totals();
  for (const task of home.tasks) {
    const project = index.get(task.projectId);
    for (const t of [all, project]) {
      if (!t) continue;
      t.total++;
      if (task.completed) t.done++;
      t.defects += task.defects;
      for (const check of task.checks) {
        if (check.kind === "ACCEPT") t.waiting++;
        if (check.kind === "EXTRA") t.decisions++;
      }
    }
  }
  // Match the director's home queue, including decisions without a project.
  for (const n of items) {
    if (n.urgent || n.kind === "RESOLVED") continue;
    all.decisions++;
    const project = n.projectId && index.get(n.projectId);
    if (project) project.decisions++;
  }
  return { rows, all };
}
export function DirectorOverview({
  data,
  language,
  tenant,
  catalog,
}: {
  data: Overview;
  language: Language;
  tenant: string;
  catalog: () => void;
}) {
  const l = copy[language],
    w = workLabels[language];
  const { rows, all } = bySite(data);
  const base = {
    search: "",
    site: "",
    attention: false,
    offset: 0,
    metric: "",
  };
  const [filter, change] = useState(base);
  const { search, site, attention, offset, metric } = filter;
  const visible = rows.filter(
    (p) =>
      (!site || site === p.id) &&
      matches(search, p.name, p.foreman) &&
      (!attention || p.waiting + p.defects + p.decisions > 0) &&
      (metric === "waiting"
        ? p.waiting > 0
        : metric === "defects"
          ? p.defects > 0
          : true),
  );
  const size = 7,
    start = offset < visible.length ? offset : 0;
  const path = "?tenant=" + encodeURIComponent(tenant);
  const cards = [
    [
      icon_circle_check,
      l.done,
      all.total ? ratio(all.done, all.total, w) : l.noTasks,
      "/brigades" + path + "&view=progress",
    ],
    [icon_clipboard_check, l.waiting, all.waiting, "waiting"],
    [icon_triangle_alert, l.open, all.defects, "defects"],
    [icon_circle_alert, l.decide, all.decisions, "/requests" + path],
  ] as const;
  return (
    <div data-report-overview="">
      <div className={c.stats}>
        {cards.map(([icon, title, value, href]) => {
          const content = (
            <>
              <span className={c.tile}>
                <Icon icon={icon} decorative size={20} />
              </span>
              <span>
                <small>{title}</small>
                <strong data-empty={value === l.noTasks}>{value}</strong>
              </span>
              <Icon icon={icon_chevron_right} decorative size={16} />
            </>
          );
          return href.startsWith("/") ? (
            <Link prefetch={false} key={title} href={href}>
              {content}
            </Link>
          ) : (
            <button
              key={title}
              aria-pressed={metric === href}
              onClick={() =>
                change({ ...base, metric: metric === href ? "" : href })
              }
            >
              {content}
            </button>
          );
        })}
      </div>
      <div className={c.section}>
        <h2>{l.active}</h2>
        <button className={s.link} onClick={catalog}>
          <Icon icon={icon_chart_column} decorative size={16} />
          {l.catalog}
        </button>
      </div>
      <div className={c.tools}>
        <Search
          value={search}
          label={l.searchSite}
          onChange={(search) => change({ ...filter, search, offset: 0 })}
        />
        <Picker
          items={rows.map((r) => [r.id, r.name])}
          label={l.allProjects}
          value={site}
          onChange={(site) => change({ ...filter, site, offset: 0 })}
        />
        <button
          aria-pressed={attention}
          onClick={() =>
            change({ ...filter, attention: !attention, metric: "", offset: 0 })
          }
        >
          {l.attention}
        </button>
      </div>
      <div className={c.table}>
        <div className={c.siteHead}>
          <span>{l.project}</span>
          <span>{l.done}</span>
          <span>{l.review}</span>
          <span>{l.defects}</span>
          <span>{l.decisions}</span>
        </div>
        {visible.slice(start, start + size).map((p) => {
          const percent = p.total ? Math.round((100 * p.done) / p.total) : 0;
          return (
            <Link
              prefetch={false}
              href={"/projects" + path + "&project=" + p.id}
              className={c.site}
              key={p.id}
              data-report-site=""
            >
              <span className={c.identity}>
                <span className={c.tile}>
                  <Icon icon={icon_building_2} decorative size={24} />
                </span>
                <span>
                  <b>{p.name}</b>
                  <small>{p.foreman || l.noForeman}</small>
                </span>
              </span>
              <span className={c.track}>
                <small>{l.done}</small>
                {p.total ? (
                  <>
                    <span>
                      {ratio(p.done, p.total, w)}
                      <small>{percent} %</small>
                    </span>
                    <span className={c.bar}>
                      <i style={{ width: percent + "%" }} />
                    </span>
                  </>
                ) : (
                  l.noTasks
                )}
              </span>
              <span data-tone={p.waiting ? "blue" : undefined}>
                <small>{l.review}</small>
                {p.waiting}
              </span>
              <span data-tone={p.defects ? "warn" : undefined}>
                <small>{l.defects}</small>
                {p.defects}
              </span>
              <span data-tone={p.decisions ? "blue" : undefined}>
                <small>{l.decisions}</small>
                {p.decisions}
              </span>
              <Icon icon={icon_chevron_right} decorative size={16} />
            </Link>
          );
        })}
        {!visible.length && (
          <div className={c.empty} role="status">
            {w.noResults}
            <button onClick={() => change(base)}>{w.reset}</button>
          </div>
        )}
      </div>
      <Pager
        size={size}
        total={visible.length}
        offset={start}
        go={(offset) => change({ ...filter, offset })}
        l={w}
      />
    </div>
  );
}
