import { useState } from "react";
import Link from "next/link";
import { Tabs, Empty, Pager } from "../../work/controls";
import { join, matches } from "../../work/labels";
import { columns, Heading, useSearch } from "../index/panels";
import { RowLink, Chooser } from "../index/chooser";
import { quantity, groupBy } from "../index/model";
import { draftIds, type Task } from "../index/use-work-index";
import { inspectHref, submitHref, type Workspace } from "./model";
import { ReviewCard, Volume, ExpenseCard, expenseRows } from "./cards";
import { Sidebar } from "./sidebar";
import s from "../../work/work.module.css";
import c from "../index/lists.module.css";

function ChooseAssignment({ m }: { m: Workspace }) {
  const { l, copy: w } = m;
  const [q, search] = useState("");
  const rows = m.ready.filter((t) =>
    matches(q, m.work(t), t.project, t.segment, t.zone, t.id),
  );
  return (
    <Chooser l={l} label={l.submit} title={l.pickTask} primary>
      {m.ready.length ? (
        <>
          <label className={s.search}>
            <input
              type="search"
              aria-label={l.mySearch}
              placeholder={l.mySearch}
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {rows.map((t) => (
            <RowLink
              key={t.id}
              title={m.work(t)}
              description={join(t.project, t.zone, t.segment)}
              href={submitHref(t)}
            />
          ))}
          {!rows.length && <p>{l.noResults}</p>}
        </>
      ) : (
        <>
          <p>{w.noneReady}</p>
          <RowLink href={m.links.view("mine")} title={l.mine} />
        </>
      )}
    </Chooser>
  );
}
export function Queue({ m, initial }: { m: Workspace; initial: string }) {
  const { l, mine, copy: w } = m;
  const [localDrafts] = useState(() =>
    mine ? draftIds(m.data.actor, m.data.tenant, m.tasks) : m.data.drafts,
  );
  const [tab, select] = useState(initial);
  const [sites, group] = useState(false);
  const f = useSearch(m, mine ? w.crewSearch : w.reviewSearch);
  function switchTab(value: string) {
    select(value);
    f.reset();
    group(false);
  }
  const inScope = (t: Task) =>
    (!f.site || t.projectId === f.site) && (!f.crew || t.crewId === f.crew);
  const match = (t: Task, ...parts: (string | null | undefined)[]) =>
    inScope(t) &&
    matches(
      f.q,
      m.work(t),
      t.project,
      t.segment,
      t.crew,
      t.zone,
      t.id,
      ...parts,
    );
  const expenses = expenseRows(m.tasks);
  const issues = tab === "issues",
    history = tab === "history",
    drafts = tab === "drafts",
    waiting = tab === "queue";
  const list = issues ? m.issues : history ? m.history : m.pending;
  const reports = drafts
    ? []
    : list.filter((r) =>
        match(
          r.task,
          r.author,
          r.comment,
          r.decision?.reason,
          r.decision?.segment,
          r.decision?.reviewer,
        ),
      );
  const stored = drafts
    ? m.tasks.filter((t) => localDrafts.has(t.id) && match(t))
    : [];
  const separate =
    waiting && mine
      ? expenses.filter(({ t, check }) => match(t, check.name))
      : [];
  const all =
    sites || history
      ? Array.from(groupBy(reports, (r) => r.task.projectId).values()).flat()
      : reports;
  const pager = f.page(all.length + stored.length + separate.length, 5),
    end = pager.offset + pager.size;
  const visible = all.slice(pager.offset, end);
  const costs = separate.slice(
    Math.max(0, pager.offset - all.length),
    Math.max(0, end - all.length),
  );
  const first = m.pending[0],
    focus = visible[0];
  const count = m.pending.length + expenses.length;
  return (
    <>
      <Heading
        title={drafts ? l.drafts : mine ? l.submissions : l.acceptance}
        subtitle={
          mine
            ? join(
                m.crews.size === 1
                  ? Array.from(m.crews.values())[0]
                  : m.data.name,
                m.stamp,
              )
            : join(m.stamp, l.checking + " · " + m.pending.length)
        }
        action={
          mine ? (
            <ChooseAssignment m={m} />
          ) : first ? (
            <a className={s.primary} href={inspectHref(first)}>
              {l.check + " " + quantity(first.quantity, first.task.unit)}
            </a>
          ) : (
            <Link className={s.action} href={m.links.view("jobs")}>
              {l.jobs}
            </Link>
          )
        }
      />
      <div className={c.tabs}>
        <Tabs
          compact
          value={tab}
          onChange={switchTab}
          tabs={[
            {
              key: "queue",
              label: mine ? join(l.checking, String(count)) : l.check,
            },
            {
              key: "issues",
              label: mine
                ? join(l.defects, String(m.issues.length))
                : l.defects,
            },
            { key: "history", label: w.history },
            ...(drafts ? [{ key: "drafts", label: l.drafts }] : []),
          ]}
        />
      </div>
      {columns(
        <>
          {f.controls}
          {waiting && visible.length > 0 && (
            <div className={s.spread}>
              <h2>
                {mine
                  ? w.atForeman
                  : sites
                    ? l.bySite
                    : m.localDay(visible[0]!.at) === m.today
                      ? l.today
                      : w.awaiting}
              </h2>
              {!mine && (
                <button
                  className={s.link}
                  onClick={() => group(!sites)}
                  data-group-sites=""
                >
                  {sites ? w.byDate : l.bySite}
                </button>
              )}
            </div>
          )}
          {issues && visible.length > 0 && <h2>{l.defects}</h2>}
          {visible.map((r, i) => (
            <section className={c.list} key={r.id}>
              {(history || sites) &&
                r.task.projectId !== visible[i - 1]?.task.projectId && (
                  <h2>{r.task.project}</h2>
                )}
              <ReviewCard r={r} m={m} issue={issues} />
            </section>
          ))}
          {costs.length > 0 && <h2>{w.expense}</h2>}
          {costs.map((item) => (
            <ExpenseCard key={item.check.id} item={item} m={m} />
          ))}
          {stored.slice(pager.offset, end).map((t) => (
            <RowLink
              key={t.id}
              title={m.work(t)}
              href={submitHref(t)}
              description={join(t.project, t.segment)}
            />
          ))}
          {!pager.total && (
            <Empty l={l} reset={f.reset}>
              {f.q || f.site || f.crew
                ? l.noResults
                : issues
                  ? w.noIssues
                  : history
                    ? w.noHistory
                    : drafts
                      ? l.workDrafts
                      : w.empty}
            </Empty>
          )}
          <Pager {...pager} />
          {!mine && waiting && focus && <Volume m={m} t={focus.task} />}
        </>,
        <Sidebar m={m} focus={focus} change={switchTab} tab={tab} />,
      )}
    </>
  );
}
