import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import { writeNorms, readNorms } from "../src/modules/norms/service.js";
export async function exerciseNorms(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  eng: Identity,
  tenantId: string,
  foreign: string,
  projectId: string,
  lineId: string,
  materialId: string,
) {
  const query = { tenantId, materialId },
    read = () => readNorms(db, dir, query);
  const count = () =>
    db.$queryRaw`SELECT count(*) FROM inventory_fact WHERE tenant_id=${tenantId}::uuid`;
  const before = await count();
  const command = (values: object) => ({
    ...query,
    projectId,
    lineId,
    planRevision: 1,
    commandKey: randomUUID(),
    ...values,
  });
  const send = (values: object) => writeNorms(db, dir, command(values));
  const manual = { kind: "MANUAL", quantity: "4", reason: "QA" };
  await assert.rejects(writeNorms(db, eng, command(manual)), { status: 403 });
  await assert.rejects(readNorms(db, dir, { ...query, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(send({ ...manual, reason: " " }), { status: 422 });
  await assert.rejects(send({ ...manual, quantity: "1.1" }), { status: 422 });
  await send(manual);
  const initial = await read();
  const base = {
    verified: true,
    basis: "QA",
    materialVersion: initial.materialVersion,
    workVersion: initial.lines.find((row) => row.lineId === lineId)
      ?.workVersion,
    kind: "APPROVE",
    level: "BASE",
    expectedVersion: 0,
    rate: "0.125",
    reserve: "10",
    includesLoss: false,
  };
  await assert.rejects(send({ ...base, includesLoss: true }), { status: 422 });
  await assert.rejects(send({ ...base, verified: false }), { status: 422 });
  await assert.rejects(send({ ...base, basis: " " }), { status: 422 });
  await assert.rejects(send({ ...base, workVersion: 999 }), { status: 409 });
  await assert.rejects(send({ ...base, materialVersion: 999 }), {
    status: 409,
  });
  const first = command(base);
  const a = await writeNorms(db, dir, first);
  assert.deepEqual(await writeNorms(db, dir, first), a);
  await assert.rejects(send(manual), { status: 409 });
  const calc = (normId: string) => send({ kind: "CALCULATE", normId });
  await assert.rejects(writeNorms(db, dir, { ...first, rate: "5" }), {
    status: 409,
  });
  assert.equal(
    (await read()).lines.find((x) => x.lineId === lineId)?.estimate,
    "13.75",
  );
  await calc(a.id);
  assert.equal((await read()).history[0]?.quantity, "13.75");
  const b = await send({ ...base, level: "PROJECT", rate: "2" });
  await assert.rejects(calc(a.id), { status: 409 });
  await calc(b.id);
  const c = await send({ ...base, level: "LINE", rate: "3" });
  await send({ ...base, expectedVersion: 1, rate: "99" });
  await calc(c.id);
  await assert.rejects(send({ ...manual, planRevision: 2 }), { status: 409 });
  const history = (await read()).history;
  assert.deepEqual(
    history.map((r) => r.quantity),
    ["330", "220", "13.75", "4"],
  );
  assert.equal(history[3]?.reason, "QA");
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_norm_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(calc(c.id));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_norm_fail`;
  }
  assert.deepEqual((await read()).history, history);
  await assert.rejects(db.$executeRaw`DELETE FROM material_need`, /42501/);
  await assert.rejects(
    db.$executeRaw`UPDATE material_norm SET rate=1`,
    /42501/,
  );
  assert.deepEqual(await count(), before);
  return async (assignment: string) => {
    const next = { ...base, level: "LINE", expectedVersion: 1, rate: "4" };
    const race = await Promise.allSettled([send(next), send(next)]);
    assert.equal(race.filter((v) => v.status === "fulfilled").length, 1);
    assert.deepEqual(
      await db.$queryRaw`SELECT norm_id AS id FROM assignment_material_norm WHERE tenant_id=${tenantId}::uuid AND project_id=${projectId}::uuid AND assignment_id=${assignment}::uuid`,
      [{ id: c.id }],
    );
    assert.deepEqual((await read()).history, history);
    console.log(
      "OPS-09 AT-07/08: precedence, manual, immutable assignment, race, rollback, no movement PASS",
    );
  };
}
