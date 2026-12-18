import assert from "node:assert/strict";
import { test } from "node:test";
import { exerciseAccess } from "./access.integration.js";
import { createDatabase } from "../src/common/database.js";

test("disposable DEV-04.3 integration and four HTTPS fixtures", async (t) => {
  const name = process.env.FOUNDATION_TEST_DATABASE,
    password = process.env.FOUNDATION_TEST_BROWSER_PASSWORD;
  assert.ok(name && /^foundation_test_[0-9a-f]{16}$/.test(name));
  assert.ok(password && /^[0-9a-f]{48}$/.test(password));
  function connect(raw: string | undefined) {
    assert.ok(raw);
    const url = new URL(raw);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, "/" + name);
    return createDatabase(raw, { connectionTimeoutMillis: 5000 });
  }
  const owner = connect(process.env.MIGRATION_DATABASE_URL),
    auth = connect(process.env.FOUNDATION_TEST_AUTH_DATABASE_URL);
  t.after(() => Promise.all([owner.close(), auth.close()]).then(() => {}));
  await exerciseAccess(owner.prisma, auth.prisma, password);
});
