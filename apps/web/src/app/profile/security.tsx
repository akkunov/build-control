import { useEffect, useRef, useState, type FormEvent } from "react";
import { PasswordInput } from "../login/password-input";
import { AuthInterruption, readSession, request } from "../login/auth-request";
import { Group, Row, Note, Columns } from "./parts";
import type { Context } from "./model";
import s from "./profile.module.css";

type Operation = "change-password" | "logout" | "revoke-all";
function Confirm({ c, operation }: { c: Context; operation: Operation }) {
  const { l, w, go, strings, back, finish, lock, drafts, profile } = c;
  const password = operation === "change-password",
    all = operation === "revoke-all";
  const [error, tell] = useState(""),
    [busy, wait] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function run(credentials?: {
    currentPassword: string;
    newPassword: string;
  }) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const signal = controller.signal;
    wait(true);
    lock(true);
    tell("");
    let sent = false;
    try {
      const current = await readSession(signal);
      signal.throwIfAborted();
      if (current.kind === "unavailable") {
        tell(l.error);
        return;
      }
      if (current.kind !== "authenticated") {
        finish("expired");
        return;
      }
      if (current.actor !== profile.actorId) {
        finish("different");
        return;
      }
      sent = true;
      const response = await request(operation, signal, credentials ?? {});
      signal.throwIfAborted();
      if (response.status === 401) {
        finish("expired");
        return;
      }
      if (response.status === 429) {
        tell(strings.limited);
        return;
      }
      if (password && response.status === 422) {
        tell(strings.invalidCurrent);
        return;
      }
      if (password && response.status === 400) {
        tell(l.passwordRule);
        return;
      }
      if (!response.ok) {
        finish("unknown");
        return;
      }
      const result = await readSession(signal);
      signal.throwIfAborted();
      if (result.kind !== "anonymous") {
        finish("unknown");
        return;
      }
      finish(password ? "passwordChanged" : all ? "allOk" : "logoutOk");
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof AuthInterruption && e.state === "denied")
        finish("denied");
      else if (sent) finish("unknown");
      else tell(navigator.onLine ? l.error : l.offline);
    } finally {
      lock(false);
      if (!signal.aborted) {
        active.current = null;
        wait(false);
      }
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      values = new FormData(form);
    const currentPassword = String(values.get("currentPassword") ?? ""),
      newPassword = String(values.get("newPassword") ?? ""),
      repeat = String(values.get("confirmPassword") ?? "");
    form.reset();
    if (
      [currentPassword, newPassword].some(
        (v) => v.length < 12 || v.length > 128,
      )
    ) {
      tell(l.passwordRule);
      return;
    }
    if (newPassword !== repeat) {
      tell(strings.passwordMismatch);
      return;
    }
    if (newPassword === currentPassword) {
      tell(l.same);
      return;
    }
    void run({ currentPassword, newPassword });
  }
  const warning = (!drafts || drafts.length > 0) && (
    <>
      <Note title={c.draftLabel} warn>
        {l.outWarning}
      </Note>
      <button disabled={busy} className={s.button} onClick={() => go("drafts")}>
        {w.drafts}
      </button>
    </>
  );
  const message = error && (
    <p className={s.error} role="alert">
      {error}
    </p>
  );
  const cancel = (
    <button type="button" className={s.button} disabled={busy} onClick={back}>
      {l.cancel}
    </button>
  );
  if (password)
    return (
      <Columns
        c={c}
        main={
          <>
            {warning}
            <form
              onSubmit={submit}
              className={s.form}
              aria-busy={busy}
              noValidate
            >
              {(
                ["currentPassword", "newPassword", "confirmPassword"] as const
              ).map((key) => (
                <PasswordInput
                  key={key}
                  label={strings[key]}
                  name={key}
                  autoComplete={
                    key === "currentPassword"
                      ? "current-password"
                      : "new-password"
                  }
                  required
                  maxLength={128}
                  minLength={12}
                  disabled={busy}
                  showLabel={strings.showPassword}
                  hideLabel={strings.hidePassword}
                />
              ))}
              {message}
              <button type="submit" className={s.primary} disabled={busy}>
                {busy ? l.loading : strings.changePassword}
              </button>
              {cancel}
            </form>
          </>
        }
        side={
          <>
            <Note title={l.login} warn>
              {strings.passwordChangeNotice}
            </Note>
            <Note title={strings.newPassword}>{l.passwordRule}</Note>
            <Group>
              <Row title={l.forgot} icon="help" to={() => go("forgot")} />
            </Group>
          </>
        }
      />
    );
  return (
    <Columns
      c={c}
      main={
        <>
          <Note title={all ? l.all : l.logout} warn>
            {all ? l.outAll : l.outHere}
          </Note>
          {warning}
          {message}
          {cancel}
          <button
            aria-busy={busy}
            className={s.danger}
            disabled={busy}
            onClick={() => void run()}
          >
            {busy ? l.loading : all ? l.all : l.logout}
          </button>
        </>
      }
      side={
        <Note title={l.me}>{profile.name + " · " + profile.organization}</Note>
      }
    />
  );
}

export function Security({ c }: { c: Context }) {
  const {
    l,
    wh,
    strings,
    place: { view },
    go,
  } = c;
  const exit = (
    <Group title={l.finish}>
      <Row
        title={wh ? l.logoutShort : l.logout}
        detail={l.outHere}
        icon="exit"
        to={() => go("logout")}
      />
      <Row title={l.all} detail={l.outAll} icon="all" to={() => go("all")} />
    </Group>
  );
  if (view === "password" || view === "logout" || view === "all")
    return (
      <Confirm
        key={view}
        c={c}
        operation={
          view === "password"
            ? "change-password"
            : view === "all"
              ? "revoke-all"
              : "logout"
        }
      />
    );
  if (view === "forgot" || view === "lost")
    return (
      <Columns
        c={c}
        main={
          <>
            <Note title={view === "forgot" ? l.forgot : l.lost} warn>
              {view === "forgot" ? l.forgotHint : l.lostHint}
            </Note>
            {view === "lost" && (
              <button className={s.danger} onClick={() => go("all")}>
                {l.all}
              </button>
            )}
            <button className={s.button} onClick={() => go("contact")}>
              {l.contact}
            </button>
          </>
        }
        side={<Note title={l.security}>{l.contactDir}</Note>}
      />
    );
  return (
    <Columns
      c={c}
      main={
        <>
          <Group title={l.entry}>
            <Row
              title={strings.changePassword}
              detail={strings.passwordChangeNotice}
              icon={wh ? "lock" : "check"}
              to={() => go("password")}
            />
            <Row
              title={l.lost}
              detail={l.securityHint}
              icon={wh ? "shield" : "warn"}
              to={() => go("lost")}
            />
          </Group>
          {exit}
        </>
      }
      side={
        <>
          <Note title={c.draftLabel} warn>
            {l.draftNote}
          </Note>
          <Group title={l.help}>
            <Row title={l.data} icon="id" to={() => go("data")} />
            <Row title={l.forgot} icon="help" to={() => go("forgot")} />
            <Row
              title={l.connection}
              icon="check"
              to={() => go("connection")}
            />
            <Row title={c.w.drafts} icon="doc" to={() => go("drafts")} />
          </Group>
        </>
      }
    />
  );
}
