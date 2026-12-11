import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { randomBytes } from "node:crypto";

const { Client } = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
)("pg");
const ensure = (condition, name) => {
  if (!condition) throw new Error(name);
};
let step = "configuration";
try {
  const env = parseEnv(readFileSync(".env", "utf8"));
  const urls = [
    [
      new URL(env.MIGRATION_DATABASE_URL),
      "foundation_migrate",
      env.POSTGRES_MIGRATION_PASSWORD,
    ],
    [
      new URL(env.DATABASE_URL),
      "foundation_runtime",
      env.POSTGRES_RUNTIME_PASSWORD,
    ],
  ];
  ensure(
    urls[0][2] && urls[1][2] && urls[0][2] !== urls[1][2],
    "independent-credentials",
  );
  for (const [url, role, password] of urls) {
    step = role;
    ensure(
      url.protocol === "postgresql:" &&
        url.hostname === "127.0.0.1" &&
        url.port === "5432" &&
        url.pathname === "/build_control" &&
        decodeURIComponent(url.username) === role &&
        decodeURIComponent(url.password) === password,
      "local-target",
    );
    const config = {
      host: url.hostname,
      port: Number(url.port),
      database: "build_control",
      user: role,
      password,
      connectionTimeoutMillis: 3000,
    };
    const bad = new Client({
      ...config,
      password: randomBytes(32).toString("hex"),
    });
    let rejected = false;
    try {
      await bad.connect();
    } catch (error) {
      rejected = error.code === "28P01";
    } finally {
      await bad.end();
    }
    ensure(rejected, "wrong-password-rejected");
    const client = new Client(config);
    try {
      await client.connect();
      const {
        rows: [row],
      } = await client.query(`
        SELECT current_user AS role, session_user AS session_role,
          current_database() AS database, current_setting('server_version_num') AS version,
          rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls,
          EXISTS (SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid) AS member_of_role,
          has_database_privilege(current_user, current_database(), 'CONNECT') AS db_connect,
          has_database_privilege(current_user, current_database(), 'CREATE') AS db_create,
          has_database_privilege(current_user, current_database(), 'TEMP') AS db_temp,
          has_schema_privilege(current_user, 'public', 'USAGE') AS schema_usage,
          has_schema_privilege(current_user, 'public', 'CREATE') AS schema_create,
          EXISTS (SELECT 1 FROM pg_namespace WHERE nspowner = pg_roles.oid) AS owns_schema,
          EXISTS (SELECT 1 FROM pg_class WHERE relowner = pg_roles.oid) AS owns_relation,
          has_database_privilege(current_user, 'postgres', 'TEMP') AS maintenance_temp
        FROM pg_roles WHERE rolname = current_user
      `);
      ensure(
        row.role === role &&
          row.session_role === role &&
          row.database === "build_control" &&
          row.version === "180007" &&
          row.rolcanlogin &&
          row.db_connect,
        "authenticated-peer",
      );
      console.log(
        JSON.stringify({
          role,
          authenticated: true,
          wrongPassword: "28P01",
          ...row,
        }),
      );
      if (role === "foundation_runtime") {
        for (const key of [
          "rolsuper",
          "rolcreatedb",
          "rolcreaterole",
          "rolreplication",
          "rolbypassrls",
          "member_of_role",
          "db_create",
          "db_temp",
          "schema_usage",
          "schema_create",
          "owns_schema",
          "owns_relation",
        ]) {
          ensure(row[key] === false, `unexpected-${key}`);
        }
      } else {
        ensure(row.db_create && row.schema_create, "migration-ddl");
        const {
          rows: [state],
        } = await client.query(`
          SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS migration_history,
            to_regclass('public.foundation_probe') IS NOT NULL AS foundation_probe
        `);
        console.log(JSON.stringify(state));
        if (state.migration_history) {
          const { rows } = await client.query(
            "SELECT migration_name, finished_at IS NOT NULL AS finished, rolled_back_at IS NOT NULL AS rolled_back FROM public._prisma_migrations ORDER BY started_at",
          );
          console.log(JSON.stringify(rows));
        }
      }
    } finally {
      await client.end();
    }
  }
} catch (error) {
  const code =
    typeof error.code === "string" && /^[A-Z0-9_]{3,32}$/.test(error.code)
      ? error.code
      : "CHECK_FAILED";
  console.error(`Local PostgreSQL verification failed at ${step} (${code})`);
  process.exitCode = 1;
}
