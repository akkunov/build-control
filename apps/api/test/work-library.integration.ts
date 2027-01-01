import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import { readWorkLibrary } from "../src/modules/projects/work-library-service.js";
import { readPlan, writePlan } from "../src/modules/projects/plans.js";

export async function exerciseWorkLibrary(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  eng: Identity,
  tenantId: string,
  foreign: string,
  projectId: string,
) {
  const scope = { tenantId, projectId };
  const query = { ...scope, language: "ky" };
  const lookup = (search: string) =>
    readWorkLibrary(db, dir, { ...query, search }).then((p) => p.items[0]);
  const page = await readWorkLibrary(db, dir, query);
  assert.equal(page.size, 945);
  assert.equal(page.items.length, 20);
  assert.ok(page.next);
  const next = await readWorkLibrary(db, dir, { ...query, after: page.next });
  assert.equal(next.items[0]?.code, "BC-W01-021");
  await assert.rejects(
    readWorkLibrary(db, dir, { ...query, category: "W02", after: page.next }),
    { status: 422 },
  );
  await assert.rejects(
    readWorkLibrary(db, dir, { ...query, category: "W99" }),
    { status: 422 },
  );
  await assert.rejects(readWorkLibrary(db, eng, query), { status: 403 });
  await assert.rejects(
    readWorkLibrary(db, dir, { ...query, tenantId: foreign }),
    { status: 403 },
  );
  await assert.rejects(
    readWorkLibrary(db, dir, { ...query, projectId: randomUUID() }),
    { status: 404 },
  );
  const command = (code: string, expectedUnitId: string | null = null) => ({
    ...query,
    kind: "ADOPT_WORK",
    commandKey: randomUUID(),
    code,
    edition: page.edition,
    expectedUnitId,
  });
  const apply = (data: object) => writePlan(db, dir, data);
  const plan = () => readPlan(db, dir, scope);
  const choose = command("BC-W02-001");
  await assert.rejects(writePlan(db, eng, choose), { status: 403 });
  await assert.rejects(apply({ ...choose, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(apply({ ...choose, projectId: randomUUID() }), {
    status: 404,
  });
  await assert.rejects(apply({ ...choose, edition: "2026.12" }), {
    status: 409,
  });
  await assert.rejects(apply({ ...choose, code: "BC-W99-999" }), {
    status: 422,
  });
  await assert.rejects(apply({ ...choose, label: "changed" }), { status: 422 });
  await assert.rejects(apply({ ...choose, expectedUnitId: randomUUID() }), {
    status: 409,
  });

  const inventory =
    () => owner.$queryRaw`SELECT (SELECT count(*) FROM inventory_fact WHERE tenant_id=${tenantId}::uuid) AS facts,
 (SELECT count(*) FROM inventory_balance WHERE tenant_id=${tenantId}::uuid) AS balances`;
  const counts = () => owner.$queryRaw`SELECT
 (SELECT count(*) FROM catalog_event WHERE tenant_id=${tenantId}::uuid) AS units,
 (SELECT count(*) FROM project_work_event WHERE tenant_id=${tenantId}::uuid) AS works,
 (SELECT count(*) FROM command_audit WHERE tenant_id=${tenantId}::uuid) AS audits`;
  const before = await plan(),
    stock = await inventory(),
    events = await counts();
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_work_library_rollback CHECK(false) NOT VALID`;
  try {
    await assert.rejects(apply(choose), { code: "P2010" });
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_work_library_rollback`;
  }
  assert.deepEqual(await plan(), before);
  assert.deepEqual(await counts(), events);

  const [one, replay] = await Promise.all([apply(choose), apply(choose)]);
  assert.deepEqual(one, replay);
  await assert.rejects(writePlan(db, eng, choose), { status: 403 });
  await assert.rejects(apply({ ...choose, language: "ru" }), {
    code: "KEY_CONFLICT",
  });
  const recorded = await plan();
  const orgWork = recorded.works.find((w) => w.id === one.id);
  assert.ok(orgWork);
  const template = await lookup(choose.code);
  assert.equal(template?.state, "EXISTS");
  assert.equal(orgWork.label, template?.label);
  assert.equal(orgWork.labelKy, template?.labelKy);
  assert.equal(orgWork.category, template?.category);
  assert.equal(orgWork.unitId, template?.unitId);
  assert.equal(template?.scale, 4);
  assert.equal(template.symbol, "га");
  const [linked] = await owner.$queryRaw<
    { n: number }[]
  >`SELECT count(*)::int AS n FROM command_audit a JOIN command_outbox o ON a.id=o.event_id
 WHERE a.tenant_id=${tenantId}::uuid AND a.command_key=${choose.commandKey}::uuid`;
  assert.equal(linked?.n, 1);
  assert.equal(
    (await readPlan(db, dir, { ...scope, workHistory: one.id })).events?.length,
    1,
  );

  const stale = command("BC-W02-002");
  await assert.rejects(apply(stale), { status: 409 });
  const fresh = { ...stale, expectedUnitId: orgWork.unitId };
  const race = await Promise.allSettled([
    apply(fresh),
    apply({ ...fresh, commandKey: randomUUID() }),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    race.find((r) => r.status === "rejected")?.reason.code,
    "VERSION_CONFLICT",
  );

  const edit = {
    ...scope,
    workTypeId: one.id,
    expectedVersion: 1,
    reason: "QA",
    commandKey: randomUUID(),
  };
  await apply({
    ...edit,
    kind: "EDIT_WORK",
    code: choose.code,
    label: "QA survey",
    labelKy: "QA сүрөт",
    category: "QA",
  });
  await apply({
    ...edit,
    kind: "SET_ACTIVE",
    active: false,
    expectedVersion: 2,
    commandKey: randomUUID(),
  });
  assert.equal((await lookup(choose.code))?.state, "INACTIVE");
  await assert.rejects(
    apply({
      ...choose,
      commandKey: randomUUID(),
      expectedUnitId: orgWork.unitId,
    }),
    { status: 409 },
  );
  assert.deepEqual(await apply(choose), one);
  assert.equal(
    (await plan()).works.find((w) => w.id === one.id)?.label,
    "QA survey",
  );
  assert.equal(
    (await readPlan(db, dir, { ...scope, workHistory: one.id })).events?.length,
    3,
  );

  const custom = await lookup("BC-W01-001");
  assert.ok(custom);
  await apply({
    ...scope,
    kind: "WORK",
    code: "QA-ALT",
    label: "QA custom work",
    labelKy: custom.labelKy.toUpperCase(),
    category: "QA",
    unitId: orgWork.unitId,
    commandKey: randomUUID(),
  });
  assert.equal((await lookup(custom.code))?.state, "CONFLICT");
  await assert.rejects(apply(command(custom.code, custom.unitId)), {
    status: 409,
  });
  // The catalog test installed two integral aliases and a fractional legacy unit.
  const piece = await lookup("BC-W01-006");
  assert.equal(piece?.state, "UNIT_CONFLICT");
  await assert.rejects(apply(command("BC-W01-006")), { status: 409 });
  const metric = await apply({
    ...scope,
    kind: "UNIT",
    symbol: "м2",
    scale: 2,
    commandKey: randomUUID(),
  });
  const area = await lookup("BC-W01-002");
  assert.equal(area?.unitId, metric.id);
  assert.equal(area?.scale, 2);
  const adopted = await apply(command("BC-W01-002", metric.id));
  const after = await plan();
  assert.equal(after.works.find((w) => w.id === adopted.id)?.unitId, metric.id);
  assert.deepEqual(after.lines, before.lines);
  assert.deepEqual(await inventory(), stock);
  console.log(
    "OPS-02 work library: RU/KY, scope, collision, units, replay, race, archive, history, rollback, audit/outbox and unchanged plans and inventory PASS",
  );
}
