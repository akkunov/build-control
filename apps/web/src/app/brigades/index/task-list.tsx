import { inspectionFor } from "../../work/review-links";
import { useState } from "react";
import Link from "next/link";
import { Badge, Empty, Pager, Tabs } from "../../work/controls";
import { join, matches } from "../../work/labels";
import { Assign, PickTask, RowLink } from "./chooser";
import { AvailablePlans, columns, Heading, Panel, useSearch } from "./panels";
import { needsReply, quantity, taskStatus, waiting, type Model } from "./model";
import type { Task } from "./use-work-index";
import s from "../../work/work.module.css";
import c from "./lists.module.css";

function TaskCard({ m, t }: { m: Model; t: Task }) {
  const { l, links } = m;
  const mine = m.data.role === "BRG",
    review = !mine && waiting(t);
  const status = taskStatus(t, l, m.today);
  const check = inspectionFor(t);
  const action = t.completed
    ? l.audit
    : mine && waiting(t)
      ? l.reviewed
      : review && check
        ? l.check + " " + quantity(check.quantity, check.unit)
        : (t.obstacle ?? l.view);
  return (
    <article data-assignment={t.id} className={s.box}>
      <div className={s.spread}>
        <h2>
          <Link prefetch={false} href={links.task(t)}>
            {m.work(t)}
          </Link>
        </h2>
        <Badge tone={status.tone}>{status.text}</Badge>
      </div>
      <p className={c.description}>
        {join(
          t.project,
          t.zone,
          t.zone.split(" / ").at(-1) === t.segment ? null : t.segment,
          mine ? quantity(t.quantity, t.unit) : null,
        )}
      </p>
      <div className={c.cardAction}>
        <small>
          {join(!mine ? t.crew : null, l.until + " " + m.day(t.deadline))}
        </small>
        <Link
          prefetch={false}
          href={review && check ? links.check(t, check) : links.task(t)}
        >
          {action} ›
        </Link>
      </div>
    </article>
  );
}

function Deadlines({ m, show }: { m: Model; show: () => void }) {
  const { l, links } = m;
  return (
    <Panel
      title={l.deadlines}
      action={
        <button className={s.link} onClick={show}>
          {l.allDates}
        </button>
      }
    >
      {m.active.slice(0, 4).map((t) => (
        <RowLink
          key={t.id}
          href={links.task(t)}
          title={m.work(t)}
          description={join(t.project, t.segment)}
          value={l.until + " " + m.day(t.deadline)}
        />
      ))}
      {!m.active.length && <small>{l.empty}</small>}
    </Panel>
  );
}

function TaskActions({ m }: { m: Model }) {
  const { l, links, active } = m;
  return (
    <Panel title={l.actions}>
      <div className={c.quick}>
        <PickTask m={m} label={l.submit} tasks={active} />
        <PickTask m={m} label={l.note} tasks={active} />
        <PickTask
          m={m}
          label={l.defects}
          tasks={active.filter((t) => t.defects > 0)}
        />
        <RowLink href={links.storage} title={l.myRequests} />
        <RowLink href={links.home} title={l.toHome} />
      </div>
    </Panel>
  );
}
function BySite({ m, pick }: { m: Model; pick: (site: string) => void }) {
  const { l } = m;
  return (
    <Panel
      title={l.bySite}
      action={
        <button className={s.link} onClick={() => pick("")}>
          {l.all}
        </button>
      }
    >
      {Array.from(m.sites, ([id, name]) => {
        const tasks = m.byProject.get(id) ?? [];
        return (
          <button key={id} className={c.rowLink} onClick={() => pick(id)}>
            <span>
              {name}
              <small>
                {Array.from(new Set(tasks.map(m.work)))
                  .slice(0, 2)
                  .join(", ")}
              </small>
            </span>
            <strong>
              {join(
                l.openTasks,
                String(tasks.filter((t) => !t.completed).length),
              )}{" "}
              ›
            </strong>
          </button>
        );
      })}
      {!m.sites.size && <small>{l.empty}</small>}
    </Panel>
  );
}

export function TaskList({ m }: { m: Model }) {
  const { data, l, links, tasks, active } = m;
  const mine = data.role === "BRG";
  const f = useSearch(m, mine ? l.mySearch : l.jobSearch);
  const [tab, choose] = useState("open");
  const [dates, showDates] = useState(false);

  const reply = active.filter(needsReply);
  const candidates = tasks.filter(
    (t) =>
      (!f.crew || t.crewId === f.crew) &&
      (!f.site || t.projectId === f.site) &&
      matches(f.q, m.work(t), t.project, t.id, t.crew, t.zone, t.segment),
  );
  const open = candidates.filter((t) => !t.completed);
  const done = candidates.filter((t) => t.completed);
  const groups =
    tab === "drafts"
      ? [{ title: "", rows: candidates.filter((t) => data.drafts.has(t.id)) }]
      : tab === "done"
        ? [{ title: "", rows: done }]
        : mine && !dates
          ? [
              { title: l.answered, rows: open.filter(needsReply) },
              {
                title: l.foreman,
                rows: open.filter((t) => !needsReply(t) && waiting(t)),
              },
              {
                title: l.active,
                rows: open.filter((t) => !needsReply(t) && !waiting(t)),
              },
            ]
          : [{ title: dates ? l.dueList : "", rows: open }];
  const plans =
    tab === "drafts" && !mine
      ? data.plans.filter((p) => {
          const draft = data.assignments.get(p.id);
          return (
            draft &&
            (!f.site || f.site === p.projectId) &&
            (!f.crew || draft.crew === f.crew) &&
            matches(
              f.q,
              m.work(p),
              m.sites.get(p.projectId),
              p.zone,
              draft.segment,
              draft.description,
            )
          );
        })
      : [];
  const size = 7;
  const total = plans.length + groups.reduce((n, g) => n + g.rows.length, 0);
  const { offset: start, go } = f.page(total, size);
  const subtitle = join(
    mine
      ? m.crews.size === 1
        ? Array.from(m.crews.values())[0]
        : join(l.teams, String(m.crews.size))
      : m.stamp,
    mine
      ? join(l.projects, String(m.sites.size))
      : join(
          l.responsibleSites,
          String(data.sites.filter((p) => !p.additional).length),
        ),
    mine ? m.stamp : null,
  );
  function switchTab(value: string) {
    choose(value);
    showDates(false);
    f.reset();
  }
  function deadlines() {
    switchTab("open");
    showDates(true);
  }
  return (
    <>
      <Heading
        title={mine ? l.mine : l.jobs}
        subtitle={subtitle}
        action={
          mine ? (
            <PickTask
              m={m}
              tasks={reply.length ? reply : active}
              label={reply.length ? l.reply : l.submit}
              primary
            />
          ) : (
            <Assign m={m} />
          )
        }
      />
      <div className={c.tabs}>
        <Tabs
          compact
          value={tab}
          onChange={switchTab}
          tabs={[
            { key: "open", label: join(l.openTasks, String(open.length)) },
            {
              key: "done",
              label: join(
                mine ? l.acceptedMine : l.accepted,
                String(done.length),
              ),
            },
            { key: "drafts", label: l.drafts },
          ]}
        />
      </div>
      {columns(
        <>
          {f.controls}
          {plans.slice(start, start + size).map((p) => (
            <article key={p.id} className={s.box} data-assignment-draft={p.id}>
              <RowLink
                href={links.assign(p)}
                title={m.work(p)}
                description={join(
                  m.sites.get(p.projectId),
                  p.zone,
                  data.assignments.get(p.id)?.segment,
                )}
                value={l.open}
              />
            </article>
          ))}
          {groups.map(({ title, rows }, i) => {
            const before = groups
              .slice(0, i)
              .reduce((n, g) => n + g.rows.length, 0);
            const visible = rows.slice(
              Math.max(0, start - before),
              Math.max(0, start + size - before),
            );
            return visible.length ? (
              <section key={title} className={c.list}>
                {title && <h2>{title}</h2>}
                {visible.map((t) => (
                  <TaskCard key={t.id} t={t} m={m} />
                ))}
              </section>
            ) : null;
          })}
          {!total && (
            <Empty reset={() => switchTab("open")} l={l}>
              {tab === "drafts" && !mine
                ? l.workDrafts
                : !candidates.length && tasks.length
                  ? l.noResults
                  : l.empty}
            </Empty>
          )}
          <Pager {...{ size, total, go, offset: start, l }} />
        </>,
        mine ? (
          <>
            <Deadlines m={m} show={deadlines} />
            <TaskActions m={m} />
          </>
        ) : (
          <>
            {tab === "open" && <AvailablePlans m={m} site={f.site} />}
            <BySite
              m={m}
              pick={(id) => {
                switchTab("open");
                f.pickSite(id);
              }}
            />
            <Panel title={l.shortcuts}>
              <div className={c.quick}>
                <button className={s.link} onClick={deadlines}>
                  {l.dueList}
                </button>
                <RowLink href={links.inbox} title={l.ask} />
                <RowLink href={links.view("crews")} title={l.byCrew} />
              </div>
            </Panel>
          </>
        ),
      )}
    </>
  );
}
