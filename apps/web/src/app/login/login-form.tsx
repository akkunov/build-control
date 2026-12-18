"use client";

import { Button, Input } from "@build-control/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./login.module.css";
import { PasswordInput } from "./password-input";

type ErrorKey =
  | "unavailable"
  | "invalid"
  | "limited"
  | "invalidRequest"
  | "invalidCurrent"
  | "passwordMismatch";
export type LoginLabels = Record<
  | ErrorKey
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
  | "changePassword"
  | "currentPassword"
  | "newPassword"
  | "confirmPassword"
  | "passwordChangeNotice"
  | "passwordChanged"
  | "cancelPasswordChange",
  string
>;
type Session =
  | { kind: "checking" | "insecure" | "unavailable" | "anonymous" }
  | { kind: "authenticated"; displayName: string };

function localHttps() {
  return (
    location.protocol === "https:" &&
    (location.hostname === "localhost" || location.hostname === "127.0.0.1")
  );
}

async function request(
  operation: "session" | "login" | "logout" | "revoke-all" | "change-password",
  signal: AbortSignal,
  body?: object,
) {
  if (!localHttps()) throw new Error("HTTPS required");
  return fetch("/api/v1/auth/" + operation, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal,
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
}

async function readSession(signal: AbortSignal): Promise<Session> {
  if (!localHttps()) return { kind: "insecure" };
  try {
    const response = await request("session", signal);
    if (response.status === 401) {
      const data = await response.json();
      if (data?.error === "UNAUTHORIZED") return { kind: "anonymous" };
    }
    if (response.ok) {
      const data = await response.json();
      if (
        typeof data?.principal?.id === "string" &&
        typeof data.principal.displayName === "string"
      ) {
        return {
          kind: "authenticated",
          displayName: data.principal.displayName,
        };
      }
    }
  } catch {
    // Never display native errors or response details.
  }
  return { kind: "unavailable" };
}

export function LoginForm({ labels }: { labels: LoginLabels }) {
  const [session, setSession] = useState<Session>({ kind: "checking" });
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
    void readSession(controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        setSession(result);
        active.current = null;
      }
    });
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, []);

  async function operate(
    operation: "login" | "logout" | "revoke-all" | "retry",
  ) {
    if (active.current || !localHttps()) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError(null);
    setPasswordChanged(false);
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
    } catch {
      if (!controller.signal.aborted) {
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
    if (session.kind !== "authenticated" || active.current || !localHttps()) {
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
          setChangingPassword(false);
          setSession({ kind: "anonymous" });
          setError("unavailable");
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
    } catch {
      if (!controller.signal.aborted) {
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
        <p>{labels.scopePending}</p>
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

  const disabled = session.kind !== "anonymous" || busy;
  return (
    <form className={styles.form} method="post" noValidate onSubmit={submit}>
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
      {passwordChanged && <p role="status">{labels.passwordChanged}</p>}
      {session.kind === "checking" && <p role="status">{labels.checking}</p>}
      {session.kind === "insecure" && (
        <p role="status">{labels.httpsRequired}</p>
      )}
      {session.kind === "unavailable" && (
        <>
          <p role="status">{labels.unavailable}</p>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void operate("retry")}
          >
            {labels.retry}
          </Button>
        </>
      )}
      {error && session.kind !== "unavailable" && (
        <p role="alert">{labels[error]}</p>
      )}
    </form>
  );
}
