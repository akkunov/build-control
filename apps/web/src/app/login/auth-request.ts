import { domainAuthClient } from "@build-control/api-client/auth";
import { clearReports } from "../brigades/queue";
import { accessClient } from "@build-control/api-client/access";
type Operation =
  "session" | "login" | "logout" | "revoke-all" | "change-password";
type AdminOperation =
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

export function trustedHttps(admin = false) {
  const { businessOrigin, adminOrigin } = document.documentElement.dataset;
  if (businessOrigin || adminOrigin)
    return (
      location.protocol === "https:" &&
      location.origin === (admin ? adminOrigin : businessOrigin)
    );
  return (
    location.protocol === "https:" &&
    (location.hostname === "localhost" || location.hostname === "127.0.0.1")
  );
}

export class AuthInterruption extends Error {
  constructor(
    readonly state: "denied" | "offline" | "unreachable" | "expired",
  ) {
    super(state);
  }
}

async function send(path: string, signal: AbortSignal, body?: object) {
  const privileged =
    path.startsWith("/api/v1/admin-auth/") &&
    path !== "/api/v1/admin-auth/redeem";
  if (!trustedHttps(privileged)) throw new Error("HTTPS required");
  if (!navigator.onLine) throw new AuthInterruption("offline");
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  }).catch(() => {
    throw new AuthInterruption(navigator.onLine ? "unreachable" : "offline");
  });
  if (response.status === 401) {
    clearReports();
    if (
      body &&
      "action" in body &&
      (body.action === "PROFILE" || body.action === "INBOX")
    ) {
      await response.body?.cancel().catch(() => undefined);
      throw new AuthInterruption("expired");
    }
  }
  if (response.status === 502 || response.status === 504) {
    await response.body?.cancel().catch(() => undefined);
    throw new AuthInterruption("unreachable");
  }
  if (response.status === 403) {
    // Finish the response before the boundary unmounts and aborts the form.
    // No server details are passed to the view.
    await response.arrayBuffer().catch(() => null);
    throw new AuthInterruption("denied");
  }
  return response;
}

export const domainAuth = domainAuthClient(send);
export const access = accessClient(send);

// Only use for cabinet snapshots. A connection can come back before the
// gateway is ready. Restart from the session, never from a cached principal.
export async function readCabinet<T>(
  signal: AbortSignal,
  query: (session: Session) => Promise<T>,
): Promise<T> {
  const read = async () => {
    signal.throwIfAborted();
    const session = await readSession(signal);
    signal.throwIfAborted();
    return query(session);
  };
  try {
    return await read();
  } catch (error) {
    signal.throwIfAborted();
    if (
      !(error instanceof AuthInterruption) ||
      error.state !== "unreachable" ||
      !navigator.onLine
    )
      throw error;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
    return read();
  }
}

export function request(
  operation: Operation,
  signal: AbortSignal,
  body?: object,
) {
  if (
    operation === "logout" ||
    operation === "revoke-all" ||
    operation === "login"
  )
    clearReports();
  return send("/api/v1/auth/" + operation, signal, body).then((response) => {
    if (operation === "change-password" && response.ok) clearReports();
    return response;
  });
}
export function adminRequest(
  operation: AdminOperation,
  body: object,
  signal: AbortSignal,
) {
  return send("/api/v1/admin-auth/" + operation, signal, body);
}

export type Session =
  | { kind: "checking" | "insecure" | "unavailable" | "anonymous" }
  | {
      kind: "authenticated";
      actor?: string;
      displayName: string;
      workScopes?: { tenantId: string; role: string }[];
      warehouseTenants?: string[];
      storageTenants?: string[];
      directorTenants?: string[];
    };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readSession(
  signal: AbortSignal,
  admin = false,
): Promise<Session> {
  if (!trustedHttps(admin)) return { kind: "insecure" };
  const response = await (admin
    ? adminRequest("session", {}, signal)
    : request("session", signal));
  const data: unknown = await response.json().catch(() => null);
  if (record(data)) {
    if (
      response.status === 401 &&
      data.error === (admin ? "DENIED" : "UNAUTHORIZED")
    ) {
      return { kind: "anonymous" };
    }
    if (response.status === 200) {
      if (admin && typeof data.userId === "string")
        return { kind: "authenticated", displayName: "" };
      if (
        !admin &&
        record(data.principal) &&
        typeof data.principal.id === "string" &&
        typeof data.principal.displayName === "string"
      )
        return {
          kind: "authenticated",
          actor: data.principal.id,
          displayName: data.principal.displayName,
          workScopes: Array.isArray(data.principal.memberships)
            ? data.principal.memberships.flatMap((m: unknown) => {
                if (
                  !record(m) ||
                  typeof m.tenantId !== "string" ||
                  !Array.isArray(m.roles)
                )
                  return [];
                const tenantId = m.tenantId;
                return m.roles.flatMap((r: unknown) =>
                  record(r) &&
                  typeof r.role === "string" &&
                  ["DIR", "ENG", "BRG"].includes(r.role)
                    ? [{ tenantId, role: r.role }]
                    : [],
                );
              })
            : [],
          warehouseTenants: Array.isArray(data.principal.memberships)
            ? data.principal.memberships.flatMap((m: unknown) =>
                record(m) &&
                typeof m.tenantId === "string" &&
                Array.isArray(m.roles) &&
                m.roles.some((r: unknown) => record(r) && r.role === "WH")
                  ? [m.tenantId]
                  : [],
              )
            : [],
          storageTenants: Array.isArray(data.principal.memberships)
            ? data.principal.memberships.flatMap((m: unknown) =>
                record(m) &&
                typeof m.tenantId === "string" &&
                Array.isArray(m.roles) &&
                m.roles.some(
                  (r: unknown) =>
                    record(r) &&
                    (r.role === "DIR" || r.role === "WH" || r.role === "BRG"),
                )
                  ? [m.tenantId]
                  : [],
              )
            : [],
          directorTenants: Array.isArray(data.principal.memberships)
            ? data.principal.memberships.flatMap((m: unknown) =>
                record(m) &&
                typeof m.tenantId === "string" &&
                Array.isArray(m.roles) &&
                m.roles.some((r: unknown) => record(r) && r.role === "DIR")
                  ? [m.tenantId]
                  : [],
              )
            : [],
        };
    }
  }
  return { kind: "unavailable" };
}
