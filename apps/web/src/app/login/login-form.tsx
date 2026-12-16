"use client";

import { Button, Input } from "@build-control/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./login.module.css";

type ErrorKey = "unavailable" | "invalid" | "limited" | "invalidRequest";
export type LoginLabels = Record<
  | ErrorKey
  | "checking"
  | "email"
  | "password"
  | "submit"
  | "logout"
  | "revokeAll"
  | "httpsRequired"
  | "retry"
  | "signedIn"
  | "scopePending",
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
  operation: "session" | "login" | "logout" | "revoke-all",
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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      </div>
    );
  }

  const disabled = session.kind !== "anonymous" || busy;
  return (
    <form className={styles.form} method="post" onSubmit={submit}>
      <Input
        ref={email}
        label={labels.email}
        type="email"
        autoComplete="username"
        maxLength={254}
        required
        disabled={disabled}
      />
      <Input
        ref={password}
        label={labels.password}
        type="password"
        autoComplete="current-password"
        minLength={12}
        maxLength={128}
        required
        disabled={disabled}
      />
      <Button type="submit" disabled={disabled} loading={busy}>
        {labels.submit}
      </Button>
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
