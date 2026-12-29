import Link from "next/link";
import type { ReactNode } from "react";
import { join } from "../../work/labels";
import { Badge } from "../../work/controls";
import { quantity } from "../index/model";
import type { Task } from "../index/use-work-index";
import { progressWidth, sumVolume } from "../../projects/progress";
import { defectLabels } from "../defects";
import { inspectHref, type Review, type Workspace } from "./model";
import s from "../../work/work.module.css";
import c from "../index/lists.module.css";
import a from "./review.module.css";
export function Card({
  title,
  meta,
  hint,
  value,
  href,
  label,
  id,
}: {
  title: string;
  meta: string;
  hint: string;
  value: ReactNode;
  href: string;
  label: string;
  id: string;
}) {
  const link = (content: string) =>
    href.startsWith("#") ? (
      <a href={href}>{content}</a>
    ) : (
      <Link prefetch={false} href={href}>
        {content}
      </Link>
    );
  return (
    <article className={s.box} data-assignment={id}>
      <div className={s.spread}>
        <h2>{link(title)}</h2>
        {value}
      </div>
      <p className={c.description}>{meta}</p>
      <div className={c.cardAction}>
        <small>{hint}</small>
        {link(label + " ›")}
      </div>
    </article>
  );
}
export function ReviewCard({
  m,
  r,
  issue = false,
}: {
  m: Workspace;
  r: Review;
  issue?: boolean;
}) {
  const { task: t, defect: d, decision } = r;
  const { l, copy: w, mine } = m;
  const overdue = d?.due && d.due < m.today;
  const volume = quantity(r.quantity, t.unit);
  const hint =
    issue && d
      ? join(
          d.action ? w.critical : null,
          overdue ? w.late : d.due ? l.until + " " + m.day(d.due) : null,
          decision?.reason,
        )
      : decision
        ? join(
            decision.reviewer,
            m.stampAt(decision.at),
            decision.segment,
            d && defectLabels[m.language][d.status],
          )
        : join(
            mine ? w.submitted : t.crew,
            m.stampAt(r.at),
            r.correctionOf ? l.fix : null,
          );
  const amount = decision
    ? join(
        l.done + " " + quantity(decision.accepted, t.unit),
        d ? l.fix + " " + quantity(decision.returned, t.unit) : null,
      )
    : volume;
  return (
    <Card
      id={t.id}
      title={mine ? t.segment : m.work(t)}
      meta={join(
        t.project,
        t.zone,
        mine
          ? m.work(t)
          : t.zone.split(" / ").at(-1) === t.segment
            ? null
            : t.segment,
        !mine && (decision || issue) ? t.crew : null,
        issue || (!decision && mine) ? volume : null,
      )}
      value={
        issue && d ? (
          <Badge tone={d.status === "CHECK" ? "blue" : "error"}>
            {d.status === "CHECK"
              ? w.correction
              : w.fix + " " + quantity(decision!.returned, t.unit)}
          </Badge>
        ) : !decision && mine ? (
          <Badge tone="blue">{w.check}</Badge>
        ) : (
          <strong>{amount}</strong>
        )
      }
      hint={hint}
      href={inspectHref(r)}
      label={
        issue
          ? w.openIssue
          : decision
            ? l.details
            : mine
              ? w.sent
              : l.check + " " + t.segment
      }
    />
  );
}
export function Volume({ m, t }: { m: Workspace; t: Task }) {
  const p = m.data.plans.find((line) => line.id === t.lineId);
  const { l, copy: w } = m;
  const base = p ?? t;
  const pending = sumVolume(
    m.pending
      .filter((r) => (p ? r.task.lineId === p.id : r.task.id === t.id))
      .map((r) => r.quantity),
  );
  return (
    <section className={c.group}>
      <div className={s.spread}>
        <h2>{w.onSite}</h2>
        {p && (
          <Link href={m.links.matrix(t.projectId)} prefetch={false}>
            {w.plans}
          </Link>
        )}
      </div>
      <div className={s.box + " " + a.volume}>
        <div className={s.spread}>
          <h3>{m.work(t)}</h3>
          <strong>{quantity(base.quantity, t.unit)}</strong>
        </div>
        <small>{join(p ? w.planned : w.crewPlan, t.zone)}</small>
        <span className={s.bar}>
          <span
            style={{ width: progressWidth(base.accepted, base.quantity) }}
          />
        </span>
        <div className={a.values}>
          {[
            [l.done, base.accepted],
            [l.checking, pending],
            ...(p ? [[w.free, p.remaining]] : []),
          ].map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{quantity(value!, t.unit)}</strong>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
export function expenseRows(tasks: Task[]) {
  return tasks.flatMap((t) =>
    t.checks
      .filter((c) => c.kind === "EXPENSE" || c.kind === "CLARIFY")
      .map((check) => ({ t, check })),
  );
}
export function ExpenseCard({
  m,
  item,
}: {
  m: Workspace;
  item: ReturnType<typeof expenseRows>[number];
}) {
  const { t, check } = item;
  return (
    <Card
      id={t.id}
      title={check.name ?? m.copy.expense}
      meta={join(t.project, t.segment, quantity(check.quantity, check.unit))}
      value={
        <Badge tone={check.kind === "CLARIFY" ? "warn" : "blue"}>
          {check.kind === "CLARIFY" ? m.l.answered : m.l.checking}
        </Badge>
      }
      hint={m.copy.separateReport}
      href={
        (m.mine
          ? m.links.board + "&crew=" + t.crewId
          : m.links.project(t.projectId)) + "#consumption"
      }
      label={m.copy.checkExpense}
    />
  );
}
