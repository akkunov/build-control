"use client";

import { Button, Input } from "@build-control/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./admin.module.css";
import { PasswordInput } from "../login/password-input";
import { AuthFrame, type AuthFrameProps } from "../login/auth-frame";

export type AdminLabels = Record<
  | "title"
  | "description"
  | "localOnly"
  | "users"
  | "organizations"
  | "organization"
  | "chooseOrganization"
  | "create"
  | "name"
  | "roles"
  | "dir"
  | "eng"
  | "brg"
  | "wh"
  | "active"
  | "inactive"
  | "selectUser"
  | "noUsers"
  | "noOrganizations"
  | "roleChange"
  | "deactivate"
  | "revoke"
  | "issue"
  | "code"
  | "codeNotice"
  | "clearCode"
  | "recover"
  | "newPassword"
  | "back"
  | "done"
  | "confirm"
  | "verified"
  | "nextUsers"
  | "nextOrganizations"
  | "firstPage"
  | "refresh"
  | "currentRoles"
  | "noRoles"
  | "actionError"
  | "recoveryDone"
  | "checking"
  | "email"
  | "emailPlaceholder"
  | "passwordPlaceholder"
  | "showPassword"
  | "hidePassword"
  | "password"
  | "submit"
  | "logout"
  | "httpsRequired"
  | "unavailable"
  | "invalid"
  | "limited"
  | "invalidRequest"
  | "retry",
  string
>;
const roles = ["DIR", "ENG", "BRG", "WH"] as const;
type Role = (typeof roles)[number];
type Organization = { id: string; name: string };
type User = Organization & { email: string; active: boolean; roles: Role[] };
type Directory = {
  users: User[];
  organizations: Organization[];
  nextUser: string | null;
  nextOrganization: string | null;
};
type Session = "checking" | "insecure" | "unavailable" | "anonymous" | "admin";
type Query = { after?: string; organizationAfter?: string; tenantId?: string };
type Operation =
  | "login"
  | "session"
  | "directory"
  | "create-user"
  | "set-roles"
  | "deactivate"
  | "revoke-user"
  | "issue-recovery"
  | "redeem"
  | "logout";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function organization(value: unknown): value is Organization {
  return (
    record(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string"
  );
}
function user(value: unknown): value is User {
  return (
    organization(value) &&
    "email" in value &&
    typeof value.email === "string" &&
    "active" in value &&
    typeof value.active === "boolean" &&
    "roles" in value &&
    Array.isArray(value.roles) &&
    value.roles.every((role: unknown) =>
      roles.some((allowed) => allowed === role),
    )
  );
}
function directory(value: unknown): value is Directory {
  return (
    record(value) &&
    Array.isArray(value.users) &&
    value.users.every(user) &&
    Array.isArray(value.organizations) &&
    value.organizations.every(organization) &&
    (value.nextUser === null || typeof value.nextUser === "string") &&
    (value.nextOrganization === null ||
      typeof value.nextOrganization === "string")
  );
}
function httpsLocal() {
  return (
    location.protocol === "https:" &&
    ["127.0.0.1", "localhost"].includes(location.hostname)
  );
}
async function request(
  operation: Operation,
  body: object,
  signal: AbortSignal,
) {
  if (!httpsLocal()) throw new Error("HTTPS required");
  return fetch("/api/v1/admin-auth/" + operation, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}
async function sessionStatus(signal: AbortSignal): Promise<Session> {
  if (!httpsLocal()) return "insecure";
  try {
    const response = await request("session", {}, signal);
    const value: unknown = await response.json();
    if (response.status === 401 && record(value) && value.error === "DENIED") {
      return "anonymous";
    }
    if (response.ok && record(value) && typeof value.userId === "string") {
      return "admin";
    }
  } catch {
    // Redact underlying errors.
  }
  return "unavailable";
}
async function readDirectory(query: Query, signal: AbortSignal) {
  const response = await request("directory", query, signal);
  const value: unknown = await response.json();
  if (!response.ok || !directory(value))
    throw new Error("Directory unavailable");
  return value;
}

function RoleFields({
  labels,
  value,
  change,
  disabled,
}: {
  labels: AdminLabels;
  value: Role[];
  change: (roles: Role[]) => void;
  disabled: boolean;
}) {
  const names = {
    DIR: labels.dir,
    ENG: labels.eng,
    BRG: labels.brg,
    WH: labels.wh,
  };
  return (
    <fieldset className={styles.roles} disabled={disabled}>
      <legend>{labels.roles}</legend>
      {roles.map((role) => (
        <label key={role} className={styles.checkbox}>
          <input
            type="checkbox"
            checked={value.includes(role)}
            onChange={(event) =>
              change(
                event.target.checked
                  ? [...value, role]
                  : value.filter((item) => item !== role),
              )
            }
          />
          {names[role]}
        </label>
      ))}
    </fieldset>
  );
}

export function AdminPanel({
  labels,
  presentation,
}: {
  labels: AdminLabels;
  presentation: Omit<AuthFrameProps, "children">;
}) {
  const [session, setSession] = useState<Session>("checking");
  const [data, setData] = useState<Directory | null>(null);
  const [query, setQuery] = useState<Query>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [selected, setSelected] = useState("");
  const [createRoles, setCreateRoles] = useState<Role[]>([]);
  const [editRoles, setEditRoles] = useState<Role[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [verified, setVerified] = useState(false);
  const active = useRef<AbortController | null>(null);
  const user = data?.users.find((item) => item.id === selected);
  const names = {
    DIR: labels.dir,
    ENG: labels.eng,
    BRG: labels.brg,
    WH: labels.wh,
  };

  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    void (async () => {
      const result = await sessionStatus(controller.signal);
      if (result === "admin") {
        try {
          const list = await readDirectory({}, controller.signal);
          if (!controller.signal.aborted) {
            setData(list);
            setSession("admin");
          }
        } catch {
          if (!controller.signal.aborted) setSession("unavailable");
        }
      } else if (!controller.signal.aborted) {
        setSession(result);
      }
      if (!controller.signal.aborted) active.current = null;
    })();
    return () => active.current?.abort();
  }, []);

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (active.current || !httpsLocal()) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    setNotice("");
    setCode("");
    try {
      await operation(controller.signal);
    } catch {
      if (!controller.signal.aborted) setError(labels.actionError);
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  function failure(status: number) {
    return status === 429
      ? labels.limited
      : status === 401
        ? labels.invalid
        : status === 400
          ? labels.invalidRequest
          : labels.actionError;
  }

  async function refresh(next: Query, signal: AbortSignal) {
    const list = await readDirectory(next, signal);
    if (signal.aborted) return;
    setQuery(next);
    setData(list);
    setSelected("");
    setEditRoles([]);
    setConfirmed(false);
  }

  function submitAuthentication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (session !== "anonymous" || busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const body = recovery
      ? {
          code: String(fields.get("code") ?? ""),
          password: String(fields.get("password") ?? ""),
        }
      : {
          email: String(fields.get("email") ?? ""),
          password: String(fields.get("password") ?? ""),
        };
    form.reset();
    void run(async (signal) => {
      const response = await request(
        recovery ? "redeem" : "login",
        body,
        signal,
      );
      if (!response.ok) {
        if (!signal.aborted) setError(failure(response.status));
        return;
      }
      if (signal.aborted) return;
      if (recovery) {
        setRecovery(false);
        setNotice(labels.recoveryDone);
        return;
      }
      if ((await sessionStatus(signal)) !== "admin")
        throw new Error("Session unavailable");
      await refresh({}, signal);
      if (!signal.aborted) setSession("admin");
    });
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verified || !query.tenantId || createRoles.length === 0) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const body = {
      email: String(fields.get("email") ?? ""),
      displayName: String(fields.get("name") ?? ""),
      tenantId: query.tenantId,
      roles: createRoles,
      verified: true,
    };
    void run(async (signal) => {
      const response = await request("create-user", body, signal);
      if (!response.ok) {
        if (!signal.aborted) setError(failure(response.status));
        return;
      }
      const value: unknown = await response.json();
      if (!record(value) || typeof value.code !== "string")
        throw new Error("Code unavailable");
      if (!signal.aborted) {
        setCode(value.code);
        setNotice(labels.done);
        form.reset();
        setVerified(false);
        setCreateRoles([]);
      }
      await refresh(query, signal);
    });
  }

  function mutate(
    operation: "set-roles" | "deactivate" | "revoke-user" | "issue-recovery",
  ) {
    if (!user || !user.active || !confirmed) return;
    if (operation === "set-roles" && (!query.tenantId || !editRoles.length))
      return;
    const body =
      operation === "set-roles"
        ? {
            userId: user.id,
            tenantId: query.tenantId,
            roles: editRoles,
            confirmed: true,
          }
        : { userId: user.id, confirmed: true };
    void run(async (signal) => {
      const response = await request(operation, body, signal);
      if (!response.ok) {
        if (!signal.aborted) setError(failure(response.status));
        return;
      }
      const value: unknown = await response.json();
      if (signal.aborted) return;
      if (operation === "issue-recovery") {
        if (!record(value) || typeof value.code !== "string")
          throw new Error("Code unavailable");
        setCode(value.code);
      }
      setNotice(labels.done);
      await refresh(query, signal);
    });
  }

  if (session !== "admin") {
    const disabled = session !== "anonymous" || busy;
    return (
      <AuthFrame {...presentation}>
        <section className={styles.signIn}>
          <p className={styles.context}>{labels.title}</p>
          <h2
            className={
              recovery ? "bc-type-auth-heading-section" : styles.srOnly
            }
          >
            {recovery ? labels.recover : labels.submit}
          </h2>
          <form
            className={styles.form}
            method="post"
            onSubmit={submitAuthentication}
          >
            {recovery ? (
              <Input
                key="code"
                name="code"
                label={labels.code}
                required
                autoComplete="off"
                minLength={64}
                maxLength={64}
                disabled={disabled}
              />
            ) : (
              <Input
                key="email"
                placeholder={labels.emailPlaceholder}
                name="email"
                label={labels.email}
                type="email"
                autoComplete="username"
                required
                maxLength={254}
                disabled={disabled}
              />
            )}
            <PasswordInput
              showLabel={labels.showPassword}
              hideLabel={labels.hidePassword}
              placeholder={labels.passwordPlaceholder}
              key={recovery ? "new" : "current"}
              name="password"
              label={recovery ? labels.newPassword : labels.password}
              autoComplete={recovery ? "new-password" : "current-password"}
              minLength={12}
              maxLength={128}
              required
              disabled={disabled}
            />
            <Button type="submit" loading={busy} disabled={disabled}>
              {recovery ? labels.recover : labels.submit}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={disabled}
              onClick={() => {
                setRecovery(!recovery);
                setNotice("");
                setError("");
              }}
            >
              {recovery ? labels.back : labels.recover}
            </Button>
            {session === "checking" && <p role="status">{labels.checking}</p>}
            {session === "insecure" && (
              <p role="status">{labels.httpsRequired}</p>
            )}
            {session === "unavailable" && (
              <>
                <p role="status">{labels.unavailable}</p>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => location.reload()}
                >
                  {labels.retry}
                </Button>
              </>
            )}
            {notice && <p role="status">{notice}</p>}
            {error && <p role="alert">{error}</p>}
          </form>
          <p className={styles.localNote}>{labels.localOnly}</p>
        </section>
      </AuthFrame>
    );
  }
  return (
    <main className={`${styles.page} bc-type-auth-body-default`}>
      <header className={styles.header}>
        <h1 className="bc-type-auth-heading-page">{labels.title}</h1>
        <div className={styles.preferences}>{presentation.preferences}</div>
      </header>
      <p>{labels.description}</p>
      <p role="note">{labels.localOnly}</p>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void run((signal) => refresh(query, signal))}
        >
          {labels.refresh}
        </Button>
        <Button
          disabled={busy}
          onClick={() =>
            void run(async (signal) => {
              const response = await request("logout", {}, signal);
              if (!response.ok) throw new Error("Logout failed");
              if ((await sessionStatus(signal)) !== "anonymous")
                throw new Error("Logout failed");
              if (!signal.aborted) {
                setData(null);
                setQuery({});
                setSelected("");
                setEditRoles([]);
                setCreateRoles([]);
                setVerified(false);
                setConfirmed(false);
                setSession("anonymous");
              }
            })
          }
        >
          {labels.logout}
        </Button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {code && (
        <section className={styles.card}>
          <p>{labels.codeNotice}</p>
          <Input label={labels.code} value={code} readOnly autoComplete="off" />
          <Button variant="secondary" onClick={() => setCode("")}>
            {labels.clearCode}
          </Button>
        </section>
      )}
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2 className="bc-type-auth-heading-section">{labels.users}</h2>
          <div className={styles.field}>
            <label htmlFor="admin-organization">{labels.organization}</label>
            <select
              id="admin-organization"
              value={query.tenantId ?? ""}
              disabled={busy}
              onChange={(event) => {
                const id = event.target.value;
                void run((signal) =>
                  refresh(
                    {
                      ...(query.organizationAfter
                        ? { organizationAfter: query.organizationAfter }
                        : {}),
                      ...(id ? { tenantId: id } : {}),
                    },
                    signal,
                  ),
                );
              }}
            >
              <option value="">{labels.chooseOrganization}</option>
              {data?.organizations.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          {data?.organizations.length === 0 && <p>{labels.noOrganizations}</p>}
          {data?.nextOrganization && (
            <Button
              disabled={busy}
              variant="secondary"
              onClick={() => {
                const cursor = data.nextOrganization;
                if (cursor)
                  void run((signal) =>
                    refresh({ organizationAfter: cursor }, signal),
                  );
              }}
            >
              {labels.nextOrganizations}
            </Button>
          )}
          <ul className={styles.list}>
            {data?.users.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>
                <span>{item.email}</span>
                <span>{item.active ? labels.active : labels.inactive}</span>
                {query.tenantId && (
                  <span>
                    {item.roles.length
                      ? item.roles.map((role) => names[role]).join(", ")
                      : labels.noRoles}
                  </span>
                )}
                <Button
                  variant="secondary"
                  disabled={!item.active || busy}
                  onClick={() => {
                    setSelected(item.id);
                    setEditRoles(item.roles);
                    setConfirmed(false);
                    setCode("");
                  }}
                >
                  {labels.selectUser}
                </Button>
              </li>
            ))}
          </ul>
          {data?.users.length === 0 && <p>{labels.noUsers}</p>}
          <div className={styles.actions}>
            {data?.nextUser && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  const cursor = data.nextUser;
                  if (cursor)
                    void run((signal) =>
                      refresh({ ...query, after: cursor }, signal),
                    );
                }}
              >
                {labels.nextUsers}
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void run((signal) => refresh({}, signal))}
            >
              {labels.firstPage}
            </Button>
          </div>
        </section>
        <div className={styles.form}>
          <section className={styles.card}>
            <h2 className="bc-type-auth-heading-section">{labels.create}</h2>
            <form className={styles.form} method="post" onSubmit={create}>
              <Input
                name="name"
                label={labels.name}
                required
                maxLength={120}
                disabled={busy}
              />
              <Input
                name="email"
                label={labels.email}
                type="email"
                required
                maxLength={254}
                disabled={busy}
              />
              <RoleFields
                labels={labels}
                value={createRoles}
                change={setCreateRoles}
                disabled={busy}
              />
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={verified}
                  disabled={busy}
                  onChange={(event) => setVerified(event.target.checked)}
                />
                {labels.verified}
              </label>
              <Button
                type="submit"
                disabled={
                  busy || !verified || !query.tenantId || !createRoles.length
                }
              >
                {labels.create}
              </Button>
            </form>
          </section>
          {user && (
            <section className={styles.card}>
              <h2 className="bc-type-auth-heading-section">{user.name}</h2>
              <p>
                {labels.currentRoles}:{" "}
                {user.roles.length
                  ? user.roles.map((role) => names[role]).join(", ")
                  : labels.noRoles}
              </p>
              <RoleFields
                labels={labels}
                value={editRoles}
                change={setEditRoles}
                disabled={busy || !query.tenantId}
              />
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                {labels.confirm}
              </label>
              <Button
                disabled={
                  busy || !confirmed || !query.tenantId || !editRoles.length
                }
                onClick={() => mutate("set-roles")}
              >
                {labels.roleChange}
              </Button>
              <Button
                variant="secondary"
                disabled={busy || !confirmed}
                onClick={() => mutate("issue-recovery")}
              >
                {labels.issue}
              </Button>
              <Button
                variant="secondary"
                disabled={busy || !confirmed}
                onClick={() => mutate("revoke-user")}
              >
                {labels.revoke}
              </Button>
              <Button
                variant="secondary"
                disabled={busy || !confirmed}
                onClick={() => mutate("deactivate")}
              >
                {labels.deactivate}
              </Button>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
