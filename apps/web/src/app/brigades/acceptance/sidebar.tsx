import Link from "next/link";
import { join } from "../../work/labels";
import { quantity } from "../index/model";
import { RowLink } from "../index/chooser";
import { Panel } from "../index/panels";
import { expenseRows } from "./cards";
import { inspectHref, type Workspace, type Review } from "./model";
import s from "../../work/work.module.css";
import c from "../index/lists.module.css";
export function Sidebar({
  m,
  focus,
  tab,
  change,
}: {
  m: Workspace;
  focus: Review | undefined;
  tab: string;
  change: (tab: string) => void;
}) {
  const { copy: w, links, l } = m;
  const issues = tab === "issues",
    t = focus?.task;
  const costs = expenseRows(t ? [t] : m.tasks);
  if (m.mine)
    return (
      <>
        {issues && focus && t ? (
          <Panel title={l.actions}>
            <RowLink title={w.decision} href={inspectHref(focus)} />
            <RowLink title={w.fullHistory} href={links.task(t)} />
          </Panel>
        ) : null}
        {focus && tab !== "history" && (
          <section className={c.group}>
            <h2>{w.next}</h2>
            <div className={s.box}>
              <h3>
                {issues && focus.defect?.status === "OPEN" ? w.fix : w.wait}
              </h3>
              <p>
                {issues && focus.defect?.status === "OPEN"
                  ? (focus.defect.action ?? w.fixText)
                  : w.waitText}
              </p>
            </div>
          </section>
        )}
        <Panel title={w.actions}>
          <div className={c.quick}>
            <button aria-label={l.drafts} onClick={() => change("drafts")}>
              {l.drafts}
            </button>
            <RowLink title={l.mine} href={links.view("mine")} />
            <RowLink title={l.results} href={links.view("results")} />
            <RowLink title={l.notices} href={links.inbox} />
          </div>
        </Panel>
        <Link href={links.home} prefetch={false} className={s.action}>
          {l.toHome}
        </Link>
      </>
    );
  const recent = tab === "history" ? m.pending : m.history;
  return (
    <>
      {t && focus && (
        <Panel title={w.related}>
          <RowLink
            title={w.report}
            description={join(focus.author, m.stampAt(focus.at))}
            href={inspectHref(focus)}
          />
          <RowLink title={join(l.crew, t.crew)} href={links.view("crews")} />
          <RowLink title={join(w.task, t.segment)} href={links.task(t)} />
        </Panel>
      )}
      {!!costs.length && (
        <Panel title={w.separate}>
          {costs.slice(0, 3).map(({ t: task, check }) => (
            <RowLink
              key={check.id}
              title={check.name ?? w.expense}
              description={join(w.separateReport, task.segment)}
              value={quantity(check.quantity, check.unit)}
              href={links.project(task.projectId) + "#consumption"}
            />
          ))}
        </Panel>
      )}
      <Panel
        title={tab === "history" ? w.awaiting : w.decisions}
        action={
          <button
            className={s.link}
            onClick={() => change(tab === "history" ? "queue" : "history")}
          >
            {l.all}
          </button>
        }
      >
        {recent.slice(0, 3).map((r) => (
          <RowLink
            key={r.id}
            title={r.decision?.segment || r.task.segment}
            description={join(r.task.project, r.task.crew, m.work(r.task))}
            value={quantity(r.decision?.accepted ?? r.quantity, r.task.unit)}
            href={inspectHref(r)}
          />
        ))}
        {!recent.length && <small>{l.empty}</small>}
      </Panel>
    </>
  );
}
