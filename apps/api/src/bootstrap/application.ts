import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import {
  DATABASE_PROBE,
  type DatabaseProbe,
  HealthController,
  HealthService,
} from "../modules/health/health.js";

export async function createApplication(
  probe: DatabaseProbe,
  close: () => Promise<void>,
) {
  @Module({
    controllers: [HealthController],
    providers: [
      HealthService,
      { provide: DATABASE_PROBE, useValue: probe },
      {
        provide: "DATABASE_LIFECYCLE",
        useValue: { onApplicationShutdown: close },
      },
    ],
  })
  class ApplicationModule {}

  const app = await NestFactory.create(ApplicationModule, {
    abortOnError: false,
    logger: ["warn", "error"],
  });
  app.setGlobalPrefix("api/v1");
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
