import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import {
  changeAssignment,
  type Identity,
} from "../src/modules/access/service.js";
import { readStorage, writeStorage } from "../src/modules/storage/service.js";
type Member = Identity & { membershipId: string };
export async function exerciseStorage(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Member,
  eng: Member,
  wh: Member,
  next: Member,
  brg: Member,
  tenantId: string,
  foreign: string,
  projectId: string,
  brigadeId: string,
) {
  const command = (data: object) => ({
    tenantId,
    commandKey: randomUUID(),
    ...data,
  });
  const write = (data: object) => writeStorage(db, dir, command(data));
  const read = (who: Identity) => readStorage(db, who, { tenantId });
  const warehouse = {
    kind: "WAREHOUSE",
    name: "QA Central",
    holderId: wh.membershipId,
    projectId: null,
  };
  await assert.rejects(readStorage(db, dir, { tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(read(eng), { status: 403 });
  await assert.rejects(writeStorage(db, wh, command(warehouse)), {
    status: 403,
  });
  await assert.rejects(write({ ...warehouse, holderId: brg.membershipId }), {
    status: 404,
  });
  await assert.rejects(write({ ...warehouse, projectId: randomUUID() }), {
    status: 404,
  });
  const central = await write(warehouse);
  await assert.rejects(write(warehouse), { status: 422 });
  await assert.rejects(
    db.$executeRaw`INSERT INTO stock_location(tenant_id,id,warehouse_id,kind,name,holder_id) VALUES(${foreign}::uuid,gen_random_uuid(),${central.id}::uuid,'TEMP','foreign',${wh.membershipId}::uuid)`,
    /23503/,
  );
  const site = await write({ ...warehouse, projectId });
  const other = await write({ ...warehouse, projectId, name: "QA Other" });
  const location = {
    kind: "LOCATION",
    name: "QA",
    warehouseId: central.id,
    holderId: wh.membershipId,
    type: "ZONE",
    brigadeId: null,
  };
  const zone = await write(location);
  for (const type of ["TEMP", "TRANSIT", "QUARANTINE", "SERVICE"])
    await write({ ...location, name: type, type });
  const pair = {
    ...location,
    type: "BRIGADE",
    holderId: brg.membershipId,
    brigadeId,
  };
  await assert.rejects(write(pair), { status: 404 });
  const race = await Promise.allSettled(
    [site, other].map((w) => write({ ...pair, warehouseId: w.id })),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(
    write({ ...pair, warehouseId: site.id, name: "Duplicate crew storage" }),
    { status: 409 },
  );
  assert.equal((await read(brg)).locations.length, 1);
  assert.equal((await read(wh)).locations.length, 0);
  assert.equal((await read(dir)).locations.length, 6);
  const grant = {
    tenantId,
    commandKey: randomUUID(),
    kind: "warehouse" as const,
    resourceId: central.id,
    membershipId: next.membershipId,
    role: "WH" as const,
    active: true,
    policies: [],
    generation: null,
    expectedVersion: 0,
    reason: "QA",
  };
  const propose = {
    kind: "PROPOSE",
    id: zone.id,
    expectedVersion: 1,
    holderId: next.membershipId,
    reason: "QA",
    document: "QA-123",
    reconciled: true,
  };
  await assert.rejects(write(propose), { status: 404 });
  const access = await changeAssignment(db, dir, grant);
  assert.equal((await read(next)).locations.length, 5);
  await assert.rejects(write({ ...propose, reconciled: false }), {
    status: 422,
  });
  await write(propose);
  const accept = command({ kind: "ACCEPT", id: zone.id, expectedVersion: 2 });
  await assert.rejects(writeStorage(db, dir, accept), { status: 403 });
  await assert.rejects(
    write({ kind: "CLOSE", id: zone.id, expectedVersion: 2 }),
    { code: "NODE_IN_USE" },
  );
  const accepted = await writeStorage(db, next, accept);
  assert.deepEqual(await writeStorage(db, next, accept), accepted);
  assert.equal(
    (await read(dir)).locations.find((l) => l.id === zone.id)?.holderId,
    next.membershipId,
  );
  assert.equal(
    (await read(dir)).history.filter((e) => e.targetId === zone.id).length,
    3,
  );
  await changeAssignment(db, dir, {
    ...grant,
    active: false,
    commandKey: randomUUID(),
    expectedVersion: access.version,
    generation: access.generation,
  });
  await assert.rejects(writeStorage(db, next, accept), { status: 403 });
  assert.equal((await read(next)).locations.length, 0);
  const close = { kind: "CLOSE", id: zone.id, expectedVersion: 3 };
  await assert.rejects(write({ ...close, expectedVersion: 1 }), {
    code: "VERSION_CONFLICT",
  });
  for (const kind of ["STOCK", "HOLD", "TRANSFER", "CUSTODY"]) {
    await owner.$executeRaw`INSERT INTO storage_blocker VALUES(${tenantId}::uuid,${zone.id}::uuid,gen_random_uuid(),${kind})`;
    await assert.rejects(write(close), { code: "NODE_IN_USE" });
    await owner.$executeRaw`DELETE FROM storage_blocker WHERE tenant_id=${tenantId}::uuid AND location_id=${zone.id}::uuid`;
  }
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_storage_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(write(close));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_storage_fail`;
  }
  assert.equal(
    (await read(dir)).locations.find((l) => l.id === zone.id)?.active,
    true,
  );
  await write(close);
  await assert.rejects(
    owner.$executeRaw`INSERT INTO storage_blocker(tenant_id,location_id,source_id,kind) VALUES(${tenantId}::uuid,${zone.id}::uuid,gen_random_uuid(),'HOLD')`,
    /23503/,
  );
  await assert.rejects(
    db.$executeRaw`DELETE FROM storage_event WHERE tenant_id=${tenantId}::uuid AND target_id=${zone.id}::uuid`,
    /42501/,
  );
  assert.equal(
    (await read(dir)).locations.find((l) => l.id === zone.id)?.active,
    false,
  );
  console.log(
    "OPS-07/13 storage: tenant, scope, custody race, transfer, revoked replay, blockers and rollback PASS",
  );
}
