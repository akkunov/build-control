import { progressWidth } from "../../projects/progress";
import { useState } from "react";
import Link from "next/link";
import {
  Avatar,
  Badge,
  Empty,
  Filters,
  Pager,
  Picker,
  Search,
  Tabs,
} from "../../work/controls";
import { join, matches, ratio } from "../../work/labels";
import { available, extra, waiting, type Model } from "./model";
import type { Plan, Task } from "./use-work-index";
import { Chooser, RowLink } from "./chooser";
import s from "../../work/work.module.css";
import c from "./lists.module.css";

const size = 7;
function useList() {
  const [offset, go] = useState(0);
  const [shown, toggle] = useState(false);
  const defaults = { tab: "", q: "", site: "", crew: "", filter: "" };
  const [values, set] = useState(defaults);
  function change(key: keyof typeof defaults) {
    return (v: string) => {
      set((current) => ({ ...current, [key]: v }));
      go(0);
    };
  }
  return {
    ...values,
    offset,
    go,
    shown,
    change,
    toggle: () => toggle(!shown),
    reset: () => {
      set(defaults);
      go(0);
    },
  };
}
function filterRows<T>(
  rows: T[],
  filters: [string, string, (row: T) => boolean][],
  list: ReturnType<typeof useList>,
) {
  const tabs = filters.map(([key, label, test]) => ({
    key,
    label,
    count: rows.filter(test).length,
  }));
  const filtered = rows.filter(
    filters.find(([key]) => key === list.tab)?.[2] ?? (() => true),
  );
  const page = filtered.slice(list.offset, list.offset + size);
  return {
    page,
    tabs: { tabs, value: list.tab, onChange: list.change("tab") },
    pager: { size, total: filtered.length, offset: list.offset, go: list.go },
  };
}
function WorkRow({ m, p, tasks }: { m: Model; p: Plan; tasks: Task[] }) {
  const { l, sites, links } = m;
  const issue = tasks.find(m.problem),
    review = tasks.find(waiting);
  const selected =
    issue ?? review ?? tasks.find((t) => !t.completed) ?? tasks[0];
  const complete = p.accepted === p.quantity;
  const names = Array.from(new Set(tasks.map((t) => t.crew))).join(", ");
  const expired = !complete && p.deadline < m.today;
  const badge = complete ? (
    <Badge tone="ok">{l.done}</Badge>
  ) : issue || expired ? (
    <Badge tone="error">
      {expired || (issue && issue.deadline < m.today)
        ? l.overdue
        : issue?.defects
          ? l.fix
          : issue?.obstacle
            ? l.obstacle
            : l.answered}
    </Badge>
  ) : review ? (
    <Badge tone="blue">{l.checking}</Badge>
  ) : !tasks.length ? (
    <Badge tone="warn">{l.noCrew}</Badge>
  ) : (
    <Badge tone="blue">{l.active}</Badge>
  );
  return (
    <tr>
      <td>
        <Link
          prefetch={false}
          href={
            selected
              ? links.task(selected, !!review && !issue)
              : links.plans(p.projectId)
          }
        >
          {m.work(p)}
        </Link>
        <small>{join(sites.get(p.projectId), p.zone)}</small>
      </td>
      <td data-label={l.crew}>
        <div>
          {names}
          {available(p) && (
            <div>
              <Link prefetch={false} href={links.assign(p)}>
                {l.assign}
              </Link>
            </div>
          )}
        </div>
      </td>
      <td data-label={l.volume}>
        {ratio(p.accepted.replace(".", ","), p.quantity.replace(".", ","), l)}{" "}
        {p.unit}
        <span className={s.bar} aria-hidden="true">
          <span style={{ width: progressWidth(p.accepted, p.quantity) }} />
        </span>
      </td>
      <td data-label={l.deadline}>
        {p.deadline.split("-").reverse().join(".")}
      </td>
      <td>{badge}</td>
    </tr>
  );
}
export function WorkList({ m }: { m: Model }) {
  const { l, data, sites, crews, links } = m;
  const list = useList();
  const requests = m.tasks.filter(extra);
  const candidates = data.plans
    .map((p) => ({ p, tasks: m.byLine.get(p.id) ?? [] }))
    .filter(
      ({ p, tasks }) =>
        (!list.site || p.projectId === list.site) &&
        (!list.crew || tasks.some((t) => t.crewId === list.crew)) &&
        matches(list.q, m.work(p), sites.get(p.projectId), p.zone) &&
        (!list.filter ||
          (list.filter === "late"
            ? p.deadline < m.today && p.quantity !== p.accepted
            : p.deadline >= m.today)),
    )
    .sort((a, b) => a.p.deadline.localeCompare(b.p.deadline));
  const rows = filterRows(
    candidates,
    [
      ["", l.allWork, () => true],
      ["free", l.needsCrew, ({ p, tasks }) => available(p) && !tasks.length],
      ["review", l.checking, ({ tasks }) => tasks.some(waiting)],
      [
        "problem",
        l.problems,
        ({ p, tasks }) =>
          tasks.some(m.problem) ||
          (p.deadline < m.today && p.quantity !== p.accepted),
      ],
      ["done", l.accepted, ({ p }) => p.quantity === p.accepted],
    ],
    list,
  );
  const plans = Array.from(sites, ([id, name]) => (
    <RowLink title={name} key={id} href={links.plans(id)} />
  ));
  return (
    <>
      <div className={s.header}>
        <h1>{l.work}</h1>
        <div className={s.actions}>
          <Link
            prefetch={false}
            href={links.view("progress")}
            className={s.action}
          >
            {l.progress}
          </Link>
          <Chooser
            l={l}
            title={l.requests}
            label={join(l.requests, String(requests.length))}
          >
            {requests.length ? (
              requests.map((t) => (
                <RowLink
                  key={t.id}
                  href={links.task(t, true)}
                  title={m.work(t)}
                  description={join(t.project, t.crew, t.segment)}
                />
              ))
            ) : (
              <p>{l.empty}</p>
            )}
          </Chooser>
          <Chooser primary title={l.choose} l={l} label={"+ " + l.newWork}>
            {plans.length ? (
              plans
            ) : (
              <RowLink
                href={"/projects?tenant=" + data.tenant}
                title={l.projects}
              />
            )}
          </Chooser>
        </div>
      </div>
      <div className={s.toolbar}>
        <Search
          label={l.workSearch}
          value={list.q}
          onChange={list.change("q")}
        />
        <Picker
          label={l.allSites}
          items={sites}
          value={list.site}
          onChange={list.change("site")}
        />
        <Picker
          label={l.allCrews}
          items={crews}
          value={list.crew}
          onChange={list.change("crew")}
        />
        <Filters l={l} shown={list.shown} toggle={list.toggle} />
      </div>
      {(list.shown || list.filter) && (
        <div className={s.toolbar}>
          <Picker
            label={l.deadline}
            items={[
              ["late", l.due],
              ["future", l.future],
            ]}
            value={list.filter}
            onChange={list.change("filter")}
          />
          <button onClick={list.reset}>{l.reset}</button>
        </div>
      )}
      <Tabs {...rows.tabs} />
      {rows.page.length ? (
        <table className={s.table}>
          <thead>
            <tr>
              {[l.workPlace, l.crew, l.volume, l.deadline, l.status].map(
                (v) => (
                  <th scope="col" key={v}>
                    {v}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.page.map(({ p, tasks }) => (
              <WorkRow key={p.id} {...{ m, p, tasks }} />
            ))}
          </tbody>
        </table>
      ) : (
        <Empty l={l} reset={list.reset}>
          {data.plans.length ? l.noResults : l.empty}
        </Empty>
      )}
      <Pager l={l} {...rows.pager} />
      <div className={c.footer}>
        <Chooser l={l} label={l.types} title={l.choose}>
          {plans.length ? plans : <p>{l.empty}</p>}
        </Chooser>
        <Link href={links.view("teams")} prefetch={false}>
          {l.toCrews}
        </Link>
      </div>
    </>
  );
}

export function TeamList({ m }: { m: Model }) {
  const { l, links, sites, data } = m;
  const list = useList();
  const teams = data.crews
    .map((crew) => {
      const tasks = m.byCrew.get(crew.id) ?? [],
        open = tasks.filter((t) => !t.completed);
      const projects = new Map(tasks.map((t) => [t.projectId, t.project]));
      return {
        crew,
        open,
        projects,
        problem: !crew.enabled || open.some(m.problem),
      };
    })
    .filter(
      ({ crew, projects }) =>
        matches(list.q, crew.label, crew.leader) &&
        (!list.site || projects.has(list.site)) &&
        (!list.filter || String(crew.enabled) === list.filter),
    )
    .sort((a, b) =>
      a.crew.label.localeCompare(b.crew.label, m.language, { numeric: true }),
    );
  const rows = filterRows(
    teams,
    [
      ["", l.all, () => true],
      ["open", l.withJobs, (t) => !!t.open.length],
      ["free", l.withoutJobs, (t) => !t.open.length],
      ["attention", l.attention, (t) => t.problem],
    ],
    list,
  );
  return (
    <>
      <div className={s.header}>
        <h1>{l.teams}</h1>
        <Link
          className={s.primary}
          href={links.board + "#new-crew"}
          prefetch={false}
        >
          + {l.newCrew}
        </Link>
      </div>
      <div className={s.toolbar}>
        <Search
          label={l.crewSearch}
          value={list.q}
          onChange={list.change("q")}
        />
        <Picker
          label={l.allSites}
          items={sites}
          value={list.site}
          onChange={list.change("site")}
        />
        <Filters l={l} shown={list.shown} toggle={list.toggle} />
      </div>
      {(list.shown || list.filter) && (
        <div className={s.toolbar}>
          <Picker
            label={l.roleAccess}
            items={[
              ["true", l.enabled],
              ["false", l.access],
            ]}
            value={list.filter}
            onChange={list.change("filter")}
          />
          <button onClick={list.reset}>{l.reset}</button>
        </div>
      )}
      <Tabs {...rows.tabs} />
      {rows.page.length ? (
        <table className={s.table}>
          <thead>
            <tr>
              {[l.crew, l.leader, l.projects, l.now, l.status].map((v) => (
                <th scope="col" key={v}>
                  {v}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.page.map(({ crew, open, projects, problem }) => (
              <tr key={crew.id}>
                <td>
                  <Link
                    className={c.crewName}
                    prefetch={false}
                    href={links.board + "#crew-" + crew.id}
                  >
                    <Avatar name={crew.label} />
                    {crew.label}
                  </Link>
                </td>
                <td data-label={l.leader}>{crew.leader}</td>
                <td data-label={l.projects}>
                  {projects.size ? (
                    <span title={Array.from(projects.values()).join(", ")}>
                      {Array.from(projects.values())[0]}
                      {projects.size > 1 ? " +" + (projects.size - 1) : ""}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td data-label={l.now}>{join(l.jobs, String(open.length))}</td>
                <td>
                  {!crew.enabled ? (
                    <Badge tone="error">{l.access}</Badge>
                  ) : problem ? (
                    <Badge tone="warn">{l.needsAction}</Badge>
                  ) : open.length ? (
                    <Badge tone="blue">{l.active}</Badge>
                  ) : (
                    <Badge>{l.withoutJobs}</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Empty l={l} reset={list.reset}>
          {data.crews.length ? l.noResults : l.empty}
        </Empty>
      )}
      <Pager l={l} {...rows.pager} />
    </>
  );
}
