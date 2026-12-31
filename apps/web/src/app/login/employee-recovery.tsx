"use client";

import { Button, Input } from "@build-control/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { domainAuth } from "./auth-request";
import { useAuthGuard } from "./auth-boundary";
import type { LoginLabels } from "./login-form";
import styles from "./login.module.css";

export function EmployeeRecovery({
  labels,
  onClose,
}: {
  labels: LoginLabels;
  onClose: (success: boolean) => void;
}) {
  const report = useAuthGuard(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password") ?? "");
    if (password !== fields.get("confirmPassword")) {
      setError(labels.passwordMismatch);
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    form.reset();
    try {
      const response = await domainAuth.redeem(
        { code: String(fields.get("code") ?? ""), password },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (response.ok) onClose(true);
      else
        setError(
          response.status === 429
            ? labels.limited
            : response.status >= 500
              ? labels.unavailable
              : labels.badRecovery,
        );
    } catch (problem) {
      if (!controller.signal.aborted && !report(problem))
        setError(labels.unavailable);
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <form method="post" className={styles.form} onSubmit={submit}>
      <p>{labels.recoveryHelp}</p>
      <Input
        name="code"
        label={labels.code}
        type="password"
        required
        pattern="[a-f0-9]{64}"
        autoComplete="off"
        minLength={64}
        maxLength={64}
        disabled={busy}
      />
      <Input
        name="password"
        label={labels.newPassword}
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={128}
        disabled={busy}
        required
      />
      <Input
        name="confirmPassword"
        label={labels.confirmPassword}
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={128}
        disabled={busy}
        required
      />
      {error && <p role="alert">{error}</p>}
      <Button type="submit" disabled={busy} loading={busy}>
        {labels.recover}
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={busy}
        onClick={() => onClose(false)}
      >
        {labels.back}
      </Button>
    </form>
  );
}
