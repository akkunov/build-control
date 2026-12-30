import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_building_2,
  icon_clipboard_list,
  icon_users,
  icon_file_text,
  icon_history,
  icon_circle_check,
  icon_chevron_right,
} from "@build-control/ui/icons";
import type { Project, Query } from "./projects";
import { closureLabels, type Copy, type Language } from "./closure-labels";
import {
  ClosingForm,
  useClosureCommand,
  type ActionContext,
} from "./closure-actions";
import { dateText } from "../requests/queue-model";
import s from "./closure.module.css";

const groups = [
  "WORK",
  "REQUEST",
  "HOLD",
  "TRANSIT",
  "STOCK",
  "ASSET",
  "EXCEPTION",
  "COUNT",
] as const;
type Checklist = NonNullable<Query["closure"]>;
type Blocker = Checklist["blockers"][number];
type Destination = "overview" | "matrix" | "zones" | "plans" | "history";
type View =
  "checks" | "review" | "confirm" | "ask" | "reject" | "sheet" | "log";
type Context = ActionContext & {
  project: Project;
  closure: Checklist;
  foreman: string;
  initialReview: boolean;
  indicateReview: (status: boolean) => void;
  closed: () => void;
  navigate: (dest: Destination) => void;
};
function destination(b: Blocker, tenant: string, project: string) {
  const base = "?tenant=" + tenant;
  const work = "/brigades" + base + "&project=" + project;
  const source = "&source=" + (b.documentId ?? b.source);
  switch (b.target) {
    case "TASK":
      return work + "#task-" + (b.documentId ?? b.source);
    case "DEFECT":
    case "EXTRA":
      return work + "#review-" + (b.documentId ?? b.source);
    case "CONSUMPTION":
      return work + "#consumption";
    case "DEMAND":
      return "/requests" + base + source + "&group=REQUEST";
    case "CASE":
      return "/requests" + base + source + "&group=EXCEPTION";
    case "TRANSFER":
      return "/requests" + base + source + "&group=TRANSIT";
    case "LOAN":
      return "/reports" + base + "&report=R06";
    case "PROJECT":
      return "/storage" + base + "&group=COUNT";
    default:
      return (
        "/storage" +
        base +
        source +
        "&group=" +
        (b.category === "COUNT" ? "COUNT" : "STOCK")
      );
  }
}
function Checks({ context, l }: { context: Context; l: Copy }) {
  const { closure, tenant, navigate, project } = context;
  return (
    <section className={s.card + " " + s.checks} data-checklist="">
      <h2>{l.checks}</h2>
      {groups.map((k) => {
        const rows = closure.blockers.filter((b) => b.category === k);
        const description = (
          <span>
            <b>{l[k]}</b>
            <small>{rows.length ? l.need : l.clear}</small>
          </span>
        );
        return rows.length ? (
          <details data-group={k} key={k} className={s.item}>
            <summary>
              {description}
              <span className={s.secondary}>{l.check}</span>
            </summary>
            <div className={s.causes}>
              <b>
                {l.cause} · {rows.length}
              </b>
              {k === "COUNT" && <p>{l.stocktake}</p>}
              {rows.map((b, i) => (
                <div className={s.pair} key={b.source + i}>
                  <span>{b.label || l.missing}</span>
                  {b.target === "PLAN" ? (
                    <button
                      className={s.back}
                      onClick={() => navigate("plans")}
                    >
                      {l.work}
                    </button>
                  ) : (
                    <Link
                      prefetch={false}
                      className={s.back}
                      href={destination(b, tenant, project.id)}
                    >
                      {l.open}
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </details>
        ) : (
          <div key={k} data-group={k} className={s.item}>
            {description}
            <span aria-hidden="true">✓</span>
          </div>
        );
      })}
    </section>
  );
}
function Quantities({
  project,
  language,
}: {
  project: Project;
  language: Language;
}) {
  const l = closureLabels[language];
  return project.progress?.map((row) => (
    <div className={s.pair} key={row.workTypeId}>
      <span>
        {l.completed}
        <small>
          {language === "ky" ? (row.labelKy ?? row.label) : row.label}
        </small>
      </span>
      <b>
        {row.accepted ?? "—"} {row.unit}
      </b>
    </div>
  ));
}
function Summary({ context, total }: { context: Context; total: string }) {
  const { project, language, closure } = context;
  const l = closureLabels[language];
  const issues = closure.blockers.filter(
    (b) => b.target === "DEFECT" || b.category === "EXCEPTION",
  ).length;
  const stock = closure.blockers.some((b) =>
    ["COUNT", "STOCK", "ASSET", "HOLD", "TRANSIT", "EXCEPTION"].includes(
      b.category,
    ),
  );
  return (
    <div>
      <div className={s.change}>
        <div>
          <small>{l.before}</small>
          <strong>{l.active}</strong>
        </div>
        <span aria-hidden="true">→</span>
        <div>
          <small>{l.after}</small>
          <strong>{l.done}</strong>
        </div>
      </div>
      <Quantities project={project} language={language} />
      <div className={s.pair}>
        <span>{l.issues}</span>
        <b>{issues}</b>
      </div>
      <div className={s.pair}>
        <span>{l.stock}</span>
        <b>{stock ? l.need : l.verified}</b>
      </div>
      <div className={s.pair}>
        <span>{l.progress}</span>
        <b>{total}</b>
      </div>
    </div>
  );
}
function Related({ context }: { context: Context }) {
  const { language, project, navigate, foreman } = context;
  const l = closureLabels[language];
  return (
    <div className={s.card + " " + s.related}>
      {(
        [
          [icon_building_2, project.name, l.subject, "overview"],
          [
            icon_clipboard_list,
            l.work,
            project.progress
              ?.map((x) =>
                language === "ky" ? (x.labelKy ?? x.label) : x.label,
              )
              .join(", ") || l.matrix,
            "plans",
          ],
          [
            icon_users,
            foreman || l.director,
            foreman ? l.eng : l.history,
            "history",
          ],
        ] as const
      ).map(([icon, name, info, dest]) => (
        <button
          className={s.resource}
          key={dest}
          onClick={() => navigate(dest)}
        >
          <Icon decorative icon={icon} />
          <span>
            <b>{name}</b>
            <small>{info}</small>
          </span>
          <Icon decorative icon={icon_chevron_right} />
        </button>
      ))}
    </div>
  );
}
export function Closure(context: Context) {
  const {
    tenant,
    project,
    closure,
    navigate,
    refresh,
    closed,
    language,
    initialReview,
  } = context;
  const l = closureLabels[language];
  const [view, setView] = useState<View>(initialReview ? "review" : "checks");
  const [checked, check] = useState(false);
  const [reason, edit] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const command = useClosureCommand(context);
  const base = "?tenant=" + tenant;
  const work = "/brigades" + base + "&project=" + project.id;
  const queue = "/requests" + base;
  const { blockers, messages = [] } = closure;
  const ready = closure.state === "READY_TO_CLOSE" && blockers.length === 0;
  const total =
    groups.filter((k) => !blockers.some((b) => b.category === k)).length +
    " " +
    l.of +
    " " +
    groups.length;
  const first = messages[0],
    latest = messages.at(-1);
  const waiting = latest?.kind === "ASK_CLOSURE",
    rejected = latest?.kind === "REJECT_CLOSURE";
  const recipient = first?.name || context.foreman;
  const mayDecide = closure.canDecide !== false;
  const canClose = ready && mayDecide && !waiting;
  const heading =
    view === "confirm"
      ? l.confirm
      : view === "ask"
        ? l.ask
        : view === "reject"
          ? l.deny
          : view === "sheet"
            ? l.sheet
            : view === "log"
              ? l.journal
              : l.close;
  const label = waiting
    ? l.onHold
    : rejected
      ? l.rejected
      : !mayDecide
        ? l.independent
        : l.review;
  const warehouse = blockers.find((b) => b.target === "WAREHOUSE")?.source;
  const change = (to: View) => {
    if (command.busy) return;
    check(false);
    context.indicateReview(to !== "checks");
    setView(to);
  };
  useEffect(() => {
    document.getElementById("shell-content")?.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [view]);
  const back = (
    <button
      type="button"
      className={s.secondary}
      onClick={() => change("review")}
    >
      {l.return}
    </button>
  );
  const log = (
    <button
      type="button"
      className={s.secondary}
      data-show-log=""
      onClick={() => change("log")}
    >
      <Icon decorative icon={icon_history} />
      {l.journal}
    </button>
  );
  const summary = <Summary context={context} total={total} />;
  const details = (
    <>
      <h2>{l.close}</h2>
      <small>{project.name}</small>
    </>
  );
  const decisions = (
    <div className={s.card} data-decision="">
      <h2>{waiting ? l.wait : rejected ? l.rejected : l.decision}</h2>
      {waiting || rejected ? (
        <>
          <div className={s.pair}>
            <span>{l.to}</span>
            <b>{recipient}</b>
          </div>
          {latest?.replyBy && (
            <div className={s.pair}>
              <span>{l.by}</span>
              <b>{dateText(latest.replyBy)}</b>
            </div>
          )}
          <p>{waiting ? l.waiting : l.explain}</p>
          <button className={s.secondary} onClick={refresh}>
            {l.refresh}
          </button>
        </>
      ) : (
        <>
          {!mayDecide && <p className={s.warning}>{l.other}</p>}
          <p>{ready ? l.note : l.warning}</p>
          <button
            data-before-close=""
            className={s.primary}
            disabled={!canClose}
            onClick={() => change("confirm")}
          >
            {l.close}
          </button>
          {first && mayDecide && (
            <>
              <button
                data-ask=""
                className={s.secondary}
                onClick={() => change("ask")}
              >
                {l.ask}
              </button>
              <button
                data-reject=""
                className={s.decline}
                onClick={() => change("reject")}
              >
                {l.deny}
              </button>
            </>
          )}
        </>
      )}
      <button
        className={s.back}
        data-to-checks=""
        onClick={() => change("checks")}
      >
        {l.toChecks}
      </button>
    </div>
  );
  return (
    <section className={s.frame} data-closure={view} aria-label={l.title}>
      {view === "checks" ? (
        <>
          <div className={s.title}>
            <h1 tabIndex={-1} ref={title}>
              {project.name}
            </h1>
            <span className={s.badge}>{l.active}</span>
          </div>
          <nav className={s.tabs} aria-label={l.subject}>
            <button className={s.tab} onClick={() => navigate("overview")}>
              {l.overview}
            </button>
            <button className={s.tab} onClick={() => navigate("zones")}>
              {l.zones}
            </button>
            <button className={s.tab} onClick={() => navigate("matrix")}>
              {l.matrix}
            </button>
            <button className={s.tab} onClick={() => navigate("plans")}>
              {l.work}
            </button>
            <Link className={s.tab} prefetch={false} href={work}>
              {l.tasks}
            </Link>
            <Link
              className={s.tab}
              prefetch={false}
              href={work + "&view=progress"}
            >
              {l.accept}
            </Link>
            <button
              aria-current="page"
              className={s.tab}
              onClick={() => navigate("history")}
            >
              {l.more}
            </button>
          </nav>
          <h2 className={s.subtitle}>{l.title}</h2>
          <div className={s.columns}>
            <Checks context={context} l={l} />
            <div className={s.card}>
              <div className={s.score} data-check-total="">
                <span>{l.count}</span>
                <strong>{total}</strong>
              </div>
              <label className={s.field}>
                {l.reason}
                <input
                  maxLength={500}
                  placeholder={l.reasonHint}
                  value={reason}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
              <button
                data-review-close=""
                disabled={!canClose}
                className={s.primary}
                onClick={() =>
                  change(first && !rejected ? "review" : "confirm")
                }
              >
                {l.close}
              </button>
              {first && (
                <button
                  className={s.secondary}
                  data-request-overview=""
                  onClick={() => change("review")}
                >
                  {label} · {first.name}
                </button>
              )}
              {!mayDecide && <p className={s.warning}>{l.other}</p>}
              {!ready && (
                <>
                  <p className={s.warning}>
                    <b>{l.blocked}</b>
                    {l.warning}
                  </p>
                  <dl className={s.stats}>
                    {(["WORK", "TRANSIT", "COUNT"] as const).map((k) => (
                      <div key={k}>
                        <dt>{l[k]}</dt>
                        <dd>
                          {blockers.filter((b) => b.category === k).length}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <nav className={s.actions} aria-label={l.detail}>
                    <Link
                      prefetch={false}
                      className={s.secondary}
                      href={queue + "&group=TRANSIT"}
                    >
                      {l.transit}
                    </Link>
                    <Link
                      prefetch={false}
                      className={s.secondary}
                      href={
                        "/storage" +
                        base +
                        "&group=COUNT" +
                        (warehouse ? "&source=" + warehouse : "")
                      }
                    >
                      {l.inventory}
                    </Link>
                  </nav>
                </>
              )}
              <button
                className={s.back}
                data-refresh-closure=""
                onClick={refresh}
              >
                {l.refresh}
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className={s.top}>
            <Link prefetch={false} href={queue}>
              <span aria-hidden="true">←</span> {l.back}
            </Link>
            <small>{latest ? dateText(latest.day) : project.name}</small>
          </div>
          <div className={s.title}>
            <h1 tabIndex={-1} ref={title}>
              {heading}
            </h1>
            <span className={waiting || rejected ? s.hold : s.badge}>
              {label}
            </span>
          </div>
          {view === "review" ? (
            <div className={s.columns + " " + s.review}>
              <Related context={context} />
              <div className={s.card}>
                {latest && latest !== first && (
                  <div className={s.note}>
                    <b>
                      {waiting
                        ? l.received
                        : rejected
                          ? l.rejectReason
                          : l.response}
                    </b>
                    {latest.reason}
                  </div>
                )}
                <h2>{l.why}</h2>
                <p>{first?.reason || reason || l.note}</p>
                {first && (
                  <small>
                    {first.name} · {first.origin === "WH" ? l.wh : l.eng}
                  </small>
                )}
                {summary}
                <div className={s.actions}>
                  <button
                    data-show-sheet=""
                    className={s.secondary}
                    onClick={() => change("sheet")}
                  >
                    <Icon decorative icon={icon_file_text} />
                    {l.sheet}
                  </button>
                  {log}
                </div>
              </div>
              {decisions}
            </div>
          ) : view === "confirm" ? (
            <form
              className={s.columns}
              onSubmit={(e) => {
                e.preventDefault();
                if (checked && canClose)
                  void command.submit(
                    {
                      kind: "CLOSE_PROJECT",
                      confirmed: true,
                      ...(reason.trim() ? { reason: reason.trim() } : {}),
                    },
                    closed,
                  );
              }}
            >
              <div className={s.card}>
                {details}
                {summary}
                {reason.trim() && <p className={s.note}>{reason.trim()}</p>}
                <label className={s.consent}>
                  <input
                    type="checkbox"
                    required
                    checked={checked}
                    disabled={command.busy || command.locked}
                    onChange={(e) => check(e.target.checked)}
                  />
                  <span>
                    <b>{l.reviewed}</b>
                    <small>{l.success}</small>
                  </span>
                </label>
              </div>
              <div className={s.card}>
                <h2>{l.what}</h2>
                <p className={s.note}>{l.note}</p>
                {recipient && (
                  <div className={s.pair}>
                    <span>{first ? l.recipient : l.eng}</span>
                    <b>{recipient}</b>
                  </div>
                )}
                {command.feedback}
                <button
                  type="submit"
                  data-confirm-closure=""
                  className={s.primary}
                  disabled={
                    !checked || !canClose || command.busy || command.locked
                  }
                >
                  {command.attempt ? l.again : l.close}
                </button>
                <button
                  type="button"
                  className={s.back}
                  disabled={command.busy}
                  onClick={() =>
                    change(first && !rejected ? "review" : "checks")
                  }
                >
                  {l.cancel}
                </button>
              </div>
            </form>
          ) : view === "sheet" ? (
            <div className={s.columns}>
              <div className={s.card}>
                {details}
                {first && (
                  <div>
                    <div className={s.pair}>
                      <span>{l.author}</span>
                      <b>{first.name}</b>
                    </div>
                    <div className={s.pair}>
                      <span>{l.day}</span>
                      <b>{dateText(first.day)}</b>
                    </div>
                  </div>
                )}
                {summary}
                {(first || reason) && (
                  <p className={s.note}>{first?.reason || reason}</p>
                )}
              </div>
              <div className={s.card}>
                <h2>{project.name}</h2>
                {back}
                {log}
                <button className={s.back} onClick={() => change("checks")}>
                  {l.checkAll}
                </button>
              </div>
            </div>
          ) : view === "log" ? (
            <div className={s.columns}>
              <div className={s.card}>
                {details}
                <ol className={s.timeline}>
                  {messages.map((m) => (
                    <li key={m.version}>
                      <b>
                        {m.kind === "REQUEST_CLOSURE"
                          ? l.first
                          : m.kind === "ASK_CLOSURE"
                            ? l.asked
                            : m.kind === "ANSWER_CLOSURE"
                              ? l.response
                              : l.rejected}
                      </b>
                      <small>
                        {m.name} · {dateText(m.day)}
                      </small>
                      <p>{m.reason}</p>
                      {m.replyBy && (
                        <small>
                          {l.by} {dateText(m.replyBy)}
                        </small>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
              <div className={s.card}>
                <h2>{l.outcome}</h2>
                <p>{label}</p>
                {back}
                <button className={s.back} onClick={() => navigate("history")}>
                  {l.history}
                </button>
              </div>
            </div>
          ) : (
            first && (
              <ClosingForm
                {...context}
                role={first.origin}
                kind={view === "ask" ? "ASK_CLOSURE" : "REJECT_CLOSURE"}
                to={recipient}
                cancel={() => change("review")}
                done={refresh}
              />
            )
          )}
        </>
      )}
    </section>
  );
}
export function Closed({
  tenant,
  project,
  detail,
  language,
  success,
  fromReview,
  overview,
  history,
  matrix,
}: {
  tenant: string;
  project: Project;
  detail: Query;
  language: Language;
  success: boolean;
  fromReview: boolean;
  overview: () => void;
  history: () => void;
  matrix: () => void;
}) {
  const l = closureLabels[language],
    base = "?tenant=" + tenant;
  const event = detail.history?.find((e) => e.kind === "CLOSE_PROJECT");
  const archive = (
    <Link
      className={s.back}
      prefetch={false}
      href={"/projects" + base + "&status=CLOSED"}
    >
      {l.archive}
    </Link>
  );
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.getElementById("shell-content")?.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [success]);
  return (
    <section
      className={s.frame}
      data-object-result={success ? "success" : "closed"}
    >
      {success ? (
        <div className={s.card + " " + s.success}>
          <span className={s.seal}>
            <Icon decorative icon={icon_circle_check} />
          </span>
          <h1 tabIndex={-1} ref={title}>
            {l.closed}
          </h1>
          <small>{project.name}</small>
          <p role="status">{l.success}</p>
          <Link
            prefetch={false}
            className={s.primary}
            href={"/requests" + base}
          >
            {l.requests}
          </Link>
          <button
            data-closed-project=""
            className={s.secondary}
            onClick={overview}
          >
            {l.toProject}
          </button>
          {archive}
        </div>
      ) : (
        <>
          {fromReview && (
            <div className={s.top}>
              <Link href={"/requests" + base + "#history"} prefetch={false}>
                <span aria-hidden="true">←</span> {l.requests}
              </Link>
            </div>
          )}
          <div className={s.title}>
            <h1 tabIndex={-1} ref={title}>
              {project.name}
            </h1>
            <span className={s.ok}>{l.done}</span>
          </div>
          <nav className={s.tabs} aria-label={l.subject}>
            <span className={s.tab} aria-current="page">
              {l.overview}
            </span>
            <button className={s.tab} data-closed-history="" onClick={history}>
              {l.history}
            </button>
          </nav>
          <h2 className={s.subtitle}>{l.closed}</h2>
          <div className={s.columns}>
            <div className={s.card}>
              <p>{l.success}</p>
              {project.address && <small>{project.address}</small>}
              {event?.detail?.reason && (
                <div className={s.note}>
                  <b>{l.reason}</b>
                  {event.detail.reason}
                </div>
              )}
              <Quantities project={project} language={language} />
              {event?.detail?.counts?.map((c) => (
                <div className={s.pair} key={c.confirmation}>
                  <span>{l.inventory}</span>
                  <b>{c.document}</b>
                </div>
              ))}
            </div>
            <div className={s.card}>
              <button className={s.secondary} onClick={matrix}>
                {l.matrix}
              </button>
              {archive}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
