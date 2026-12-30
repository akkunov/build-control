import { useEffect, useRef, useState } from "react";
import { DateField, DateLanguage } from "../date-field";
import { reportKey, selectReportScope } from "../brigades/queue";
import { access, AuthInterruption, readSession } from "../login/auth-request";
import { dateText, type Orders, todayAt } from "./queue-model";
import { queueLabels, type Language, type QueueCopy } from "./queue-labels";
import s from "./requests.module.css";

export function Thread({ r, l }: { r: Orders[number]; l: QueueCopy }) {
  if (!r.dialogue?.length) return null;
  return (
    <section className={s.thread}>
      <h3>{l.thread}</h3>
      {r.dialogue.map((m) => (
        <div key={m.version}>
          <strong>
            {m.author} · {dateText(m.day)}
          </strong>
          <p>{m.text}</p>
          {m.replyBy && (
            <small>
              {l.replyBy} · {dateText(m.replyBy)}
            </small>
          )}
        </div>
      ))}
    </section>
  );
}
type Props = {
  tenant: string;
  actor: string;
  id: string;
  version: number;
  language: Language;
  done: () => void;
} & (
  | { answer: true; order?: never; cancel?: never }
  | { answer?: false; order: Orders[number]; cancel: () => void }
);
type Draft = { reason: string; replyBy: string };
const empty: Draft = { reason: "", replyBy: "" };
function recover(key: string): Draft {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      v &&
      typeof v === "object" &&
      "reason" in v &&
      typeof v.reason === "string" &&
      "replyBy" in v &&
      typeof v.replyBy === "string"
    )
      return { reason: v.reason, replyBy: v.replyBy };
  } catch {
    /* Draft storage is optional. */
  }
  return empty;
}
export function hasQuestion(actor: string, tenant: string, question: string) {
  const d = recover(reportKey(actor, tenant, "question", question));
  return !!d.reason || !!d.replyBy;
}
export function Clarification({
  id,
  version,
  tenant,
  actor,
  language,
  answer = false,
  order,
  cancel,
  done,
}: Props) {
  const l = queueLabels[language];
  const key = reportKey(
    actor,
    tenant,
    answer ? "answer" : "question",
    id + ":" + version,
  );
  const [draft, set] = useState(() => recover(key)),
    [open, toggle] = useState(true);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
    title.current?.scrollIntoView({ block: "start" });
  }, []);
  const [status, notify] = useState<
    | "invalid"
    | "draft"
    | "changed"
    | "replyFail"
    | "denied"
    | "offline"
    | "askFail"
    | undefined
  >(draft.reason || draft.replyBy ? "draft" : undefined);
  const pending = useRef<AbortController | null>(null),
    command = useRef("");
  const [busy, wait] = useState(false);
  useEffect(() => () => pending.current?.abort(), []);
  function edit(next: Draft) {
    set(next);
    notify(undefined);
    command.current = "";
    try {
      if (!next.replyBy && !next.reason) sessionStorage.removeItem(key);
      else {
        sessionStorage.setItem(key, JSON.stringify(next));
        notify("draft");
      }
    } catch {
      /* Keep the form editable even in private mode. */
    }
  }
  async function send() {
    if (pending.current || busy) return;
    const reason = draft.reason.trim();
    if (
      !reason ||
      (!answer &&
        (!draft.replyBy || draft.replyBy < todayAt(new Date().toISOString())))
    ) {
      notify("invalid");
      return;
    }
    if (!navigator.onLine) {
      notify("offline");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    wait(true);
    notify(undefined);
    try {
      const session = await readSession(signal);
      signal.throwIfAborted();
      if (session.kind === "unavailable") throw Error();
      if (
        session.kind !== "authenticated" ||
        session.actor !== actor ||
        (answer
          ? !session.workScopes?.some(
              (x) => x.tenantId === tenant && x.role === "ENG",
            )
          : !session.directorTenants?.includes(tenant))
      ) {
        notify("denied");
        return;
      }
      selectReportScope(actor, tenant);
      command.current ||= crypto.randomUUID();
      const base = {
        id,
        tenantId: tenant,
        commandKey: command.current,
        reason,
        expectedVersion: version,
      };
      const result = await access.writeRequests(
        answer
          ? { ...base, kind: "ANSWER" }
          : { ...base, kind: "ASK", replyBy: draft.replyBy },
        signal,
      );
      signal.throwIfAborted();
      if (!result.ok) {
        if (result.status >= 500) throw Error();
        notify(
          result.status === 409
            ? "changed"
            : result.status === 422
              ? "invalid"
              : "denied",
        );
        return;
      }
      edit(empty);
      toggle(false);
      done();
    } catch (error) {
      if (!signal.aborted)
        notify(
          error instanceof AuthInterruption && error.state === "denied"
            ? "denied"
            : !navigator.onLine
              ? "offline"
              : answer
                ? "replyFail"
                : "askFail",
        );
    } finally {
      if (!signal.aborted) {
        wait(false);
        pending.current = null;
      }
    }
  }
  if (!open) return <button onClick={() => toggle(true)}>{l.reply}</button>;
  const line = order?.lines[0];
  const message = (
    <>
      <label>
        {answer ? l.answerText : l.question}
        <textarea
          required
          maxLength={500}
          rows={3}
          value={draft.reason}
          onChange={(e) => edit({ ...draft, reason: e.target.value })}
        />
      </label>
      <div role="status">{status && l[status]}</div>
    </>
  );
  const submit = (
    <button
      className={s.primary}
      disabled={busy || status === "changed" || status === "denied"}
    >
      {answer ? l.reply : l.ask}
    </button>
  );
  return (
    <form
      data-clarify={answer ? "answer" : "ask"}
      className={s.clarify}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {order && line ? (
        <>
          <div className={s.questionHead}>
            <button
              type="button"
              className={s.back}
              disabled={busy}
              onClick={cancel}
            >
              {l.toOrder}
            </button>
            <h1 ref={title} tabIndex={-1}>
              {l.discuss}
            </h1>
            <span>{l.pending}</span>
          </div>
          <fieldset disabled={busy} className={s.editQuestion}>
            <h2>
              {l.demand} {line.quantity.replace(".", ",")} {line.unit} ·{" "}
              {line.name}
              {order.lines.length > 1 && " +" + (order.lines.length - 1)}
            </h2>
            <small>
              {order.project} · {order.recipient}
            </small>
            <div>
              <strong>{l.quick}</strong>
              <button
                className={s.prompt}
                type="button"
                onClick={() => edit({ ...draft, reason: l.prompt })}
              >
                {l.prompt}
              </button>
            </div>
            {message}
            <label>
              {l.replyBy}
              <DateLanguage.Provider value={language}>
                <DateField
                  name="replyBy"
                  required
                  value={draft.replyBy}
                  onValue={(replyBy) => edit({ ...draft, replyBy })}
                />
              </DateLanguage.Provider>
            </label>
          </fieldset>
          <fieldset disabled={busy} className={s.sendQuestion}>
            <h2>{l.to}</h2>
            <strong>{l.author}</strong>
            <small>{order.project}</small>
            <p>{l.afterReply}</p>
            {submit}
            <button
              className={s.cancel}
              type="button"
              onClick={() => {
                edit(empty);
                cancel?.();
              }}
            >
              {l.cancel}
            </button>
          </fieldset>
        </>
      ) : (
        <fieldset disabled={busy}>
          {message}
          {submit}
        </fieldset>
      )}
    </form>
  );
}
