import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import { readCatalog, writeCatalog } from "../src/modules/catalog/service.js";
import { readLibrary } from "../src/modules/catalog/library-service.js";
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
  // A legacy work-plan unit may coexist with the whole-piece inventory unit.
  const planUnit = randomUUID();
  await owner.$executeRaw`INSERT INTO catalog_measurement_unit(tenant_id,id,symbol,scale)
    VALUES (${tenantId}::uuid,${planUnit}::uuid,'шт',2)`;
  const inputLibrary = { tenantId, language: "ru", kind: "EQUIPMENT" };
  const library = await readLibrary(db, dir, inputLibrary);
  assert.equal(library.total, 764);
  assert.equal(library.items.length, 20);
  assert.equal(
    library.units.filter((u) => u.symbol === "шт" && u.present).length,
    1,
  );
  assert.ok(library.next);
  const empty = await readLibrary(db, dir, {
    ...inputLibrary,
    query: "__absent__",
  });
  assert.deepEqual([empty.total, empty.next, empty.items], [0, null, []]);
  const second = await readLibrary(db, dir, {
    ...inputLibrary,
    after: library.next,
  });
  assert.ok(
    second.items.every(
      (row) => !library.items.some((x) => x.code === row.code),
    ),
  );
  await assert.rejects(readLibrary(db, eng, inputLibrary), { status: 403 });
  await assert.rejects(
    readLibrary(db, dir, { ...inputLibrary, tenantId: foreign }),
    { status: 403 },
  );
  await assert.rejects(
    readLibrary(db, dir, { ...inputLibrary, after: "unknown" }),
    { status: 422 },
  );
  const adopt = command({
    kind: "ADOPT",
    code: "drilling.rotary.800",
    edition: library.edition,
    language: "ru",
  });
  await assert.rejects(writeCatalog(db, eng, adopt), { status: 403 });
  await assert.rejects(writeCatalog(db, dir, { ...adopt, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(writeCatalog(db, dir, { ...adopt, edition: "older" }), {
    status: 409,
  });
  await assert.rejects(writeCatalog(db, dir, { ...adopt, code: "unknown" }), {
    status: 422,
  });
  await assert.rejects(
    writeCatalog(db, dir, { ...adopt, usageType: "CONSUMABLE" }),
    { status: 422 },
  );
  const fresh = command({
    kind: "ADOPT",
    code: "concrete.ready.300",
    edition: library.edition,
    language: "ky",
  });
  const before = await page();
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_library_rollback CHECK(false) NOT VALID`;
  try {
    await assert.rejects(writeCatalog(db, dir, fresh), { code: "P2010" });
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_library_rollback`;
  }
  assert.deepEqual(await page(), before);
  const [one, two] = await Promise.all([
    writeCatalog(db, dir, adopt),
    writeCatalog(db, dir, adopt),
  ]);
  assert.deepEqual(one, two);
  const created = (await page()).materials.find((r) => r.id === one.id);
  assert.equal(created?.name, "Перфоратор SDS-plus 800 Вт");
  assert.equal(created?.unitId, unit.id);
  // Stock exposes only whole pieces, while the underlying plan keeps its precision.
  assert.equal((await page()).units.find((u) => u.id === planUnit)?.scale, 0);
  const [workBasis] = await owner.$queryRaw<{ scale: number }[]>`
    SELECT scale FROM catalog_measurement_unit
    WHERE tenant_id=${tenantId}::uuid AND id=${planUnit}::uuid AND symbol='шт'`;
  assert.equal(workBasis?.scale, 2);
  assert.equal(created?.trackingMode, "INDIVIDUAL");
  assert.equal(created?.usageType, "RETURNABLE");
  await assert.rejects(writeCatalog(db, eng, adopt), { status: 403 });
  await assert.rejects(writeCatalog(db, dir, { ...adopt, language: "ky" }), {
    code: "KEY_CONFLICT",
  });
  const parallel = await Promise.allSettled([
    writeCatalog(db, dir, fresh),
    writeCatalog(db, dir, { ...fresh, commandKey: randomUUID() }),
  ]);
  assert.equal(parallel.filter((r) => r.status === "fulfilled").length, 1);
  const rejected = parallel.find((r) => r.status === "rejected");
  assert.ok(rejected && rejected.reason.code === "VERSION_CONFLICT");
  assert.equal(
    (await page()).materials.filter((r) => r.name === "М300 бетону").length,
    1,
  );
  const result = await readLibrary(db, dir, {
    tenantId,
    language: "ru",
    query: "бетон м300",
  });
  assert.equal(
    result.items.find((r) => r.code === "concrete.ready.300")?.present,
    true,
  );
  await write({
    ...edit,
    id: one.id,
    name: "Индивидуальное название",
    categoryId: cat.id,
  });
  await write({ ...archive, id: one.id });
  await assert.rejects(
    writeCatalog(db, dir, {
      ...adopt,
      language: "ky",
      commandKey: randomUUID(),
    }),
    { status: 409 },
  );
  assert.equal(
    (await page()).materials.find((r) => r.id === one.id)?.active,
    false,
  );
  const [events] = await owner.$queryRaw<
    { n: number }[]
  >`SELECT count(*)::int AS n FROM command_audit a JOIN command_outbox o ON a.id=o.event_id WHERE a.tenant_id=${tenantId}::uuid AND a.command_key=${adopt.commandKey}::uuid`;
  assert.equal(events?.n, 1);
  const [inventory] = await owner.$queryRaw<
    { facts: number; balances: number }[]
  >`
    SELECT (SELECT count(*)::int FROM inventory_fact f JOIN catalog_material m
      ON f.tenant_id=m.tenant_id AND f.material_id=m.id WHERE m.tenant_id=${tenantId}::uuid AND m.source_code IS NOT NULL) AS facts,
      (SELECT count(*)::int FROM inventory_balance b JOIN catalog_material m
      ON b.tenant_id=m.tenant_id AND b.material_id=m.id WHERE m.tenant_id=${tenantId}::uuid AND m.source_code IS NOT NULL) AS balances`;
  assert.deepEqual(inventory, { facts: 0, balances: 0 });
  await write({ kind: "UNIT", symbol: "кг", scale: 1 });
  const custom = await write({
    ...input,
    commandKey: randomUUID(),
    name: "Перфоратор SDS-plus 780 Вт",
  });
  const unchanged = await page();
  for (const code of ["cement.pc.400", "drilling.rotary.780"]) {
    await assert.rejects(
      writeCatalog(db, dir, {
        ...adopt,
        code,
        language: "ky",
        commandKey: randomUUID(),
      }),
      { code: "VERSION_CONFLICT" },
    );
  }
  assert.ok(unchanged.materials.some((row) => row.id === custom.id));
  assert.deepEqual(await page(), unchanged);
  await write({ kind: "UNIT", symbol: "даана", scale: 0 });
  const ambiguous = await page();
  await assert.rejects(
    writeCatalog(db, dir, {
      ...adopt,
      code: "drilling.rotary.750",
      commandKey: randomUUID(),
    }),
    { code: "VERSION_CONFLICT" },
  );
  assert.deepEqual(await page(), ambiguous);
  console.log(
    "OPS-08 library: bilingual adoption, director scope, idempotent replay, archive, simultaneous copies, compatible and ambiguous unit aliases, name and precision conflicts, audit/outbox rollback, no stock PASS",
  );
  return item.id;
}
