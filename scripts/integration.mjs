import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { freeLoopbackPort, run, runPnpm, startServer } from "./process.mjs";

import { findOpenSSL } from "./qa-openssl.mjs";

if (process.argv.includes("--director-review")) {
  assert.ok(
    process.argv.includes("--auth-manual-smoke") && !process.env.CI,
    "Director review requires a local QA session",
  );
  if (!process.env.DIRECTOR_CAPTURES) {
    const root = resolve(".foundation-cache/director-review");
    await mkdir(root, { recursive: true });
    process.env.DIRECTOR_CAPTURES = await mkdtemp(join(root, "captures-"));
  }
}
const manualQa =
  process.argv.includes("--auth-manual") ||
  process.argv.includes("--auth-manual-smoke");
const assurance = process.argv.includes("--assurance");
if (assurance && process.env.FOUNDATION_PG_BIN)
  throw Error("Restore drill requires disposable Docker PostgreSQL");
const lifecycle = assurance || process.argv.includes("--lifecycle");
const accessOnly = lifecycle || process.argv.includes("--access-browser");
const browserQa =
  process.argv.includes("--auth-browser") || manualQa || accessOnly;
const sharedPassword =
  process.argv.includes("--auth-manual") &&
  !process.argv.includes("--auth-manual-smoke") &&
  !accessOnly &&
  !process.env.CI
    ? process.env.BC_QA_PASSWORD
    : undefined;
delete process.env.BC_QA_PASSWORD;
if (
  sharedPassword !== undefined &&
  (sharedPassword.length < 12 ||
    sharedPassword.length > 128 ||
    /[\r\n]/.test(sharedPassword))
) {
  throw new Error(
    "Пароль стенда должен содержать от 12 до 128 символов без переноса строки.",
  );
}
if (browserQa) process.env.BC_QA_OPENSSL = await findOpenSSL();
const browserPassword = browserQa
  ? (sharedPassword ?? randomBytes(24).toString("hex"))
  : undefined;
const adminPassword =
  browserQa && !accessOnly
    ? (sharedPassword ?? randomBytes(24).toString("hex"))
    : undefined;
const suffix = randomBytes(8).toString("hex");
const database = `foundation_test_${suffix}`;
const migrationPassword = randomBytes(24).toString("hex");
const runtimePassword = randomBytes(24).toString("hex");
const authPassword = randomBytes(24).toString("hex");
const identityPassword = randomBytes(24).toString("hex");
const pgPort = await freeLoopbackPort();
const apiPort = await freeLoopbackPort();
const health = `http://127.0.0.1:${apiPort}/api/v1/health`;
const databaseUrl = (user, password) =>
  `postgresql://${user}:${password}@127.0.0.1:${pgPort}/${database}`;

const env = {
  ...process.env,
  POSTGRES_DB: database,
  POSTGRES_PORT: String(pgPort),
  POSTGRES_MIGRATION_PASSWORD: migrationPassword,
  POSTGRES_RUNTIME_PASSWORD: runtimePassword,
  POSTGRES_AUTH_PASSWORD: authPassword,
  POSTGRES_IDENTITY_PASSWORD: identityPassword,
  MIGRATION_DATABASE_URL: databaseUrl("foundation_migrate", migrationPassword),
  DATABASE_URL: databaseUrl("foundation_runtime", runtimePassword),
  FOUNDATION_TEST_AUTH_DATABASE_URL: databaseUrl(
    "foundation_auth",
    authPassword,
  ),
  FOUNDATION_TEST_IDENTITY_DATABASE_URL: databaseUrl(
    "foundation_identity",
    identityPassword,
  ),
  FOUNDATION_TEST_DATABASE: database,
  API_HOST: "127.0.0.1",
  API_PORT: String(apiPort),
  AUTH_LOCAL_ENABLED: "0",
};

let cleanupDatabase;
let stopDatabase;
let drill;
async function startDocker() {
  const project = `foundation-test-${suffix}`;
  const compose = (args) =>
    run("docker", ["compose", "--project-name", project, ...args], { env });
  drill = async () => {
    const { restore } = await import("./assurance.mjs");
    await restore(env.MIGRATION_DATABASE_URL, (...args) =>
      compose(["exec", "-T", "postgres", ...args]),
    );
  };
  await compose(["config", "--quiet"]);
  cleanupDatabase = () => compose(["down", "--volumes"]);
  await compose(["up", "-d", "--wait"]);
  stopDatabase = () => compose(["stop", "postgres"]);
}

async function startNative(binDirectory) {
  const cache = join(await realpath("."), ".foundation-cache");
  await mkdir(cache, { recursive: true });
  assert.equal(await realpath(cache), cache);
  const directory = await mkdtemp(join(cache, "pg-test-"));
  const data = join(directory, "data");
  const passwordFile = join(directory, "password");
  const executable = (name) =>
    join(binDirectory, process.platform === "win32" ? `${name}.exe` : name);
  const pgCtl = (args) =>
    run(executable("pg_ctl"), ["-D", data, ...args], { env });
  let running = false;

  stopDatabase = async () => {
    if (running) {
      await pgCtl(["-w", "-m", "immediate", "stop"]);
      running = false;
    }
  };
  cleanupDatabase = async () => {
    await stopDatabase();
    assert.equal(dirname(await realpath(directory)), cache);
    await rm(directory, { recursive: true, force: true });
  };
  await writeFile(passwordFile, migrationPassword, { mode: 0o600 });
  await run(
    executable("initdb"),
    [
      "-D",
      data,
      "-U",
      "foundation_migrate",
      "--auth=scram-sha-256",
      "--encoding=UTF8",
      "--no-locale",
      `--pwfile=${passwordFile}`,
    ],
    { env },
  );
  await rm(passwordFile);
  await pgCtl([
    "-w",
    "-l",
    join(directory, "postgres.log"),
    "-o",
    `-h 127.0.0.1 -p ${pgPort} -c timezone=UTC`,
    "start",
  ]);
  running = true;

  const psql = (db, input) =>
    run(
      executable("psql"),
      [
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-h",
        "127.0.0.1",
        "-p",
        String(pgPort),
        "-U",
        "foundation_migrate",
        "-d",
        db,
      ],
      { env: { ...env, PGPASSWORD: migrationPassword }, input },
    );
  await psql("postgres", `CREATE DATABASE "${database}";\n`);
  await psql(database, await readFile("infra/postgres/10-runtime.sql", "utf8"));
}

async function check(path, code, status) {
  const response = await fetch(`${health}/${path}`, {
    signal: AbortSignal.timeout(3500),
  });
  assert.equal(response.status, code);
  const body = await response.json();
  assert.match(body.correlationId, /^[a-f0-9-]{36}$/);
  assert.deepEqual(body, { status, correlationId: body.correlationId });
  console.log(`GET /api/v1/health/${path}: ${code}`);
}

let stopApi;
let stopWeb;
let scanner;
let proxy;
async function runExistingSuite() {
  // The DB fixture uploads files before the browser starts.
  if (
    (browserQa || env.ATTACHMENT_REQUIRE_SCAN_TEST === "1") &&
    process.platform === "win32" &&
    !env.ATTACHMENT_CLAMD_SOCKET
  ) {
    const { startQaScanner } = await import("./qa-scanner.mjs");
    scanner = await startQaScanner({
      manual: manualQa && !process.argv.includes("--auth-manual-smoke"),
    });
    if (scanner) env.ATTACHMENT_CLAMD_SOCKET = scanner.socket;
  }
  const testEnv = { ...env, FOUNDATION_LIFECYCLE: lifecycle ? "1" : "0" };
  delete testEnv.FOUNDATION_TEST_INVENTORY_FIXTURE;
  delete testEnv.FOUNDATION_TEST_IMPORT_FIXTURE;
  delete testEnv.FOUNDATION_TEST_PLAN_FIXTURE;
  if (process.argv.includes("--plan-needs"))
    testEnv.FOUNDATION_TEST_PLAN_FIXTURE = "1";
  if (
    process.argv.includes("--catalog-import") ||
    process.argv.includes("--plan-needs")
  )
    testEnv.FOUNDATION_TEST_IMPORT_FIXTURE = "1";
  if (process.argv.includes("--auth-manual-smoke"))
    testEnv.FOUNDATION_TEST_INVENTORY_FIXTURE = "1";
  delete testEnv.FOUNDATION_TEST_SHARED_PASSWORD_MODE;
  if (sharedPassword !== undefined)
    testEnv.FOUNDATION_TEST_SHARED_PASSWORD_MODE = "1";
  delete testEnv.FOUNDATION_TEST_BROWSER_PASSWORD;
  delete testEnv.FOUNDATION_TEST_ADMIN_PASSWORD;
  if (adminPassword) testEnv.FOUNDATION_TEST_ADMIN_PASSWORD = adminPassword;
  if (browserPassword)
    testEnv.FOUNDATION_TEST_BROWSER_PASSWORD = browserPassword;
  await runPnpm(
    [
      "--filter",
      "@build-control/api",
      accessOnly ? "test:access:db" : "test:db",
    ],
    {
      env: testEnv,
    },
  );

  if (manualQa) {
    const { runManualAuthQa } = await import("./auth-manual.mjs");
    await runManualAuthQa({
      env,
      browserPassword,
      adminPassword,
      smoke: process.argv.includes("--auth-manual-smoke"),
    });
  } else {
    stopApi = await startServer(
      ["dist/bootstrap/main.js"],
      env,
      `${health}/live`,
      "apps/api",
    );
    await check("live", 200, "ok");
    await check("ready", 200, "ok");
    const authSession = health.replace("/health", "/auth/session");
    const disabled = await fetch(authSession, {
      signal: AbortSignal.timeout(3500),
    });
    assert.equal(disabled.status, 404);
    const adminDisabled = await fetch(
      health.replace("/health", "/admin-auth/session"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      },
    );
    assert.equal(adminDisabled.status, 404);
    await stopApi();
    stopApi = undefined;

    let browserModule;
    if (browserQa) {
      browserModule = await import("./auth-https-browser.mjs");
      const webPort = await freeLoopbackPort();
      const webOrigin = `http://127.0.0.1:${webPort}`;
      stopWeb = await startServer(
        [
          "node_modules/next/dist/bin/next",
          "start",
          "--hostname",
          "127.0.0.1",
          "--port",
          String(webPort),
        ],
        { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
        webOrigin + "/health",
        "apps/web",
      );
      if (adminPassword) {
        proxy = await browserModule.startAuthQaProxy(apiPort, webPort, true);
        stopApi = await startServer(
          ["dist/bootstrap/admin-qa.js"],
          {
            ...env,
            NODE_ENV: "test",
            ADMIN_QA_ENABLED: "1",
            ADMIN_QA_ORIGIN: proxy.origin,
            ADMIN_QA_SECRET: randomBytes(32).toString("hex"),
          },
          health + "/live",
          "apps/api",
        );
        await check("live", 200, "ok");
        await check("ready", 200, "ok");
        await browserModule.testAdminHttpsBrowser({
          origin: proxy.origin,
          pin: proxy.pin,
          password: adminPassword,
          cert: proxy.cert,
        });
        await stopApi();
        stopApi = undefined;
        await proxy.close();
        proxy = undefined;
      }
      proxy = await browserModule.startAuthQaProxy(apiPort, webPort);
    }
    stopApi = await startServer(
      ["dist/bootstrap/main.js"],
      {
        ...env,
        NODE_ENV: "test",
        AUTH_LOCAL_ENABLED: "1",
        ATTACHMENT_MAX_BYTES: "1048576",
        ATTACHMENT_MEDIA_TYPES: "image/png",
        AUTH_LOCAL_ORIGIN: proxy?.origin ?? "https://localhost:3000",
        AUTH_LOCAL_SECRET: randomBytes(32).toString("hex"),
        AUTH_LOCAL_DATABASE_URL: env.FOUNDATION_TEST_AUTH_DATABASE_URL,
      },
      `${health}/live`,
      "apps/api",
    );
    await check("live", 200, "ok");
    await check("ready", 200, "ok");
    const enabled = await fetch(authSession, {
      signal: AbortSignal.timeout(3500),
    });
    assert.equal(enabled.status, 401);
    console.log("Auth runtime: disabled 404, local opt-in 401");
    if (lifecycle && proxy && browserPassword) {
      const { testLifecycle } = await import("./lifecycle.mjs");
      await testLifecycle(
        proxy,
        browserPassword,
        env.MIGRATION_DATABASE_URL,
        assurance,
      );
      if (assurance) await drill();
    } else if (browserModule && proxy && browserPassword) {
      await browserModule.testAuthHttpsBrowser({
        origin: proxy.origin,
        pin: proxy.pin,
        cert: proxy.cert,
        password: browserPassword,
        accessOnly,
      });
    }
    await stopDatabase();
    await check("ready", 503, "unavailable");
    await check("live", 200, "ok");
  }
}
try {
  if (process.env.FOUNDATION_PG_BIN)
    await startNative(resolve(process.env.FOUNDATION_PG_BIN));
  else await startDocker();

  await runPnpm(["db:migrate:deploy"], { env });
  await runPnpm(["db:migrate:deploy"], { env });
  if (process.argv.includes("--domain")) {
    const { testDomain } = await import("./domain-browser.mjs");
    await testDomain(env, await findOpenSSL());
    if (drill) await drill();
  } else await runExistingSuite();
} finally {
  try {
    await proxy?.close();
  } finally {
    try {
      await stopWeb?.();
    } finally {
      try {
        await stopApi?.();
      } finally {
        try {
          await scanner?.close();
        } finally {
          await cleanupDatabase?.();
        }
      }
    }
  }
}
