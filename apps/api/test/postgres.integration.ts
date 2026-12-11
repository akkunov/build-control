import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabase } from "../src/common/database.js";

test("real PostgreSQL migration evidence, interactive rollback and runtime grants", async (t) => {
  const dbName = process.env.FOUNDATION_TEST_DATABASE;
  assert.match(dbName ?? "", /^foundation_test_[a-f0-9]{16}$/);

  function testUrl(name: "MIGRATION_DATABASE_URL" | "DATABASE_URL") {
    const value = process.env[name];
    assert.ok(value, `${name} is required`);
    const url = new URL(value);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, `/${dbName}`);
    return value;
  }

  const owner = createDatabase(testUrl("MIGRATION_DATABASE_URL"));
  const runtime = createDatabase(testUrl("DATABASE_URL"));
  t.after(async () => {
    await Promise.all([owner.close(), runtime.close()]);
  });

  const version = await owner.prisma.$queryRaw<
    { version: string }[]
  >`SELECT current_setting('server_version_num') AS version`;
  assert.deepEqual(version, [{ version: "180007" }]);
  const migrations = await owner.prisma.$queryRaw<
    { migration_name: string; finished: boolean }[]
  >`
    SELECT migration_name, finished_at IS NOT NULL AS finished FROM "_prisma_migrations"
  `;
  assert.deepEqual(migrations, [
    { migration_name: "20261210000000_foundation_probe", finished: true },
  ]);

  const id = randomUUID();
  const abort = new Error("Rollback sentinel");
  await assert.rejects(
    owner.prisma.$transaction(async (tx) => {
      await tx.foundationProbe.create({ data: { id } });
      assert.deepEqual(await tx.foundationProbe.findUnique({ where: { id } }), {
        id,
      });
      throw abort;
    }),
    (error) => error === abort,
  );
  assert.equal(
    await owner.prisma.foundationProbe.findUnique({ where: { id } }),
    null,
  );

  assert.deepEqual(
    await runtime.prisma.$queryRaw`SELECT current_user AS role`,
    [{ role: "foundation_runtime" }],
  );
  await assert.rejects(
    runtime.prisma.foundationProbe.create({ data: { id } }),
    (error: unknown) =>
      error instanceof Error &&
      typeof error.cause === "object" &&
      error.cause !== null &&
      "originalCode" in error.cause &&
      error.cause.originalCode === "42501",
  );
});
