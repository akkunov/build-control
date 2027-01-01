import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory, type NestApplication } from "@nestjs/core";
import type { NestExpressBodyParserOptions } from "@nestjs/platform-express/interfaces/nest-express-body-parser-options.interface.js";
import type { IncomingMessage } from "node:http";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AUTH_HTTP, AuthController } from "../auth/auth-controller.js";
import type { AuthHttp } from "../auth/auth-http.js";
import { ADMIN_HTTP, AdminController } from "../auth/admin-controller.js";
import type { AdminHttp } from "../auth/admin-http.js";
import {
  DATABASE_PROBE,
  type DatabaseProbe,
  HealthController,
  HealthService,
} from "../modules/health/health.js";

export async function createApplication(
  probe: DatabaseProbe,
  close: () => Promise<void>,
  authHttp?: AuthHttp,
  adminHttp?: AdminHttp,
) {
  if (authHttp && adminHttp) throw new Error("Separate auth runtimes required");
  @Module({
    controllers: [
      HealthController,
      ...(authHttp ? [AuthController] : []),
      ...(adminHttp ? [AdminController] : []),
    ],
    providers: [
      HealthService,
      ...(authHttp ? [{ provide: AUTH_HTTP, useValue: authHttp }] : []),
      ...(adminHttp ? [{ provide: ADMIN_HTTP, useValue: adminHttp }] : []),
      { provide: DATABASE_PROBE, useValue: probe },
      {
        provide: "DATABASE_LIFECYCLE",
        useValue: { onApplicationShutdown: close },
      },
    ],
  })
  class ApplicationModule {}

  const app = await NestFactory.create<NestApplication>(ApplicationModule, {
    abortOnError: false,
    logger: ["warn", "error"],
  });
  app.setGlobalPrefix("api/v1");
  // Only the two bounded row batches can exceed the usual 100 KiB JSON limit.
  app.useBodyParser("json", {
    limit: "5mb",
    inflate: false,
    type: (req: IncomingMessage) =>
      req.method === "POST" &&
      /^\/api\/v1\/auth\/catalog\/import\/(preview|apply)$/.test(
        req.url ?? "",
      ) &&
      /^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] ?? ""),
  } satisfies NestExpressBodyParserOptions);
  app.useBodyParser("json", { limit: "100kb" });
  const options = new DocumentBuilder()
    .setTitle("BUILD CONTROL Health API")
    .setVersion("1.0.0")
    .build();
  SwaggerModule.setup(
    "api/v1/openapi",
    app,
    () => SwaggerModule.createDocument(app, options),
    {
      ui: false,
      raw: ["json"],
      jsonDocumentUrl: "/api/v1/openapi.json",
    },
  );

  return app;
}
