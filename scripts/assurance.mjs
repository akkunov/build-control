import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
const { Client } = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
)("pg");
const clients = 20;

async function measure(name, rounds, job) {
  const times = [];
  const start = performance.now();
  await Promise.all(
    Array.from({ length: clients }, async (_, i) => {
      for (let j = 0; j < rounds; j++) {
        const t = performance.now();
        await job(i, j);
        times.push(performance.now() - t);
      }
    }),
  );
  const elapsed = performance.now() - start;
  times.sort((a, b) => a - b);
  const p = (n) => Math.ceil(times[Math.ceil((times.length * n) / 100) - 1]);
  console.log(
    name,
    JSON.stringify({
      clients,
      n: times.length,
      p50: p(50),
      p95: p(95),
      p99: p(99),
      max: p(100),
      perSecond: Math.round((times.length * 1000) / elapsed),
    }),
  );
}

export async function benchmark(call, projectId) {
  const shared = {
    commandKey: randomUUID(),
    kind: "CREATE",
    name: "QA " + randomUUID(),
    address: "Бишкек",
    foremanId: null,
    layout: { blocks: 1, floors: 3, numbering: { start: 1, skipZero: true } },
  };
  const retries = await Promise.all(
    Array.from({ length: 4 }, () => call("command", shared)),
  );
  for (const result of retries) {
    assert.equal(result.status, 200);
    assert.ok(result.body.projectId);
    assert.equal(result.body.projectId, retries[0].body.projectId);
  }
  assert.equal(
    (await call("command", { ...shared, name: "QA conflict" })).status,
    409,
  );
  console.log("AT-44 concurrent CREATE x4 + changed payload 409 PASS");
  const ids = new Set();
  await measure("HTTPS CREATE ms", 1, async () => {
    const { status, body } = await call("command", {
      commandKey: randomUUID(),
      kind: "CREATE",
      name: "QA " + randomUUID(),
      address: "Бишкек",
      foremanId: null,
      layout: { blocks: 1, floors: 3, numbering: { start: 1, skipZero: true } },
    });
    assert.equal(status, 200);
    assert.ok(body.projectId);
    ids.add(body.projectId);
  });
  assert.equal(ids.size, clients);
  await measure("HTTPS query ms", 3, async () => {
    const { status, body } = await call("query", { projectId });
    assert.equal(status, 200);
    assert.equal(body.projects[0].status, "CLOSED");
  });
}

async function snapshot(db) {
  const roles = [
    "foundation_runtime",
    "foundation_identity",
    "foundation_auth",
  ];
  const { rows } = await db.query(
    `select rolname from pg_roles where rolname=any($1) and not (rolsuper or rolcreaterole or rolcreatedb or rolreplication or rolbypassrls or has_schema_privilege(rolname,'public','CREATE') or has_database_privilege(rolname,current_database(),'CREATE'))`,
    [roles],
  );
  assert.equal(rows.length, roles.length);
  const privileges = (
    await db.query(
      `select r,relname,priv,has_table_privilege(r,c.oid,priv) allowed from pg_class c cross join unnest($1::text[]) r cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES']) priv where relnamespace='public'::regnamespace and relkind='r' order by 1,2,3`,
      [roles],
    )
  ).rows;
  for (const { r, relname, priv, allowed } of privileges) {
    if (["TRUNCATE", "TRIGGER"].includes(priv))
      assert.equal(allowed, false, relname);
    if (["inventory_fact", "command_audit"].includes(relname))
      assert.equal(
        allowed,
        r === "foundation_auth" && ["SELECT", "INSERT"].includes(priv),
        r + " " + relname + " " + priv,
      );
  }
  const tables = {};
  for (const name of new Set(privileges.map((x) => x.relname))) {
    const table = '"' + name.replaceAll('"', '""') + '"';
    tables[name] = (
      await db.query(
        `select count(*)::int n,md5(string_agg(h,'' order by h)) digest from (select md5(to_jsonb(t)::text) h from public.${table} t) s`,
      )
    ).rows[0];
  }
  assert.ok(tables.inventory_fact.n > 0 && tables.command_audit.n > 0);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from command_audit a left join command_outbox o on a.id=o.event_id where o.event_id is null",
      )
    ).rows[0].n,
    0,
  );
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int n FROM inventory_balance WHERE physical<0 OR held<0 OR held>physical",
      )
    ).rows[0].n,
    0,
  );
  return { tables, privileges };
}

export async function restore(connectionString, exec) {
  const url = new URL(connectionString);
  assert.equal(url.hostname, "127.0.0.1");
  assert.match(url.pathname, /^\/foundation_test_[a-f0-9]{16}$/);
  const source = url.pathname.slice(1);
  const target = source + "_restore";
  const dump = "/tmp/" + source + ".dump";
  const user = "foundation_migrate";
  const db = new Client({ connectionString });
  url.pathname = "/" + target;
  const copy = new Client({ connectionString: url.href });
  try {
    await db.connect();
    await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const token = (await db.query("SELECT pg_export_snapshot() AS token"))
      .rows[0].token;
    const before = await snapshot(db);
    const start = performance.now();
    await exec(
      "pg_dump",
      "-U",
      user,
      "-Fc",
      "--snapshot=" + token,
      "-f",
      dump,
      source,
    );
    await db.query("COMMIT");
    const restoreStart = performance.now();
    await db.query("CREATE DATABASE " + target + " TEMPLATE template0");
    await db.query("REVOKE ALL ON DATABASE " + target + " FROM PUBLIC");
    await db.query(
      "GRANT CONNECT ON DATABASE " +
        target +
        " TO foundation_runtime,foundation_identity,foundation_auth",
    );
    await exec(
      "pg_restore",
      "-U",
      user,
      "--exit-on-error",
      "--single-transaction",
      "-d",
      target,
      dump,
    );
    await copy.connect();
    assert.deepEqual(await snapshot(copy), before);
    await copy.query("SET ROLE foundation_auth");
    assert.equal(
      (await copy.query("SELECT count(*)::int n FROM inventory_fact")).rows[0]
        .n,
      before.tables.inventory_fact.n,
    );
    await assert.rejects(copy.query("DELETE FROM inventory_fact WHERE false"), {
      code: "42501",
    });
    await copy.query("SET ROLE foundation_runtime");
    await assert.rejects(copy.query("SELECT * FROM inventory_fact LIMIT 0"), {
      code: "42501",
    });
    await copy.query("RESET ROLE");
    console.log(
      "Restore verified",
      JSON.stringify({
        dumpMs: Math.round(restoreStart - start),
        restoreAndVerifyMs: Math.ceil(performance.now() - restoreStart),
        tables: Object.keys(before.tables).length,
        rows: Object.values(before.tables).reduce((s, t) => s + t.n, 0),
        privileges: before.privileges.length,
      }),
    );
    await scale(copy, url.href);
  } finally {
    await Promise.all([db.end(), copy.end()]);
    await exec("rm", "-f", dump);
  }
}

// Isolate cardinality testing from business records. LIKE retains checks and
// indexes but intentionally omits cross-module foreign keys and triggers.
async function scale(db, connectionString) {
  await db.query(`
 CREATE SCHEMA bench;
 CREATE TABLE bench.project (LIKE public.project INCLUDING ALL);
 CREATE TABLE bench.assignment (LIKE public.project_assignment INCLUDING ALL);
 CREATE TABLE bench.fact (LIKE public.inventory_fact INCLUDING ALL);
 INSERT INTO bench.project(tenant_id,id,name,status,version)
 SELECT md5((i%10)::text)::uuid,md5(i::text)::uuid,'QA '||i,'ACTIVE',1 FROM generate_series(1,100) i;
 INSERT INTO bench.assignment(tenant_id,project_id,id,brigade_id,line_id,revision,unit_scale,segment,quantity,deadline,description)
 SELECT tenant_id,id,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),1,0,i::text,100,current_date,'QA' FROM bench.project CROSS JOIN generate_series(1,100) i;
 INSERT INTO bench.fact(tenant_id,id,document_id,line_id,kind,material_id,unit_id,from_id,to_id,quantity)
 SELECT tenant_id,gen_random_uuid(),gen_random_uuid(),id,'MOVE',project_id,tenant_id,id,project_id,1 FROM bench.assignment CROSS JOIN generate_series(1,10);
 ANALYZE bench.project; ANALYZE bench.assignment; ANALYZE bench.fact;`);
  const sql = `select sum(quantity)::int n from bench.fact where tenant_id=md5(($1::int%10)::text)::uuid and material_id=md5($1::text)::uuid`;
  const pool = Array.from(
    { length: clients },
    () => new Client({ connectionString }),
  );
  try {
    await Promise.all(pool.map((c) => c.connect()));
    await measure("SQL aggregate ms", 25, async (i, j) => {
      const { rows } = await pool[i].query(sql, [
        1 + ((j * clients + i) % 100),
      ]);
      assert.equal(rows[0].n, 1000);
    });
    console.log(
      (await db.query("EXPLAIN (ANALYZE, BUFFERS, MEMORY) " + sql, [1])).rows
        .map((x) => x["QUERY PLAN"])
        .join("\n"),
    );
    console.log(
      "Client RSS MiB",
      Math.ceil(process.memoryUsage().rss / 1048576),
    );
  } finally {
    await Promise.all(pool.map((c) => c.end()));
  }
}
