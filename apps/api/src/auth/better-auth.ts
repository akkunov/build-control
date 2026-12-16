import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import type { PrismaClient } from "../generated/prisma/client.js";
import { resolveIamPrincipal } from "./iam-principal.js";

// Server-side only. Do not mount the native handler publicly until the
// application HTTP allowlist, response redaction and shared throttling gates pass.
export function createBetterAuth(
  db: PrismaClient,
  settings: { origin: string; secret: string },
) {
  let origin: URL;
  try {
    origin = new URL(settings.origin);
  } catch {
    throw new Error("Invalid auth configuration");
  }
  if (
    origin.protocol !== "https:" ||
    origin.origin !== settings.origin ||
    !/^[a-f0-9]{64}$/.test(settings.secret)
  ) {
    throw new Error("Invalid auth configuration");
  }
  return betterAuth({
    appName: "BUILD CONTROL",
    baseURL: origin.origin,
    basePath: "/api/v1/auth",
    secret: settings.secret,
    trustedOrigins: [origin.origin],
    database: prismaAdapter(db, { provider: "postgresql" }),
    user: { modelName: "authUser" },
    account: {
      modelName: "authAccount",
      accountLinking: { enabled: false },
    },
    session: {
      modelName: "authSession",
      expiresIn: 8 * 60 * 60,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    verification: { modelName: "authVerification" },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    advanced: {
      useSecureCookies: true,
      cookiePrefix: "build-control",
    },
    rateLimit: { enabled: true, storage: "memory" },
    telemetry: { enabled: false },
    logger: { disabled: true },
    databaseHooks: {
      session: {
        create: {
          before: async (session) =>
            (await resolveIamPrincipal(db, session.userId))
              ? { data: session }
              : false,
        },
      },
    },
  });
}

export async function getAuthenticatedSession(
  auth: ReturnType<typeof createBetterAuth>,
  db: PrismaClient,
  headers: Headers,
) {
  const session = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true },
  });
  if (!session) return null;
  const principal = await resolveIamPrincipal(db, session.user.id);
  return principal ? { principal, sessionId: session.session.id } : null;
}

export async function getAuthenticatedPrincipal(
  auth: ReturnType<typeof createBetterAuth>,
  db: PrismaClient,
  headers: Headers,
) {
  return (await getAuthenticatedSession(auth, db, headers))?.principal ?? null;
}
