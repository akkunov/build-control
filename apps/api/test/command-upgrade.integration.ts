import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { Client } from "pg";

// Called only with the validated URL of the disposable migration database.
export async function verifyCommandUpgrade(ownerUrl: string) {
  const owner = new Client({ connectionString: ownerUrl });
  const upgradeUrl = new URL(ownerUrl);
  upgradeUrl.pathname += "_upgrade";
  const database = upgradeUrl.pathname.slice(1);
  assert.match(database, /^foundation_test_[a-f0-9]{16}_upgrade$/);
  const db = new Client({ connectionString: upgradeUrl.href });
  await owner.connect();
  try {
    await owner.query(`CREATE DATABASE "${database}"`);
    await db.connect();
    const root = "prisma/migrations/";
    const migration = "20261218010000_command_infrastructure";
    const dirs = await readdir(root, { withFileTypes: true });
    for (const name of dirs
      .filter((d) => d.isDirectory() && d.name < migration)
      .map((d) => d.name)
      .sort())
      await db.query(await readFile(root + name + "/migration.sql", "utf8"));
    const tenant = randomUUID(),
      actor = randomUUID(),
      member = randomUUID(),
      scope = randomUUID(),
      key = randomUUID(),
      generation = randomUUID();
    const payload = {
      tenantId: tenant,
      membershipId: member,
      role: "DIR",
      kind: "project",
      resourceId: scope,
      active: true,
      expectedVersion: 0,
      generation: null,
      commandKey: key,
      policies: [],
      reason: "QA upgrade",
    };
    await db.query(
      "INSERT INTO iam_organization(id,name,updated_at) VALUES ($1,'QA',now())",
      [tenant],
    );
    await db.query(
      "INSERT INTO iam_user(id,display_name,updated_at) VALUES ($1,'QA',now())",
      [actor],
    );
    await db.query(
      "INSERT INTO iam_membership(id,tenant_id,user_id,updated_at) VALUES ($1,$2,$3,now())",
      [member, tenant, actor],
    );
    await db.query(
      "INSERT INTO access_resource VALUES ($1,'project',$2,'QA')",
      [tenant, scope],
    );
    await db.query(
      "INSERT INTO access_event(tenant_id,actor_id,command_key,membership_id,role,kind,resource_id,generation,version,payload) VALUES($1,$2,$3,$4,'DIR','project',$5,$6,1,$7)",
      [tenant, actor, key, member, scope, generation, payload],
    );
    await db.query(await readFile(root + migration + "/migration.sql", "utf8"));
    const receipt = await db.query(
      "SELECT a.result, a.fact_id=f.id AS linked, a.request_hash=sha256(convert_to(($1::jsonb)::text,'UTF8')) AS same, a.occurred_at=f.occurred_at AS original_time FROM command_audit a JOIN access_event f USING(tenant_id,actor_id,command_key) WHERE a.operation='access.assignment'",
      [payload],
    );
    assert.deepEqual(receipt.rows, [
      {
        result: { version: 1, generation },
        linked: true,
        same: true,
        original_time: true,
      },
    ]);
    assert.equal((await db.query("SELECT * FROM command_outbox")).rowCount, 0);
  } finally {
    await db.end();
    await owner.end();
  }
}
