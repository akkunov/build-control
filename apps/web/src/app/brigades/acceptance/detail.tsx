import { useEffect, useMemo, useState, useRef } from "react";
import { DateLanguage } from "../../date-field";
import { join } from "../../work/labels";
import { Heading, columns, Panel } from "../index/panels";
import { RowLink } from "../index/chooser";
import type { Task } from "../index/use-work-index";
import { quantity } from "../index/model";
import {
  assignmentDetail,
  useAssignmentActions,
} from "../use-assignment-actions";
import { ru, ky } from "../board-labels";
import { ReviewEvent } from "../review-event";
import { Journal, defectLabels, urgent } from "../defects";
import { Submission } from "../submission";
import { inspectHref, positive, type Workspace, type Review } from "./model";
import { Volume } from "./cards";
import s from "../../work/work.module.css";
import a from "./review.module.css";

type Loaded = Awaited<ReturnType<typeof assignmentDetail>>;
export function Detail({
  m,
  t,
  review,
  saved,
}: {
  m: Workspace;
  t: Task;
  review: Review | undefined;
  saved: (message: string) => void;
}) {
  const { l, mine, copy: w, links, language } = m;
  const tenantId = m.data.tenant;
  const scope = useMemo(
    () => ({
      tenantId,
      ...(mine ? { brigadeId: t.crewId } : { projectId: t.projectId }),
    }),
    [mine, tenantId, t.crewId, t.projectId],
  );
  const [data, set] = useState<Loaded | null>(),
    [retry, refresh] = useState(0);
  const labels = language === "ru" ? ru : ky;
  const actions = useAssignmentActions(
    m.data.actor,
    scope,
    labels,
    () => saved(labels.saved),
    () => set(null),
  );
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ac = new AbortController();
    top.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    void assignmentDetail(scope, t.id, ac.signal)
      .then((result) => {
        if (!ac.signal.aborted) set(result);
      })
      .catch(() => {
        if (!ac.signal.aborted) set(null);
      });
    return () => ac.abort();
  }, [scope, t.id, retry]);
  const task = data?.task;
  const events =
    data?.events.filter(
      (e) =>
        review &&
        (e.decision?.submissionId === review.id ||
          e.submission?.id === review.id),
    ) ?? [];
  const canReview =
    !!review &&
    !review.decision &&
    m.data.role === "ENG" &&
    t.checks.some((c) => c.kind === "ACCEPT" && c.id === review.id);
  const title = !review
    ? l.submit
    : review.defect
      ? w.issue
      : review.decision
        ? w.decision
        : canReview
          ? w.checkWork
          : w.sent;
  const ready =
    task &&
    task.state === "IN_PROGRESS" &&
    !urgent(task) &&
    positive(task.available);
  const original =
    review?.correctionOf && m.reviews.find((r) => r.id === review.correctionOf);
  const correction =
    review && m.reviews.find((r) => r.correctionOf === review.id);
  return (
    <DateLanguage.Provider value={language}>
      <div
        data-inspection={review?.id ?? "submit"}
        className={a.detail}
        tabIndex={-1}
        ref={top}
      >
        <Heading
          title={title}
          subtitle={join(t.project, t.crew, m.work(t))}
          action={
            <a href="#" className={s.action}>
              ← {w.previous}
            </a>
          }
        />
        {actions.message && <p role="status">{actions.message}</p>}
        {data === null || (data && review && !events.length) ? (
          <>
            <p role="alert">{w.changed}</p>
            <button
              onClick={() => {
                set(undefined);
                refresh((n) => n + 1);
              }}
            >
              {l.retry}
            </button>
          </>
        ) : !data || !task ? (
          <p role="status">{l.loading}</p>
        ) : (
          columns(
            <>
              <h2>{w.taskInfo}</h2>
              <div className={s.box}>
                <div className={s.spread}>
                  <h3>{t.segment}</h3>
                  <strong>
                    {quantity(review?.quantity ?? task.available, t.unit)}
                  </strong>
                </div>
                <p>{t.zone}</p>
                <small>{task.description}</small>
              </div>
              <fieldset disabled={actions.busy} className={a.fields}>
                {review ? (
                  <>
                    {review.defect || original ? (
                      <Journal
                        task={{
                          ...task,
                          extras: [],
                          defects: task.defects.filter(
                            (d) =>
                              d.id === review.id ||
                              d.id === review.correctionOf,
                          ),
                        }}
                        tenantId={tenantId}
                        l={defectLabels[language]}
                        role={m.data.role}
                        save={(cmd) => void actions.run(cmd)}
                        photo={(parent, id) =>
                          void actions.transfer(parent, id, "defect")
                        }
                      />
                    ) : null}
                    {events.map((e) => (
                      <section key={e.version} className={s.box}>
                        <h2>
                          {e.decision
                            ? w.decision
                            : review.correctionOf
                              ? l.fix
                              : w.report}
                        </h2>
                        <small>{join(e.actor, e.at)}</small>
                        <ReviewEvent
                          focused
                          event={e}
                          task={task}
                          events={data.events}
                          tenantId={tenantId}
                          crew={mine}
                          canReview={canReview}
                          language={language}
                          actions={actions}
                        />
                      </section>
                    ))}
                  </>
                ) : mine && ready ? (
                  <Submission
                    expanded
                    task={task}
                    owner={m.data.actor}
                    ky={language === "ky"}
                    tenantId={tenantId}
                    refresh={saved}
                  />
                ) : (
                  <p role="status">
                    {urgent(task) ? defectLabels[language].urgent : w.noneReady}
                  </p>
                )}
              </fieldset>
            </>,
            <>
              <Volume m={m} t={t} />
              <Panel title={w.related}>
                {original && (
                  <RowLink title={w.original} href={inspectHref(original)} />
                )}
                {correction && (
                  <RowLink title={l.fix} href={inspectHref(correction)} />
                )}
                <RowLink
                  href={links.task(t)}
                  title={w.fullHistory}
                  description={join(t.crew, t.segment)}
                />
                {mine ? (
                  <RowLink href={links.view("results")} title={l.results} />
                ) : (
                  <RowLink href={links.matrix(t.projectId)} title={l.board} />
                )}
              </Panel>
              <div className={s.box}>
                <p>{w.details}</p>
              </div>
            </>,
          )
        )}
      </div>
    </DateLanguage.Provider>
  );
}
