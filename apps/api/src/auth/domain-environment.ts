import { domainOrigins } from "@build-control/contracts/auth";
import type { Environment } from "../common/environment.js";

export function readDomainEnvironment(
  input: NodeJS.ProcessEnv,
  env: Environment,
) {
  const mode = input.BC_AUTH_MODE;
  const origins = domainOrigins(
    input.BC_BUSINESS_ORIGIN,
    input.BC_ADMIN_ORIGIN,
  );
  const url = input.BC_AUTH_DATABASE_URL;
  const secret = input.BC_AUTH_SECRET;
  const factorKey = input.BC_ADMIN_MFA_KEY;
  if (
    mode === undefined &&
    !origins &&
    url === undefined &&
    secret === undefined &&
    factorKey === undefined
  )
    return undefined;
  const invalid = () =>
    new Error("Invalid domain authentication configuration");
  if (
    !origins ||
    (mode !== "admin" && mode !== "business") ||
    !url ||
    !secret ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    env.API_HOST !== "127.0.0.1" ||
    (input.AUTH_LOCAL_ENABLED ?? "0") !== "0" ||
    (input.ADMIN_QA_ENABLED ?? "0") !== "0"
  )
    throw invalid();
  try {
    const runtime = new URL(env.DATABASE_URL),
      db = new URL(url);
    // Both limited pools share one local PostgreSQL instance (or local tunnel).
    if (
      ![db, runtime].every(
        (u) =>
          ["postgresql:", "postgres:"].includes(u.protocol) &&
          u.hostname === "127.0.0.1" &&
          /^\/[A-Za-z0-9_-]+$/.test(u.pathname) &&
          u.password &&
          !u.search &&
          !u.hash,
      ) ||
      db.pathname !== runtime.pathname ||
      (db.port || "5432") !== (runtime.port || "5432") ||
      runtime.username !== "foundation_runtime" ||
      db.username !==
        (mode === "admin" ? "foundation_identity" : "foundation_auth") ||
      decodeURIComponent(db.password) === decodeURIComponent(runtime.password)
    )
      throw invalid();
  } catch {
    throw invalid();
  }
  if (mode === "admin") {
    if (!factorKey || !/^[a-f0-9]{64}$/.test(factorKey) || factorKey === secret)
      throw invalid();
    return {
      mode,
      origin: origins.admin,
      recoveryOrigin: origins.business,
      secret,
      url,
      factorKey,
    } as const;
  }
  if (factorKey !== undefined) throw invalid();
  return { mode, origin: origins.business, secret, url } as const;
}
