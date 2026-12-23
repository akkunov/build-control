import { startDelivery } from "../modules/delivery/worker.js";
import { readAttachmentPolicy } from "../modules/attachments/parent.js";
import { createApplication } from "./application.js";
import { createAuthHttp } from "../auth/auth-http.js";
import { readLocalAuthEnvironment } from "../auth/local-auth-environment.js";
import { verifyLocalAuthRoles } from "../auth/local-auth-runtime.js";
import { createDatabase } from "../common/database.js";
import { readEnvironment } from "../common/environment.js";

async function main() {
  const environment = readEnvironment(process.env);
  const localAuth = readLocalAuthEnvironment(process.env, environment);
  const database = createDatabase(environment.DATABASE_URL);
  let authDatabase: ReturnType<typeof createDatabase> | undefined;
  let stopDelivery: (() => Promise<void>) | undefined;
  let closing: Promise<void> | undefined;
  function close() {
    closing ??= (async () => {
      await stopDelivery?.();
      await Promise.all([database.close(), authDatabase?.close()]);
    })();
    return closing;
  }
  try {
    let authHttp: ReturnType<typeof createAuthHttp> | undefined;
    if (localAuth) {
      authDatabase = createDatabase(localAuth.url);
      await verifyLocalAuthRoles(database.prisma, authDatabase.prisma);
      authHttp = createAuthHttp(
        authDatabase.prisma,
        localAuth,
        readAttachmentPolicy(process.env),
      );
    }
    const app = await createApplication(
      async () => {
        await database.prisma.$queryRaw`SELECT 1`;
        if (authDatabase) await authDatabase.prisma.$queryRaw`SELECT 1`;
      },
      close,
      authHttp,
    );
    app.enableShutdownHooks();
    await app.listen(environment.API_PORT, environment.API_HOST);
    if (authDatabase)
      stopDelivery = startDelivery(database.prisma, authDatabase.prisma);
  } catch {
    await close();
    throw new Error("API startup failed");
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "API startup failed");
  process.exitCode = 1;
});
