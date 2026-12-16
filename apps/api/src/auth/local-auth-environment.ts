import type { Environment } from "../common/environment.js";

export function readLocalAuthEnvironment(
  input: NodeJS.ProcessEnv,
  environment: Environment,
) {
  const enabled = input.AUTH_LOCAL_ENABLED ?? "0";
  if (enabled === "0") return undefined;
  const invalid = () => new Error("Invalid local auth configuration");
  if (
    enabled !== "1" ||
    !["development", "test", undefined].includes(input.NODE_ENV) ||
    environment.API_HOST !== "127.0.0.1"
  ) {
    throw invalid();
  }

  const origin = input.AUTH_LOCAL_ORIGIN;
  const secret = input.AUTH_LOCAL_SECRET;
  const url = input.AUTH_LOCAL_DATABASE_URL;
  if (!origin || !secret || !url || !/^[a-f0-9]{64}$/.test(secret)) {
    throw invalid();
  }

  try {
    const publicUrl = new URL(origin);
    const authDb = new URL(url);
    const runtimeDb = new URL(environment.DATABASE_URL);
    if (
      publicUrl.protocol !== "https:" ||
      publicUrl.origin !== origin ||
      !["127.0.0.1", "localhost"].includes(publicUrl.hostname) ||
      !["postgres:", "postgresql:"].includes(authDb.protocol) ||
      authDb.username !== "foundation_auth" ||
      runtimeDb.username !== "foundation_runtime" ||
      authDb.hostname !== "127.0.0.1" ||
      authDb.hostname !== runtimeDb.hostname ||
      (authDb.port || "5432") !== (runtimeDb.port || "5432") ||
      authDb.pathname !== runtimeDb.pathname ||
      !authDb.password ||
      authDb.password === runtimeDb.password ||
      authDb.search ||
      runtimeDb.search ||
      authDb.hash ||
      runtimeDb.hash
    ) {
      throw invalid();
    }
  } catch {
    throw invalid();
  }
  return { origin, secret, url };
}
