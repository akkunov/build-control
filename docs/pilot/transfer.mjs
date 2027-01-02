// Additional local drill for the stage 34 handover. No URL, data or input dump accepted.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { execFileSync, spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { once } from "node:events";
import { run, runPnpm, freeLoopbackPort } from "../../scripts/process.mjs";
import { testDomain } from "../../scripts/domain-browser.mjs";
import { findOpenSSL } from "../../scripts/qa-openssl.mjs";
import { startQaScanner } from "../../scripts/qa-scanner.mjs";
import card from "../../scripts/pilot/kok-zhar.json" with { type: "json" };

const { Client } = createRequire(
  new URL("../../apps/api/package.json", import.meta.url),
)("pg");
const key = () => randomBytes(24).toString("hex");
const prefix = randomBytes(8).toString("hex");
const database = "foundation_test_" + prefix;
const owner = "foundation_migrate";

async function instance(suffix) {
  const port = await freeLoopbackPort();
  const url = (name, password) =>
    `postgresql://foundation_${name}:${password}@127.0.0.1:${port}/${database}`;
  const env = {
    ...process.env,
    POSTGRES_DB: database,
    POSTGRES_PORT: String(port),
    POSTGRES_MIGRATION_PASSWORD: key(),
    POSTGRES_AUTH_PASSWORD: key(),
    POSTGRES_RUNTIME_PASSWORD: key(),
    POSTGRES_IDENTITY_PASSWORD: key(),
    FOUNDATION_TEST_DATABASE: database,
    API_HOST: "127.0.0.1",
    API_PORT: String(await freeLoopbackPort()),
  };
  env.MIGRATION_DATABASE_URL = url("migrate", env.POSTGRES_MIGRATION_PASSWORD);
  env.DATABASE_URL = url("runtime", env.POSTGRES_RUNTIME_PASSWORD);
  env.FOUNDATION_TEST_AUTH_DATABASE_URL = url(
    "auth",
    env.POSTGRES_AUTH_PASSWORD,
  );
  env.FOUNDATION_TEST_IDENTITY_DATABASE_URL = url(
    "identity",
    env.POSTGRES_IDENTITY_PASSWORD,
  );
  const base = [
    "compose",
    "--file",
    "compose.yaml",
    "--project-name",
    "transfer-" + prefix + "-" + suffix,
  ];
  const command = (...args) => run("docker", [...base, ...args], { env });
  const execute = (io, ...args) =>
    spawn("docker", [...base, "exec", "-T", "postgres", ...args], {
      env,
      windowsHide: true,
      stdio: io,
    });
  return { env, command, execute };
}

// The attachment suite needs an empty outbox. Give it a separate database
// on each cluster, leaving the pilot project and its ledger unchanged.
const filesDb = "foundation_test_" + randomBytes(8).toString("hex");
async function addFilesDb({ env }) {
  const client = new Client({ connectionString: env.MIGRATION_DATABASE_URL });
  try {
    await client.connect();
    await client.query("CREATE DATABASE " + filesDb + " TEMPLATE " + database);
    await client.query("REVOKE ALL ON DATABASE " + filesDb + " FROM PUBLIC");
    await client.query(
      "GRANT CONNECT ON DATABASE " +
        filesDb +
        " TO foundation_runtime,foundation_identity,foundation_auth",
    );
  } finally {
    await client.end();
  }
}
const useFiles = (connection) => {
  const url = new URL(connection);
  url.pathname = "/" + filesDb;
  return url.href;
};
async function copy(a, b, database) {
  const dump = a.execute(
    ["ignore", "pipe", "ignore"],
    "pg_dump",
    "-U",
    owner,
    "-Fc",
    database,
  );
  const restore = b.execute(
    ["pipe", "ignore", "ignore"],
    "pg_restore",
    "-U",
    owner,
    "--exit-on-error",
    "--single-transaction",
    "-d",
    database,
  );
  const [sent, received] = await Promise.all([
    once(dump, "close"),
    once(restore, "close"),
    pipeline(dump.stdout, restore.stdin),
  ]);
  assert.equal(sent[0], 0, "pg_dump");
  assert.equal(received[0], 0, "pg_restore");
}
async function inspect({ env }, filesOnly = false) {
  const connect = (name) => (filesOnly ? useFiles(env[name]) : env[name]);
  const db = new Client({
    connectionString: connect("MIGRATION_DATABASE_URL"),
  });
  const auth = new Client({
    connectionString: connect("FOUNDATION_TEST_AUTH_DATABASE_URL"),
  });
  const op = new Client({ connectionString: connect("DATABASE_URL") });
  try {
    await Promise.all([db.connect(), auth.connect(), op.connect()]);
    const read = async (sql, args) => (await db.query(sql, args)).rows;
    const tables = await read(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1",
    );
    const snapshot = [];
    for (const { tablename } of tables) {
      assert.match(tablename, /^[a-zA-Z0-9_]+$/);
      const [summary] = await read(
        `SELECT count(*)::int AS n,encode(sha256(convert_to(coalesce(string_agg(h,'' ORDER BY h),''),'UTF8')),'hex') AS digest FROM (SELECT encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex') h FROM public."${tablename}" r) AS records`,
      );
      snapshot.push({ tablename, ...summary });
    }
    const acl =
      await read(`SELECT r,relname,priv,has_table_privilege(r,c.oid,priv) allowed FROM pg_class c
        CROSS JOIN unnest(ARRAY['foundation_runtime','foundation_auth','foundation_identity']) r
        CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES']) priv
        WHERE relnamespace='public'::regnamespace AND relkind='r' ORDER BY 1,2,3`);
    if (!filesOnly) {
      assert.deepEqual(
        await read(
          `SELECT p.status,a.quantity::text,e.state FROM project p
      JOIN project_assignment a ON (p.tenant_id,p.id)=(a.tenant_id,a.project_id)
      JOIN project_assignment_event e ON (e.tenant_id,e.project_id,e.assignment_id)=(a.tenant_id,a.project_id,a.id)
      WHERE p.name=$1 AND e.version=2`,
          [card.house.project],
        ),
        [
          {
            status: "ACTIVE",
            quantity: card.works[0].volume,
            state: "ACKNOWLEDGED",
          },
        ],
      );
      const amounts = await read(
        `SELECT b.physical::text FROM inventory_balance b JOIN iam_organization o ON b.tenant_id=o.id
      WHERE o.name=$1 AND b.physical>0 ORDER BY b.physical DESC`,
        [card.house.company],
      );
      assert.deepEqual(
        amounts.map((x) => x.physical),
        card.stock.map((x) => x.amount),
      );
      assert.equal(
        (
          await read(
            "SELECT 1 FROM equipment_asset WHERE inventory_number=$1",
            [card.stock[1].serial],
          )
        ).length,
        1,
      );
    }
    const files = await read(
      "SELECT scan_result, digest=sha256(content) AS valid FROM private_attachment",
    );
    assert.ok(files.every((f) => f.valid));
    const clean = files.filter((f) => f.scan_result === "clean").length;
    const blocked = files.filter((f) => f.scan_result === "infected").length;
    if (filesOnly) assert.ok(clean > 0 && blocked > 0);
    for (const user of [auth, op])
      await assert.rejects(
        user.query("SELECT content FROM private_attachment LIMIT 0"),
        { code: "42501" },
      );
    assert.equal(
      (await auth.query("SELECT count(*)::int n FROM clean_attachment_content"))
        .rows[0].n,
      clean,
    );
    console.log(
      "Verified",
      JSON.stringify({
        tables: tables.length,
        rows: snapshot.reduce((n, r) => n + r.n, 0),
        privileges: acl.length,
        clean,
        blocked,
      }),
    );
    return { snapshot, acl };
  } finally {
    await Promise.all([db.end(), auth.end(), op.end()]);
  }
}
async function main() {
  assert.equal(process.argv.length, 2);
  assert.ok(
    process.env.npm_execpath,
    "Use pnpm exec node docs/pilot/transfer.mjs",
  );
  assert.ok(!process.env.DOCKER_HOST && !process.env.FOUNDATION_PG_BIN);
  const endpoint = execFileSync(
    "docker",
    ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
    { encoding: "utf8" },
  ).trim();
  assert.match(
    endpoint,
    /^(npipe:\/\/\/\/\.\/pipe\/docker(?:DesktopLinuxEngine|_engine)|unix:\/\/\/var\/run\/docker\.sock)$/,
  );
  const first = await instance("first");
  const { env } = first;
  await first.command("config", "--quiet");
  try {
    await first.command("up", "-d", "--wait");
    await runPnpm(["db:migrate:deploy"], { env });
    await addFilesDb(first);
    await testDomain(env, await findOpenSSL());
    // Separate access-test tenants exercise both clean and quarantined attachments.
    const scanner =
      process.platform === "win32" ? await startQaScanner() : undefined;
    try {
      if (process.platform === "win32") assert.ok(scanner);
      process.env.ATTACHMENT_REQUIRE_SCAN_TEST = "1";
      if (scanner) process.env.ATTACHMENT_CLAMD_SOCKET = scanner.socket;
      const { exerciseAccess } =
        await import("../../apps/api/dist-test/test/access.integration.js");
      const { createDatabase } =
        await import("../../apps/api/dist-test/src/common/database.js");
      const ownerDb = createDatabase(useFiles(env.MIGRATION_DATABASE_URL));
      const authDb = createDatabase(
        useFiles(env.FOUNDATION_TEST_AUTH_DATABASE_URL),
      );
      const runtime = createDatabase(useFiles(env.DATABASE_URL));
      try {
        await exerciseAccess(
          ownerDb.prisma,
          authDb.prisma,
          undefined,
          runtime.prisma,
        );
      } finally {
        await Promise.all([ownerDb.close(), authDb.close(), runtime.close()]);
      }
    } finally {
      await scanner?.close();
    }
    const before = await inspect(first);
    const attachments = await inspect(first, true);
    const second = await instance("second");
    try {
      await second.command("up", "-d", "--wait");
      await addFilesDb(second);
      const start = performance.now();
      await copy(first, second, database);
      await copy(first, second, filesDb);
      const duration = performance.now() - start;
      await first.command("stop", "postgres");
      const check = performance.now();
      assert.deepEqual(await inspect(second), before);
      assert.deepEqual(await inspect(second, true), attachments);
      console.log(
        "Independent local PostgreSQL transfer PASS",
        JSON.stringify({
          streamAndRestoreMs: Math.round(duration),
          verifyMs: Math.round(performance.now() - check),
        }),
      );
    } finally {
      await second.command("down", "--volumes");
    }
  } finally {
    await first.command("down", "--volumes");
  }
}
await main();
