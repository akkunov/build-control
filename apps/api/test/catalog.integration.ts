import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import { readCatalog, writeCatalog } from "../src/modules/catalog/service.js";
export async function exerciseCatalog(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  eng: Identity,
  tenantId: string,
  foreign: string,
) {
  const command = (values: object) => ({
    tenantId,
    commandKey: randomUUID(),
    ...values,
  });
  const write = (values: object) => writeCatalog(db, dir, command(values));
  const page = () => readCatalog(db, dir, { tenantId });
  await assert.rejects(readCatalog(db, eng, { tenantId }), { status: 403 });
  await assert.rejects(readCatalog(db, dir, { tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(write({ kind: "UNIT", symbol: "шт.", scale: 2 }), {
    status: 422,
  });
  const unit = await write({ kind: "UNIT", symbol: "шт.", scale: 0 });
  const cat = await write({ kind: "CATEGORY", name: "Инструменты" });
  const input = command({
    kind: "CREATE",
    name: "Дрель",
    unitId: unit.id,
    categoryId: cat.id,
    usageType: "RETURNABLE",
    trackingMode: "INDIVIDUAL",
  });
  const item = await writeCatalog(db, dir, input);
  assert.deepEqual(await writeCatalog(db, dir, input), item);
  await assert.rejects(writeCatalog(db, eng, input), { status: 403 });
  await assert.rejects(writeCatalog(db, dir, { ...input, name: "Other" }), {
    code: "KEY_CONFLICT",
  });
  await assert.rejects(
    write({ ...input, commandKey: randomUUID(), unitId: randomUUID() }),
    { status: 404 },
  );
  await assert.rejects(write({ ...input, quantity: "10" }), { status: 422 });
  assert.equal((await page()).materials.length, 1);
  const edit = {
    kind: "EDIT",
    name: "Дрель 12 В",
    categoryId: cat.id,
    id: item.id,
    expectedVersion: 1,
  };
  await assert.rejects(write({ ...edit, unitId: unit.id }), { status: 422 });
  const race = await Promise.allSettled([
    write(edit),
    write({ ...edit, name: "Дрель 18 В" }),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(write(edit), { code: "VERSION_CONFLICT" });
  const archive = {
    kind: "SET_ACTIVE",
    id: item.id,
    active: false,
    expectedVersion: 2,
  };
  for (const kind of ["BALANCE", "HOLD", "TRANSIT", "ASSIGNMENT", "REQUEST"]) {
    await owner.$executeRaw`INSERT INTO catalog_material_reference VALUES (${tenantId}::uuid,${item.id}::uuid,${kind},${randomUUID()}::uuid)`;
    await assert.rejects(write(archive), { code: "NODE_IN_USE" });
    await owner.$executeRaw`DELETE FROM catalog_material_reference WHERE tenant_id=${tenantId}::uuid AND material_id=${item.id}::uuid`;
  }
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_catalog_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(write(archive));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_catalog_fail`;
  }
  assert.equal((await page()).materials[0]?.version, 2);
  await write(archive);
  assert.equal((await page()).materials[0]?.active, false);
  await write({ ...archive, active: true, expectedVersion: 3 });
  assert.equal((await page()).materials[0]?.active, true);
  await assert.rejects(
    db.$executeRaw`DELETE FROM catalog_event WHERE target_id=${item.id}::uuid`,
  );
  console.log(
    "OPS-08 catalog: scope, replay, race, archive guards, rollback PASS",
  );
  return item.id;
}
