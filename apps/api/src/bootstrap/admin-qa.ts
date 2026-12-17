import { createApplication } from "./application.js";
import { createAdminHttp } from "../auth/admin-http.js";
import { createIdentityLifecycle } from "../auth/identity-lifecycle.js";
import { createDatabase } from "../common/database.js";
import { readEnvironment } from "../common/environment.js";

// Deliberately not used by main. Only disposable loopback QA databases.
async function main() {
  const env = readEnvironment(process.env);
  const origin = process.env.ADMIN_QA_ORIGIN ?? "";
  const secret = process.env.ADMIN_QA_SECRET ?? "";
  const identityUrl = process.env.FOUNDATION_TEST_IDENTITY_DATABASE_URL ?? "";
  const runtime = new URL(env.DATABASE_URL);
  const identity = new URL(identityUrl);
  const publicUrl = new URL(origin);
  if (
    process.env.NODE_ENV !== "test" ||
    process.env.ADMIN_QA_ENABLED !== "1" ||
    env.API_HOST !== "127.0.0.1" ||
    publicUrl.origin !== origin ||
    publicUrl.protocol !== "https:" ||
    publicUrl.hostname !== "127.0.0.1" ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    !/^\/foundation_test_[a-f0-9]{16}$/.test(runtime.pathname) ||
    runtime.pathname !== identity.pathname ||
    runtime.hostname !== "127.0.0.1" ||
    identity.hostname !== runtime.hostname ||
    identity.port !== runtime.port ||
    runtime.username !== "foundation_runtime" ||
    identity.username !== "foundation_identity" ||
    !["postgres:", "postgresql:"].includes(identity.protocol) ||
    !identity.password ||
    identity.password === runtime.password ||
    identity.search ||
    identity.hash
  ) {
    throw new Error("Admin QA disabled");
  }
  const db = createDatabase(identityUrl);
  try {
    const lifecycle = await createIdentityLifecycle(db.prisma, {
      origin,
      secret,
    });
    const app = await createApplication(
      async () => {
        await db.prisma.$queryRaw`SELECT 1`;
      },
      () => db.close(),
      undefined,
      createAdminHttp(lifecycle, origin),
    );
    app.enableShutdownHooks();
    await app.listen(env.API_PORT, env.API_HOST);
  } catch {
    await db.close();
    throw new Error("Admin QA startup failed");
  }
}

main().catch(() => {
  console.error("Admin QA refused or failed");
  process.exitCode = 1;
});
