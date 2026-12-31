"use client";

import { EmployeeRecovery } from "./employee-recovery";
import Link from "next/link";
import { Button, Input } from "@build-control/ui";
import { FeedbackMessage } from "@build-control/ui/overlay";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./login.module.css";
import { PasswordInput } from "./password-input";

import {
  trustedHttps,
  readSession,
  request,
  type Session,
  AuthInterruption,
} from "./auth-request";
import { useAuthGuard } from "./auth-boundary";

type ErrorKey =
  | "unavailable"
  | "invalid"
  | "limited"
  | "invalidRequest"
  | "invalidCurrent"
  | "passwordMismatch";
export type LoginLabels = Record<
  | ErrorKey
  | "recover"
  | "recoveryHelp"
  | "code"
  | "back"
  | "recoveryDone"
  | "badRecovery"
  | "checking"
  | "email"
  | "emailPlaceholder"
  | "passwordPlaceholder"
  | "showPassword"
  | "hidePassword"
  | "emailRequired"
  | "passwordRequired"
  | "password"
  | "submit"
  | "logout"
  | "revokeAll"
  | "httpsRequired"
  | "retry"
  | "signedIn"
  | "scopePending"
  | "projectTitle"
  | "homeTitle"
  | "inboxTitle"
  | "reportsTitle"
  | "storageTitle"
  | "brigadesTitle"
  | "accessTitle"
  | "changePassword"
  | "currentPassword"
  | "newPassword"
  | "confirmPassword"
  | "passwordChangeNotice"
  | "passwordChanged"
  | "cancelPasswordChange",
  string
>;

export function LoginForm({
  labels,
  configured,
}: {
  labels: LoginLabels;
  configured: boolean;
}) {
  const [recovering, setRecovering] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const [session, setSession] = useState<Session>({ kind: "checking" });
  const report = useAuthGuard(session.kind === "authenticated");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [invalidFields, setInvalidFields] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const active = useRef<AbortController | null>(null);
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    void readSession(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setSession(result);
          active.current = null;
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          active.current = null;
          if (!report(error)) setSession({ kind: "unavailable" });
        }
      });
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [report]);

  async function operate(
    operation: "login" | "logout" | "revoke-all" | "retry",
  ) {
    if (active.current || !trustedHttps()) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError(null);
    setPasswordChanged(false);
    setRecovered(false);
    try {
      if (operation === "login") {
        if (!email.current || !password.current) return;
        const body = {
          email: email.current.value,
          password: password.current.value,
        };
        password.current.value = "";
        const response = await request("login", controller.signal, body);
        if (!response.ok) {
          if (!controller.signal.aborted) {
            setError(
              response.status === 401
                ? "invalid"
                : response.status === 429
                  ? "limited"
                  : response.status === 400
                    ? "invalidRequest"
                    : "unavailable",
            );
          }
          return;
        }
      } else if (operation === "logout" || operation === "revoke-all") {
        const response = await request(operation, controller.signal, {});
        if (response.status === 401) throw new AuthInterruption("expired");
        if (!response.ok) throw new Error("Logout failed");
      }
      const result = await readSession(controller.signal);
      if (!controller.signal.aborted) {
        setSession(result);
        setChangingPassword(false);
        if (
          (operation === "login" && result.kind !== "authenticated") ||
          ((operation === "logout" || operation === "revoke-all") &&
            result.kind !== "anonymous")
        ) {
          setError("unavailable");
        }
      }
    } catch (error) {
      if (!controller.signal.aborted && !report(error)) {
        setSession({ kind: "unavailable" });
        setError("unavailable");
      }
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (session.kind !== "authenticated" || active.current || !trustedHttps()) {
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    const confirmation = String(data.get("confirmPassword") ?? "");
    form.reset();
    setError(null);
    if (newPassword !== confirmation) {
      setError("passwordMismatch");
      return;
    }

    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    try {
      const response = await request("change-password", controller.signal, {
        currentPassword,
        newPassword,
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        if (response.status === 401) {
          throw new AuthInterruption("expired");
        } else {
          setError(
            response.status === 422
              ? "invalidCurrent"
              : response.status === 429
                ? "limited"
                : response.status === 400
                  ? "invalidRequest"
                  : "unavailable",
          );
        }
        return;
      }
      const result = await readSession(controller.signal);
      if (!controller.signal.aborted) {
        setChangingPassword(false);
        setSession(result);
        if (result.kind === "anonymous") setPasswordChanged(true);
        else setError("unavailable");
      }
    } catch (error) {
      if (!controller.signal.aborted && !report(error)) {
        setChangingPassword(false);
        setSession({ kind: "unavailable" });
        setError("unavailable");
      }
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInvalidFields(true);
    if (!event.currentTarget.checkValidity()) {
      event.currentTarget
        .querySelector<HTMLInputElement>("input:invalid")
        ?.focus();
      return;
    }
    if (session.kind === "anonymous") void operate("login");
  }

  if (session.kind === "authenticated") {
    return (
      <div className={styles.form}>
        <p role="status">{labels.signedIn}</p>
        <strong>{session.displayName}</strong>
        {session.workScopes?.length ? (
          <Link prefetch={false} href="/brigades">
            {labels.brigadesTitle}
          </Link>
        ) : null}
        {session.storageTenants?.length ? (
          <Link prefetch={false} href="/storage">
            {labels.storageTitle}
          </Link>
        ) : null}
        {session.storageTenants?.length || session.workScopes?.length ? (
          <>
            <Link prefetch={false} href="/home">
              {labels.homeTitle}
            </Link>
            <Link prefetch={false} href="/inbox">
              {labels.inboxTitle}
            </Link>
            <Link prefetch={false} href="/reports">
              {labels.reportsTitle}
            </Link>
          </>
        ) : null}
        {session.directorTenants?.length ? (
          <>
            <Link prefetch={false} href="/projects">
              {labels.projectTitle}
            </Link>
            <Link prefetch={false} href="/access">
              {labels.accessTitle}
            </Link>
          </>
        ) : (
          <p>{labels.scopePending}</p>
        )}
        {error && <p role="alert">{labels[error]}</p>}
        <Button loading={busy} onClick={() => void operate("logout")}>
          {labels.logout}
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void operate("revoke-all")}
        >
          {labels.revokeAll}
        </Button>
        {changingPassword ? (
          <form className={styles.form} method="post" onSubmit={changePassword}>
            <p>{labels.passwordChangeNotice}</p>
            <Input
              name="currentPassword"
              label={labels.currentPassword}
              type="password"
              autoComplete="current-password"
              minLength={12}
              maxLength={128}
              required
              disabled={busy}
            />
            <Input
              name="newPassword"
              label={labels.newPassword}
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              disabled={busy}
            />
            <Input
              name="confirmPassword"
              label={labels.confirmPassword}
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              disabled={busy}
            />
            <Button type="submit" loading={busy} disabled={busy}>
              {labels.changePassword}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setChangingPassword(false);
                setError(null);
              }}
            >
              {labels.cancelPasswordChange}
            </Button>
          </form>
        ) : (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setChangingPassword(true);
              setError(null);
            }}
          >
            {labels.changePassword}
          </Button>
        )}
      </div>
    );
  }

  if (configured && session.kind === "anonymous" && recovering) {
    return (
      <EmployeeRecovery
        labels={labels}
        onClose={(success) => {
          setRecovering(false);
          setRecovered(success);
        }}
      />
    );
  }
  const disabled = session.kind !== "anonymous" || busy;
  return (
    <form className={styles.form} method="post" noValidate onSubmit={submit}>
      {session.kind === "unavailable" ? (
        <div role="status">
          <FeedbackMessage tone="error" title={labels.unavailable} />
        </div>
      ) : error ? (
        <div role="alert">
          <FeedbackMessage
            tone={error === "limited" ? "warning" : "error"}
            title={labels[error]}
          />
        </div>
      ) : null}
      <Input
        ref={email}
        label={labels.email}
        placeholder={labels.emailPlaceholder}
        error={
          invalidFields && !email.current?.validity.valid
            ? email.current?.value
              ? labels.invalidRequest
              : labels.emailRequired
            : undefined
        }
        onInput={() => setInvalidFields(false)}
        type="email"
        autoComplete="username"
        maxLength={254}
        required
        disabled={disabled}
      />
      <PasswordInput
        key={busy ? "pending" : "entry"}
        showLabel={labels.showPassword}
        hideLabel={labels.hidePassword}
        ref={password}
        label={labels.password}
        placeholder={labels.passwordPlaceholder}
        error={
          invalidFields && !password.current?.validity.valid
            ? password.current?.value
              ? labels.invalidRequest
              : labels.passwordRequired
            : undefined
        }
        onInput={() => setInvalidFields(false)}
        autoComplete="current-password"
        minLength={12}
        maxLength={128}
        required
        disabled={disabled}
      />
      <Button type="submit" disabled={disabled} loading={busy}>
        {labels.submit}
      </Button>
      {configured && session.kind === "anonymous" && (
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => {
            setError(null);
            setRecovering(true);
            setPasswordChanged(false);
          }}
        >
          {labels.recover}
        </Button>
      )}
      {recovered && <p role="status">{labels.recoveryDone}</p>}
      {passwordChanged && <p role="status">{labels.passwordChanged}</p>}
      {session.kind === "checking" && <p role="status">{labels.checking}</p>}
      {session.kind === "insecure" && (
        <p role="status">{labels.httpsRequired}</p>
      )}
      {session.kind === "unavailable" && (
        <>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void operate("retry")}
          >
            {labels.retry}
          </Button>
        </>
      )}
    </form>
  );
}
