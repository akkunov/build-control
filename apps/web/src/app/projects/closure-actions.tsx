import { useState, useEffect, useRef } from "react";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import { DateField, DateLanguage } from "../date-field";
import { reportKey, selectReportScope } from "../brigades/queue";
import type { InboxPage } from "../inbox/inbox";
import { dateText, todayAt } from "../requests/queue-model";
import { closureLabels, type Language } from "./closure-labels";
import s from "./closure.module.css";

type Origin = "ENG" | "WH";
type Event =
  "ASK_CLOSURE" | "REJECT_CLOSURE" | "REQUEST_CLOSURE" | "ANSWER_CLOSURE";
type Payload =
  | {
      kind: "REQUEST_CLOSURE" | "ANSWER_CLOSURE";
      origin: Origin;
      reason: string;
    }
  | { kind: "ASK_CLOSURE"; replyBy: string; reason: string }
  | { kind: "REJECT_CLOSURE"; reason: string }
  | { kind: "CLOSE_PROJECT"; confirmed: true; reason?: string };
export type ActionContext = {
  tenant: string;
  actor: string;
  project: { id: string; name: string; version: number };
  language: Language;
  refresh: () => void;
};
type State = "denied" | "conflict" | "failed" | "offline" | "invalid" | "busy";
export function useClosureCommand({
  actor,
  tenant,
  project,
  language,
  refresh,
}: ActionContext) {
  const l = closureLabels[language];
  const [status, show] = useState<State>();
  const current = useRef<AbortController | null>(null);
  const command = useRef<{ body: string; key: string } | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  const busy = status === "busy",
    locked = status === "denied" || status === "conflict";
  async function submit(input: Payload, done: () => void) {
    if (current.current || busy || locked) return;
    if (!navigator.onLine) {
      show("offline");
      return;
    }
    const c = new AbortController();
    current.current = c;
    show("busy");
    try {
      const session = await readSession(c.signal);
      c.signal.throwIfAborted();
      const role = "origin" in input ? input.origin : "DIR";
      if (session.kind === "unavailable") throw Error();
      if (
        session.kind !== "authenticated" ||
        session.actor !== actor ||
        !(role === "WH"
          ? session.warehouseTenants?.includes(tenant)
          : role === "ENG"
            ? session.workScopes?.some(
                (x) => x.tenantId === tenant && x.role === "ENG",
              )
            : session.directorTenants?.includes(tenant))
      ) {
        show("denied");
        return;
      }
      selectReportScope(actor, tenant);
      const data = {
        ...input,
        tenantId: tenant,
        projectId: project.id,
        expectedVersion: project.version,
      };
      const body = JSON.stringify(data);
      if (command.current?.body !== body)
        command.current = { body, key: crypto.randomUUID() };
      const result = await access.writeProject(
        { ...data, commandKey: command.current.key },
        c.signal,
      );
      c.signal.throwIfAborted();
      if (!result.ok) {
        show(
          result.status === 409
            ? "conflict"
            : result.status === 422
              ? "invalid"
              : result.status >= 500
                ? "failed"
                : "denied",
        );
        return;
      }
      command.current = null;
      show(undefined);
      done();
    } catch (error) {
      if (!c.signal.aborted)
        show(
          error instanceof AuthInterruption && error.state === "denied"
            ? "denied"
            : navigator.onLine
              ? "failed"
              : "offline",
        );
    } finally {
      if (!c.signal.aborted) current.current = null;
    }
  }
  return {
    busy,
    locked,
    submit,
    attempt: status === "failed",
    feedback: status && (
      <div className={s.feedback} role={busy ? "status" : "alert"}>
        {l[status]}
        {locked && (
          <button type="button" className={s.secondary} onClick={refresh}>
            {l.refresh}
          </button>
        )}
      </div>
    ),
  };
}

type Draft = { reason: string; day: string };
const empty = { reason: "", day: "" };
function readDraft(key: string): Draft {
  try {
    const d: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      typeof d === "object" &&
      d &&
      "reason" in d &&
      typeof d.reason === "string" &&
      "day" in d &&
      typeof d.day === "string"
    )
      return { reason: d.reason, day: d.day };
  } catch {
    /* The user can still edit the form without storage. */
  }
  return empty;
}
export function ClosingForm({
  kind,
  role,
  to,
  cancel,
  done,
  ...context
}: ActionContext & {
  kind: Event;
  role: Origin;
  to: string;
  cancel?: () => void;
  done: () => void;
}) {
  const { tenant, actor, project, language } = context;
  const l = closureLabels[language];
  const action = useClosureCommand(context);
  const key = reportKey(
    actor,
    tenant,
    kind + role,
    project.id + ":" + project.version,
  );
  const [draft, set] = useState(() => readDraft(key));
  const [saved, mark] = useState(!!draft.reason || !!draft.day);
  const [invalid, warn] = useState(false);
  function edit(d: Draft) {
    set(d);
    warn(false);
    mark(false);
    try {
      if (!d.reason && !d.day) sessionStorage.removeItem(key);
      else {
        sessionStorage.setItem(key, JSON.stringify(d));
        mark(true);
      }
    } catch {
      /* Saving is optional. */
    }
  }
  const ask = kind === "ASK_CLOSURE",
    reject = kind === "REJECT_CLOSURE",
    answer = kind === "ANSWER_CLOSURE";
  const prompt = ask ? l.prompt : l.rejection;
  const text = ask
    ? l.question
    : reject
      ? l.rejectReason
      : answer
        ? l.answer
        : l.reason;
  const send = ask ? l.sendAsk : reject ? l.deny : answer ? l.reply : l.send;
  return (
    <form
      className={s.columns}
      data-closing-form={kind}
      onSubmit={(e) => {
        e.preventDefault();
        const reason = draft.reason.trim();
        if (
          !reason ||
          (ask && (!draft.day || draft.day < todayAt(new Date().toISOString())))
        ) {
          warn(true);
          return;
        }
        const payload: Payload =
          kind === "ASK_CLOSURE"
            ? { kind, reason, replyBy: draft.day }
            : kind === "REJECT_CLOSURE"
              ? { kind, reason }
              : { kind, reason, origin: role };
        void action.submit(payload, () => {
          edit(empty);
          done();
        });
      }}
    >
      <div className={s.card}>
        <h2>{l.close}</h2>
        <small>{project.name}</small>
        {(ask || reject) && (
          <div className={s.stack}>
            <b>{l.quick}</b>
            <button
              type="button"
              className={s.hint}
              disabled={action.busy}
              onClick={() => edit({ ...draft, reason: prompt })}
            >
              {prompt}
            </button>
          </div>
        )}
        <label className={s.field}>
          {text}
          <textarea
            rows={3}
            required
            maxLength={500}
            value={draft.reason}
            disabled={action.busy}
            onChange={(e) => edit({ ...draft, reason: e.target.value })}
          />
        </label>
        {saved && <small role="status">{l.draft}</small>}
        {ask && (
          <label className={s.field}>
            {l.by}
            <DateLanguage.Provider value={language}>
              <DateField
                name="closureReplyBy"
                required
                value={draft.day}
                onValue={(day) => edit({ ...draft, day })}
              />
            </DateLanguage.Provider>
          </label>
        )}
        {invalid && <p role="alert">{l.invalid}</p>}
      </div>
      <div className={s.card}>
        <h2>{l.to}</h2>
        <strong>{to}</strong>
        <small>{project.name}</small>
        <p className={s.note}>
          {reject ? l.explain : ask ? l.requestNote : l.beforeSend}
        </p>
        {action.feedback}
        <button
          type="submit"
          className={reject ? s.danger : s.primary}
          disabled={action.busy || action.locked}
        >
          {action.attempt ? l.again : send}
        </button>
        {cancel && (
          <button
            className={s.back}
            disabled={action.busy}
            type="button"
            onClick={cancel}
          >
            {l.return}
          </button>
        )}
        {saved && (
          <button
            className={s.back}
            type="button"
            disabled={action.busy}
            onClick={() => edit(empty)}
          >
            {l.cleared}
          </button>
        )}
      </div>
    </form>
  );
}

type List = NonNullable<InboxPage["closures"]>;
export function StaffClosing({
  tenant,
  actor,
  language,
  role,
  projects,
  draftOnly,
  refresh,
}: Omit<ActionContext, "project"> & {
  role: Origin;
  projects: List;
  draftOnly: boolean;
}) {
  const l = closureLabels[language];
  const [selected, select] = useState("");
  const [result, sent] = useState("");
  const box = useRef<HTMLDetailsElement>(null);
  const choice = projects.find((r) => r.id === selected);
  useEffect(() => {
    if (draftOnly) return;
    const open = () => {
      const hash = location.hash.slice(1);
      if (!hash.startsWith("closing-") || !box.current) return;
      sent("");
      select(hash.slice(8));
      box.current.open = true;
      box.current.querySelector("summary")?.focus();
      box.current.scrollIntoView({ block: "start" });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [draftOnly]);
  const answering = choice?.kind === "ASK_CLOSURE";
  const submitted =
    choice?.kind === "REQUEST_CLOSURE" || choice?.kind === "ANSWER_CLOSURE";
  if (draftOnly && (!choice || submitted || choice.kind === "CLOSE_PROJECT"))
    return null;
  if (!projects.length && !result && !selected) return null;
  return (
    <details ref={box} data-staff-closing="" className={s.staff}>
      <summary>{l.title}</summary>
      <div className={s.stack}>
        {!draftOnly && (
          <label className={s.field}>
            {l.subject}
            <select
              value={selected}
              onChange={(e) => {
                select(e.target.value);
                sent("");
              }}
            >
              <option value="">
                {l.subject} · {projects.length}
              </option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.kind === "ASK_CLOSURE" ? " · " + l.received : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {!draftOnly && result && <p role="status">{result}</p>}
        {selected && !choice && <p role="status">{l.denied}</p>}
        {choice && (
          <>
            {!draftOnly && choice.kind && (
              <p className={s.note}>
                {choice.kind === "CLOSE_PROJECT"
                  ? l.closed
                  : answering
                    ? l.received
                    : submitted
                      ? l.sent
                      : l.rejected}
                {choice.reason && " · " + choice.reason}
                {choice.replyBy &&
                  " · " + l.by + " " + dateText(choice.replyBy)}
              </p>
            )}
            {!submitted && choice.kind !== "CLOSE_PROJECT" && (
              <ClosingForm
                actor={actor}
                tenant={tenant}
                language={language}
                project={choice}
                refresh={refresh}
                key={choice.id + ":" + choice.version}
                kind={answering ? "ANSWER_CLOSURE" : "REQUEST_CLOSURE"}
                role={role}
                to={l.director}
                done={() => {
                  sent(answering ? l.replySent : l.requestSent);
                  select("");
                  refresh();
                }}
              />
            )}
          </>
        )}
      </div>
    </details>
  );
}
