import { startDelivery } from "../modules/delivery/worker.js";
import { readAttachmentPolicy } from "../modules/attachments/parent.js";
import { createApplication } from "./application.js";
import { createAuthHttp } from "../auth/auth-http.js";
import { readLocalAuthEnvironment } from "../auth/local-auth-environment.js";
import {
  verifyLocalAuthRoles,
  verifyDatabaseRole,
} from "../auth/local-auth-runtime.js";
import { createDatabase } from "../common/database.js";
import { readEnvironment } from "../common/environment.js";
import { readDomainEnvironment } from "../auth/domain-environment.js";
import { createAdminHttp } from "../auth/admin-http.js";
import { createAdminFactor } from "../auth/admin-factor.js";
import { createIdentityLifecycle } from "../auth/identity-lifecycle.js";
import type { IncomingMessage, ServerResponse } from "node:http";

async function main() {
  const environment = readEnvironment(process.env);
  const domain = readDomainEnvironment(process.env, environment);
  const business =
    domain?.mode === "business"
      ? domain
      : readLocalAuthEnvironment(process.env, environment);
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
    let adminHttp: ReturnType<typeof createAdminHttp> | undefined;
    if (domain?.mode === "admin") {
      await verifyDatabaseRole(database.prisma, "foundation_runtime");
      authDatabase = createDatabase(domain.url);
      const lifecycle = await createIdentityLifecycle(authDatabase.prisma, {
        origin: domain.origin,
        secret: domain.secret,
        recoveryOrigin: domain.recoveryOrigin,
      });
      const factor = await createAdminFactor(authDatabase.prisma, domain);
      adminHttp = createAdminHttp(lifecycle, domain.origin, {
        factor,
        recoveryOrigin: domain.recoveryOrigin,
      });
    } else if (business) {
      authDatabase = createDatabase(business.url);
      await verifyLocalAuthRoles(database.prisma, authDatabase.prisma);
      authHttp = createAuthHttp(
        authDatabase.prisma,
        { origin: business.origin, secret: business.secret },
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
      adminHttp,
    );
    if (domain) {
      app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (
          req.url === "/api/v1/health/live" ||
          req.url === "/api/v1/health/ready"
        )
          return next();
        const origin =
          domain.mode === "admin" && req.url === "/api/v1/admin-auth/redeem"
            ? domain.recoveryOrigin
            : domain.origin;
        if (
          req.headers.host !== new URL(origin).host ||
          (req.headers.origin && req.headers.origin !== origin) ||
          (req.headers["sec-fetch-site"] &&
            !["same-origin", "none"].includes(
              String(req.headers["sec-fetch-site"]),
            ))
        ) {
          res.writeHead(403, {
            "Cache-Control": "no-store",
            "Content-Type": "application/json",
          });
          res.end(JSON.stringify({ error: "FORBIDDEN" }));
          return;
        }
        next();
      });
    }
    app.enableShutdownHooks();
    await app.listen(environment.API_PORT, environment.API_HOST);
    if (authDatabase && authHttp)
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
