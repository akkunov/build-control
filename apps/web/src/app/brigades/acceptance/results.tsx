import { Icon } from "@build-control/ui";
import { icon_building_2, icon_clipboard_list } from "@build-control/ui/icons";
import { useState } from "react";
import { DateField, DateLanguage, displayDate } from "../../date-field";
import { Tabs, Pager, Empty, Picker } from "../../work/controls";
import { join, ratio } from "../../work/labels";
import {
  measure,
  progressWidth,
  sumVolume,
  subtractVolume,
} from "../../projects/progress";
import { RowLink } from "../index/chooser";
import { Heading, Panel, columns } from "../index/panels";
import { quantity, groupBy, taskStatus } from "../index/model";
import type { Task, Plan } from "../index/use-work-index";
import { inspectHref, positive, type Workspace } from "./model";
import { ReviewCard, Card } from "./cards";
import { Badge } from "../../work/controls";
import s from "../../work/work.module.css";
import c from "../index/lists.module.css";
import a from "./review.module.css";

function TaskSummary({ m, tasks }: { m: Workspace; tasks: Task[] }) {
  const { l, copy: w } = m;
  const complete = tasks.filter((t) => t.completed).length;
  const waiting = tasks.filter((t) =>
    t.checks.some((k) => k.kind === "ACCEPT"),
  ).length;
  const issues = tasks.filter((t) => t.defects).length;
  return (
    <>
      <section className={c.group}>
        <h2>{m.mine ? w.crewTasks : w.control}</h2>
        <div className={s.box + " " + a.volume}>
          <div className={s.spread}>
            <h3>{w.fully}</h3>
            <strong>{ratio(complete, tasks.length, l)}</strong>
          </div>
          <small>
            {join(
              w.current,
              tasks.length
                ? progressWidth(String(complete), String(tasks.length)).replace(
                    ".",
                    ",",
                  )
                : null,
            )}
          </small>
          <span className={s.bar}>
            <span
              style={{
                width: progressWidth(String(complete), String(tasks.length)),
              }}
            />
          </span>
          <div className={a.values}>
            {[
              [l.done, complete],
              [l.checking, waiting],
              [l.defects, issues],
            ].map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
function Related({ m }: { m: Workspace }) {
  const { links, l, copy: w } = m;
  return (
    <>
      <div className={c.panel}>
        <RowLink href={links.view(m.mine ? "mine" : "work")} title={w.bySite} />
        <RowLink
          href={links.view(m.mine ? "submissions" : "teams")}
          title={m.mine ? l.submissions : l.teams}
        />
      </div>
      <Panel title={w.documents}>
        <RowLink href={links.reports} title={l.reports} />
        <RowLink href={links.inbox} title={l.notices} />
        <RowLink href={links.home} title={l.toHome} />
      </Panel>
    </>
  );
}
function OpenTask({ t, m }: { t: Task; m: Workspace }) {
  const status = taskStatus(t, m.l, m.today);
  const issue = m.issues.find((r) => r.task.id === t.id);
  const review = issue ?? m.pending.find((r) => r.task.id === t.id);
  return (
    <Card
      title={m.work(t)}
      value={<Badge tone={status.tone}>{status.text}</Badge>}
      meta={join(t.project, t.zone, t.segment)}
      hint={t.obstacle ?? join(m.l.until, m.day(t.deadline))}
      href={review ? inspectHref(review) : m.links.task(t)}
      label={issue ? m.copy.openIssue : review ? m.copy.open : m.l.view}
      id={t.id}
    />
  );
}
function CurrentVolume({
  m,
  line,
  limited,
}: {
  m: Workspace;
  line: Plan | Task;
  limited: boolean;
}) {
  const { l, copy: w } = m;
  const mine = "crewId" in line;
  const tasks = mine ? [line] : (m.byLine.get(line.id) ?? []);
  const pending = sumVolume(
    tasks.flatMap((t) =>
      t.checks
        .filter((x) => x.kind === "ACCEPT" && x.unit === line.unit)
        .map((x) => x.quantity),
    ),
  );
  const dated = sumVolume(
    tasks.flatMap((t) =>
      (m.byTask.get(t.id) ?? []).flatMap((r) =>
        r.decision ? [r.decision.accepted] : [],
      ),
    ),
  );
  const undated = subtractVolume(line.accepted, dated);
  const left = subtractVolume(line.quantity, line.accepted);
  const row = (label: string, n: string) => (
    <div>
      <small>{label}</small>
      <strong>{quantity(n, line.unit)}</strong>
    </div>
  );
  return (
    <div data-current-volume={line.id}>
      <h4>{w.current}</h4>
      <div className={a.values}>
        {limited && row(l.volume, line.accepted)}
        {undated && positive(undated) && row(w.undated, undated)}
        {left !== null && row(w.toAccept, left)}
        {row(l.checking, pending)}
        {!mine && row(l.available, line.remaining)}
        <div>
          <small>{mine ? w.taskDue : w.planDue}</small>
          <strong>{m.day(line.deadline)}</strong>
        </div>
      </div>
    </div>
  );
}

function totals(
  lines: (Plan | Task)[],
  bySite: boolean,
  forPeriod: (line: Plan | Task) => Plan | Task,
) {
  return Array.from(
    groupBy(lines, (line) =>
      [line.projectId, line.workTypeId, line.unit, bySite ? line.id : ""].join(
        "/",
      ),
    ),
    ([id, group]) => ({
      id,
      line: group[0]!,
      value: measure(group.map(forPeriod)),
    }),
  );
}
export function Results({ m }: { m: Workspace }) {
  const { mine, copy: w, l } = m;
  const [tab, select] = useState("summary"),
    [period, toggle] = useState(false),
    [site, filter] = useState(""),
    [note, show] = useState(false);
  const [from, start] = useState(""),
    [to, end] = useState("");
  const [offset, go] = useState(0),
    [other, more] = useState(0);
  function reset() {
    go(0);
    more(0);
  }
  const history = tab === "history",
    bySite = tab === "sites",
    issues = tab === "issues";
  const limited = !!(from || to);
  const bad = !!(from && to && from > to);
  const atSite = (t: Task | Plan) => !site || site === t.projectId;
  const tasks = m.tasks.filter(atSite);
  const inRange = m.history.filter((r) => {
    const date = m.localDay(r.decision!.at);
    return atSite(r.task) && (!from || from <= date) && (!to || to >= date);
  });
  const records = issues ? m.issues.filter((r) => atSite(r.task)) : inRange;
  const accepted = groupBy(inRange, (r) => r.task.lineId);
  const acceptedByTask = groupBy(inRange, (r) => r.assignmentId);
  function forPeriod(line: Plan | Task) {
    if (!limited) return line;
    const matches = (mine ? acceptedByTask : accepted).get(line.id) ?? [];
    return {
      ...line,
      accepted: sumVolume(matches.map((r) => r.decision!.accepted)),
    };
  }
  const lines: (Plan | Task)[] = mine ? tasks : m.data.plans.filter(atSite);
  const rows = totals(lines, bySite, forPeriod).filter(
    ({ value }) => value && (!mine || bySite || positive(value.accepted)),
  );
  const work = tasks
    .filter((t) => !t.completed)
    .sort((x, y) => Number(m.problem(y)) - Number(m.problem(x)));
  const size = bySite || history || issues ? 5 : 2;
  const total = history || issues ? records.length : rows.length;
  const visible = rows.slice(offset, offset + size);
  const heading = mine ? l.results : l.progress;
  return (
    <>
      <Heading
        title={heading}
        subtitle={join(
          limited
            ? join(from ? displayDate(from) : null, to ? displayDate(to) : null)
            : w.entire,
          w.updated + " " + m.stamp,
        )}
        action={
          <button
            className={s.primary}
            aria-expanded={period}
            onClick={() => toggle(!period)}
          >
            {w.period}
          </button>
        }
      />
      {period && (
        <DateLanguage.Provider value={m.language}>
          <div className={a.period}>
            <strong>{w.dates}</strong>
            <label>
              {w.from}
              <DateField
                value={from}
                max={m.today}
                onValue={(v) => {
                  start(v);
                  reset();
                }}
              />
            </label>
            <label>
              {w.to}
              <DateField
                value={to}
                max={m.today}
                onValue={(v) => {
                  end(v);
                  reset();
                }}
              />
            </label>
            <button
              onClick={() => {
                start("");
                end("");
                reset();
              }}
            >
              {w.entire}
            </button>
          </div>
        </DateLanguage.Provider>
      )}
      <div className={c.tabs}>
        <Tabs
          compact
          tabs={[
            { key: "summary", label: w.summary },
            { key: "sites", label: l.bySite },
            ...(!mine ? [{ key: "issues", label: l.defects }] : []),
            { key: "history", label: w.history },
          ]}
          value={tab}
          onChange={(v) => {
            select(v);
            reset();
          }}
        />
      </div>
      {bad ? (
        <p role="alert">{w.badRange}</p>
      ) : (
        columns(
          <>
            {limited && <p>{issues ? w.current : w.periodNote}</p>}
            <div className={s.spread}>
              <h2>
                {history
                  ? w.history
                  : issues
                    ? l.defects
                    : limited
                      ? w.exclude
                      : mine
                        ? w.accepted
                        : w.siteProgress}
              </h2>
              {bySite || history || issues || site ? (
                <Picker
                  label={l.allSites}
                  items={m.sites}
                  value={site}
                  onChange={(v) => {
                    filter(v);
                    reset();
                  }}
                />
              ) : (
                <button
                  className={s.link + " " + a.areaLink}
                  onClick={() => {
                    select("sites");
                    reset();
                  }}
                >
                  {w.allZones}
                </button>
              )}
            </div>
            {!total ? (
              <Empty l={l}>
                {history ? w.noHistory : issues ? w.noIssues : w.noVolume}
              </Empty>
            ) : history || issues ? (
              records
                .slice(offset, offset + size)
                .map((r) => (
                  <ReviewCard key={r.id} m={m} r={r} issue={issues} />
                ))
            ) : (
              <div className={bySite ? a.amounts : a.metrics}>
                {visible.map(
                  ({ line, value, id }, index) =>
                    value && (
                      <section
                        className={a.metric + " " + s.box}
                        key={id}
                        data-volume={id}
                      >
                        <div className={s.spread}>
                          <h3>{m.work(line)}</h3>
                          <span className={a.icon}>
                            <Icon
                              icon={
                                index % 2
                                  ? icon_clipboard_list
                                  : icon_building_2
                              }
                              size={20}
                              decorative
                            />
                          </span>
                        </div>
                        <div className={s.spread}>
                          <strong className={a.number}>
                            {quantity(value.accepted, line.unit)}
                          </strong>
                          <small>{m.sites.get(line.projectId)}</small>
                        </div>
                        <span className={s.bar}>
                          <span
                            style={{ width: value.percent.replace(",", ".") }}
                          />
                        </span>
                        <div className={s.spread}>
                          <small title={mine ? w.crewPlan : undefined}>
                            {mine ? (
                              <>
                                <span className={a.assignedLong}>
                                  {w.crewPlan}
                                </span>
                                <span className={a.assignedShort}>
                                  {l.assigned}
                                </span>
                              </>
                            ) : (
                              w.plan
                            )}{" "}
                            {quantity(value.quantity, line.unit)}
                          </small>
                          <strong>{value.percent.replace("%", " %")}</strong>
                        </div>
                        {bySite && (
                          <CurrentVolume m={m} line={line} limited={limited} />
                        )}
                        {bySite &&
                          ("crewId" in line ? (
                            <RowLink
                              title={line.segment}
                              description={line.zone}
                              href={m.links.task(line)}
                            />
                          ) : (
                            <RowLink
                              title={l.board}
                              description={line.zone}
                              href={m.links.matrix(line.projectId)}
                            />
                          ))}
                      </section>
                    ),
                )}
              </div>
            )}
            <Pager {...{ l, total, offset, go, size }} />
            <div className={a.smallSummary}>
              <TaskSummary m={m} tasks={tasks} />
            </div>
            {!history && !issues && (
              <>
                <div className={s.spread}>
                  <h2>{w.notDone}</h2>
                  <button
                    className={s.link}
                    onClick={() => show(!note)}
                    aria-expanded={note}
                  >
                    {w.notCounted}
                  </button>
                </div>
                {note && <p>{w.details}</p>}
                {work.slice(other, other + 3).map((t) => (
                  <OpenTask key={t.id} t={t} m={m} />
                ))}
                {!work.length && <small>{l.empty}</small>}
                <Pager
                  l={l}
                  total={work.length}
                  size={3}
                  offset={other}
                  go={more}
                />
              </>
            )}
          </>,
          <>
            <div className={a.largeSummary}>
              <TaskSummary m={m} tasks={tasks} />
            </div>
            <Related m={m} />
          </>,
        )
      )}
    </>
  );
}
