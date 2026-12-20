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
    const project = randomUUID(),
      block = randomUUID(),
      floor = randomUUID(),
      zone = randomUUID(),
      unit = randomUUID(),
      work = randomUUID(),
      line = randomUUID();
    let seeded = false;
    for (const name of dirs
      .filter((d) => d.isDirectory() && d.name > migration)
      .map((d) => d.name)
      .sort()) {
      await db.query(await readFile(root + name + "/migration.sql", "utf8"));
      if (name !== "20261220000000_work_plans") continue;
      await db.query(
        "INSERT INTO project(tenant_id,id,name,status,version) VALUES ($1,$2,'Upgrade','ACTIVE',1)",
        [tenant, project],
      );
      await db.query("INSERT INTO project_block VALUES ($1,$2,$3,'A')", [
        tenant,
        project,
        block,
      ]);
      await db.query("INSERT INTO project_floor VALUES ($1,$2,$3,$4,'-1')", [
        tenant,
        project,
        floor,
        block,
      ]);
      await db.query("INSERT INTO project_zone VALUES ($1,$2,$3,$4,'East')", [
        tenant,
        project,
        zone,
        floor,
      ]);
      await db.query(
        "INSERT INTO catalog_measurement_unit VALUES ($1,$2,'m2',2)",
        [tenant, unit],
      );
      await db.query(
        "INSERT INTO project_work_type SELECT $1,gen_random_uuid(),'Existing '||i,$2 FROM generate_series(1,1200) i",
        [tenant, unit],
      );
      await db.query(
        "INSERT INTO project_work_type VALUES ($1,$2,'Existing 1',$3)",
        [tenant, work, unit],
      );
      await db.query(
        "INSERT INTO project_plan_line VALUES ($1,$2,$3,$4,$5,$6,2)",
        [tenant, project, line, zone, work, unit],
      );
      await db.query(
        "INSERT INTO project_plan_revision(tenant_id,project_id,line_id,revision,unit_scale,quantity,deadline,approved_by) VALUES ($1,$2,$3,1,2,9007199254740993.01,'2027-06-30',$4)",
        [tenant, project, line, actor],
      );
      seeded = true;
    }
    assert.ok(seeded);
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM project_work_type WHERE tenant_id=$1 AND active AND version=1 AND code IS NULL",
          [tenant],
        )
      ).rows[0].n,
      1201,
    );
    assert.deepEqual(
      (
        await db.query(
          "SELECT w.id,l.zone_id,r.quantity::text AS qty,a.accepted FROM project_plan_line l JOIN project_work_type w ON w.tenant_id=l.tenant_id AND w.id=l.work_type_id JOIN project_plan_revision r ON r.tenant_id=l.tenant_id AND r.project_id=l.project_id AND r.line_id=l.id LEFT JOIN project_plan_acceptance a ON a.tenant_id=l.tenant_id AND a.project_id=l.project_id AND a.line_id=l.id WHERE l.tenant_id=$1 AND l.id=$2",
          [tenant, line],
        )
      ).rows,
      [{ id: work, zone_id: zone, qty: "9007199254740993.01", accepted: null }],
    );
    console.log(
      "DIR-14 upgrade: 1201 legacy records, homonyms, zone and exact volume preserved",
    );
  } finally {
    await db.end();
    await owner.end();
  }
}
