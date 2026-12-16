import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { createApplication } from "../src/bootstrap/application.js";
import { readEnvironment } from "../src/common/environment.js";
import { readLocalAuthEnvironment } from "../src/auth/local-auth-environment.js";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const databaseUrl = "postgresql://local-user@127.0.0.1/build_control";
const healthBody = z.strictObject({
  status: z.string(),
  correlationId: z.string().regex(uuid),
});
const openApiBody = z.object({
  info: z.object({ version: z.string() }),
  paths: z.record(z.string(), z.unknown()),
});

test("validates config and omits input values in errors", () => {
  assert.deepEqual(readEnvironment({ DATABASE_URL: databaseUrl }), {
    API_HOST: "127.0.0.1",
    API_PORT: 4000,
    DATABASE_URL: databaseUrl,
  });
  assert.throws(
    () => readEnvironment({}),
    /Invalid environment variables: DATABASE_URL$/,
  );
  assert.throws(
    () =>
      readEnvironment({
        DATABASE_URL: "https://private-value",
        API_PORT: "65536",
      }),
    /Invalid environment variables: DATABASE_URL, API_PORT$/,
  );
});

test("local auth opt-in rejects production, non-loopback and invalid roles", () => {
  const environment = readEnvironment({
    DATABASE_URL: "postgresql://foundation_runtime:runtime@127.0.0.1/test",
  });
  const local = {
    AUTH_LOCAL_ENABLED: "1",
    AUTH_LOCAL_ORIGIN: "https://localhost:3000",
    AUTH_LOCAL_SECRET: "ab".repeat(32),
    AUTH_LOCAL_DATABASE_URL: "postgresql://foundation_auth:auth@127.0.0.1/test",
  };
  assert.equal(readLocalAuthEnvironment({}, environment), undefined);
  assert.equal(
    readLocalAuthEnvironment(local, environment)?.origin,
    local.AUTH_LOCAL_ORIGIN,
  );
  const rejected = [
    { NODE_ENV: "production" },
    { AUTH_LOCAL_ORIGIN: "http://localhost:3000" },
    { AUTH_LOCAL_ORIGIN: "https://other.invalid" },
    { AUTH_LOCAL_SECRET: "not-a-secret" },
    {
      AUTH_LOCAL_DATABASE_URL:
        "postgresql://foundation_migrate:auth@127.0.0.1/test",
    },
    {
      AUTH_LOCAL_DATABASE_URL:
        "postgresql://foundation_auth:auth@127.0.0.1/other",
    },
    {
      AUTH_LOCAL_DATABASE_URL:
        "postgresql://foundation_auth:auth@127.0.0.1/test?options=unsafe",
    },
  ];
  for (const override of rejected) {
    assert.throws(
      () => readLocalAuthEnvironment({ ...local, ...override }, environment),
      /^Error: Invalid local auth configuration$/,
    );
  }
  assert.throws(
    () =>
      readLocalAuthEnvironment(local, {
        ...environment,
        API_HOST: "0.0.0.0",
      }),
    /^Error: Invalid local auth configuration$/,
  );
});

test("serves versioned health and OpenAPI over HTTP", async (t) => {
  let probeCalls = 0;
  let mode: "ready" | "failed" | "stalled" = "ready";
  const app = await createApplication(
    async () => {
      probeCalls += 1;
      if (mode === "failed") throw new Error("private database details");
      if (mode === "stalled") await new Promise(() => {});
    },
    async () => {},
  );
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const origin = await app.getUrl();

  async function check(path: string, statusCode: number, status: string) {
    const response = await fetch(`${origin}/api/v1/health/${path}`, {
      signal: AbortSignal.timeout(3500),
    });
    assert.equal(response.status, statusCode);
    const body = healthBody.parse(await response.json());
    assert.equal(body.status, status);
  }

  await check("live", 200, "ok");
  assert.equal(probeCalls, 0);
  await check("ready", 200, "ok");
  assert.equal(probeCalls, 1);

  mode = "failed";
  await check("ready", 503, "unavailable");
  mode = "stalled";
  await check("ready", 503, "unavailable");
  await check("live", 200, "ok");
  assert.equal(probeCalls, 3);

  const response = await fetch(`${origin}/api/v1/openapi.json`);
  assert.equal(response.status, 200);
  const document = openApiBody.parse(await response.json());
  assert.equal(document.info.version, "1.0.0");
  assert.deepEqual(Object.keys(document.paths).sort(), [
    "/api/v1/health/live",
    "/api/v1/health/ready",
  ]);
  assert.deepEqual(
    z
      .object({
        get: z.object({
          responses: z.object({
            "503": z.object({
              content: z.object({
                "application/json": z.object({
                  schema: z.object({ $ref: z.string() }),
                }),
              }),
            }),
          }),
        }),
      })
      .parse(document.paths["/api/v1/health/ready"]).get.responses["503"]
      .content["application/json"].schema,
    { $ref: "#/components/schemas/Unavailable" },
  );
});
