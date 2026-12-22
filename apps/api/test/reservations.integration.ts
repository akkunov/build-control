import {
  readAllocations,
  writeAllocations,
  holdForExpense,
} from "../src/modules/allocations/service.js";
import {
  readTransfers,
  writeTransfers,
} from "../src/modules/transfers/service.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import {
  type Identity,
  changeAssignment,
} from "../src/modules/access/service.js";
import { writeCatalog } from "../src/modules/catalog/service.js";
import { readStorage, writeStorage } from "../src/modules/storage/service.js";
import { postInventory } from "../src/modules/inventory/ledger.js";
import { writeNorms } from "../src/modules/norms/service.js";
import {
  writeRequests,
  readRequests,
} from "../src/modules/requests/service.js";
import {
  readReservations,
  writeReservations,
  dispatchReserved,
} from "../src/modules/reservations/service.js";
type Member = Identity & { membershipId: string };
export async function exerciseReservations(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Member,
  eng: Member,
  wh: Member,
  brg: Member,
  tenantId: string,
  foreign: string,
  projectId: string,
  assignmentId: string,
  recipientId: string,
  work: string,
) {
  const key = () => ({ tenantId, commandKey: randomUUID() });
  const storage = (data: object) =>
    writeStorage(db, dir, { ...key(), holderId: wh.membershipId, ...data });
  const warehouseId = (
    await storage({ kind: "WAREHOUSE", name: "QA holds", projectId: null })
  ).id;
  const create = async (type: string) =>
    (
      await storage({
        kind: "LOCATION",
        type,
        name: type,
        warehouseId,
        brigadeId: null,
      })
    ).id;
  const locationId = await create("ZONE"),
    transitId = await create("TRANSIT"),
    bad = await create("QUARANTINE");
  const catalog = (data: object) =>
    writeCatalog(db, dir, { ...key(), ...data });
  const unitId = (await catalog({ kind: "UNIT", symbol: "QA-L", scale: 3 })).id;
  const categoryId = (await catalog({ kind: "CATEGORY", name: "QA holds" })).id;
  const materialId = (
    await catalog({
      kind: "CREATE",
      unitId,
      categoryId,
      name: "QA holds",
      usageType: "CONSUMABLE",
      trackingMode: "QUANTITY",
    })
  ).id;
  const needId = (
    await writeNorms(db, dir, {
      ...key(),
      projectId,
      lineId: work,
      planRevision: 1,
      materialId,
      kind: "MANUAL",
      quantity: "1500",
      reason: "QA",
    })
  ).id;
  const submit = async (quantity: string) => {
    const { id } = await writeRequests(db, eng, {
      ...key(),
      kind: "SUBMIT",
      projectId,
      assignmentId,
      recipientId,
      warehouseId,
      priority: "QA",
      due: "2027-05-01",
      reason: "QA",
      lines: [{ needId, unitId, quantity }],
    });
    await writeRequests(db, eng, {
      ...key(),
      kind: "CHECK",
      id,
      expectedVersion: 1,
      reason: "QA",
    });
    await writeRequests(db, dir, {
      ...key(),
      kind: "CONFIRM",
      id,
      expectedVersion: 2,
      reason: "QA",
    });
    const [row] = await db.$queryRaw<
      { id: string }[]
    >`SELECT id FROM supply_line WHERE tenant_id=${tenantId}::uuid AND request_id=${id}::uuid`;
    assert.ok(row);
    return row.id;
  };
  const lineId = await submit("1200"),
    other = await submit("300");
  const grant = {
    ...key(),
    membershipId: wh.membershipId,
    role: "WH" as const,
    resourceId: warehouseId,
    kind: "warehouse" as const,
    expectedVersion: 0,
    generation: null,
    active: true,
    reason: "QA",
    policies: [],
  };
  const reserve = (
    expectedVersion: number,
    quantity: string,
    ttl = 3600000,
  ) => ({
    ...key(),
    kind: "RESERVE",
    lineId,
    locationId,
    assetId: null,
    expectedVersion,
    quantity,
    expiresAt: new Date(Date.now() + ttl).toISOString(),
  });
  const post = (data: object) => writeReservations(db, wh, data);
  const initial = reserve(0, "300");
  await assert.rejects(post(initial), { status: 403 });
  const grantResult = await changeAssignment(db, dir, grant);
  await assert.rejects(post({ ...initial, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(writeReservations(db, dir, initial), { status: 403 });
  const opening = {
    ...key(),
    sourceId: randomUUID(),
    reference: "QA-R",
    effectiveAt: new Date().toISOString(),
    lines: [
      {
        lineId: randomUUID(),
        materialId,
        unitId,
        assetId: null,
        from: null,
        to: locationId,
        fromVersion: 0,
        toVersion: 0,
        kind: "OPENING",
        quantity: "1000",
      },
    ],
  };
  await postInventory(db, wh, opening, async () => opening);
  const stock = async () => {
    const snapshot = await readStorage(db, dir, { tenantId });
    const b = snapshot.balances.find(
      (x) => x.locationId === locationId && x.materialId === materialId,
    );
    return [
      b?.physical,
      b?.held,
      b?.available,
      snapshot.movements.filter((m) => m.locationId === locationId).length,
    ];
  };
  const board = async () =>
    (await readReservations(db, wh, { tenantId })).lines.find(
      (l) => l.id === lineId,
    );
  await assert.rejects(post({ ...initial, locationId: bad }), { status: 422 });
  await assert.rejects(post(reserve(0, "0.0001")), { status: 422 });
  await assert.rejects(post(reserve(0, "10", -1000)), { status: 409 });
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_reservation_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(post(initial));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_reservation_fail`;
  }
  assert.deepEqual(await stock(), ["1000", "0", "1000", 1]);
  const held = await post(initial);
  assert.deepEqual(await post(initial), held);
  await assert.rejects(post({ ...initial, quantity: "100" }), {
    code: "KEY_CONFLICT",
  });
  assert.deepEqual(await stock(), ["1000", "300", "700", 1]);
  const release = (
    holdId: string,
    expectedVersion: number,
    quantity: string,
  ) => ({
    ...key(),
    kind: "RELEASE",
    lineId,
    holdId,
    expectedVersion,
    quantity,
    reason: "QA",
  });
  await assert.rejects(
    post({ ...release(held.holdId, 0, "1"), lineId: other }),
    { status: 409 },
  );
  const partial = await post(reserve(1, "900"));
  assert.equal(partial.quantity, "700");
  assert.equal(partial.partial, true);
  assert.equal((await board())?.shortage, "200");
  assert.deepEqual(await stock(), ["1000", "1000", "0", 1]);
  await post(release(partial.holdId, 2, "700"));
  const send = (holdId: string, expectedVersion: number, quantity: string) => ({
    ...key(),
    kind: "DISPATCH",
    document: randomUUID(),
    carrier: null,
    confirmed: true,
    lineId,
    holdId,
    expectedVersion,
    quantity,
    transitId,
  });
  await assert.rejects(post(send(held.holdId, 3, "10")), { status: 422 });
  await dispatchReserved(db, wh, send(held.holdId, 3, "100"));
  assert.deepEqual(await stock(), ["900", "200", "700", 2]);
  await post(release(held.holdId, 4, "200"));
  const timeout = await post(reserve(5, "200", 1800));
  const early = await Promise.allSettled([
    dispatchReserved(db, wh, send(timeout.holdId, 6, "50")),
    post({
      ...key(),
      lineId,
      kind: "EXPIRE",
      holdId: timeout.holdId,
      expectedVersion: 6,
    }),
  ]);
  assert.equal(early[0].status, "fulfilled");
  assert.equal(early[1].status, "rejected");
  const expire = {
    ...key(),
    kind: "EXPIRE",
    lineId,
    holdId: timeout.holdId,
    expectedVersion: 7,
  };
  await assert.rejects(post(expire), { status: 409 });
  await delay(1900);
  const race = await Promise.allSettled([
    post(expire),
    dispatchReserved(db, wh, send(timeout.holdId, 7, "150")),
  ]);
  assert.equal(race[0].status, "fulfilled");
  assert.equal(race[1].status, "rejected");
  assert.deepEqual(await stock(), ["850", "0", "850", 3]);
  const late = await post(reserve(8, "50", 1100));
  await delay(1200);
  const view = await board();
  assert.equal(
    view?.holds.find((h) => h.holdId === late.holdId)?.state,
    "EXPIRED",
  );
  assert.equal(view?.shortage, "1050");
  const director = (await readRequests(db, dir, { tenantId })).requests.find(
    (r) => r.id === view?.requestId,
  );
  assert.equal(director?.lines[0]?.transit, "150");
  const concurrent = await Promise.allSettled(
    [1, 2].map(() => post({ ...reserve(0, "300"), lineId: other })),
  );
  assert.equal(concurrent.filter((r) => r.status === "fulfilled").length, 1);
  const full = (await readReservations(db, wh, { tenantId })).lines.find(
    (l) => l.id === other,
  );
  assert.equal(full?.shortage, "0");
  assert.equal(full?.reserved, "300");
  assert.deepEqual(await stock(), ["850", "300", "550", 3]);
  await assert.rejects(post({ ...reserve(1, "1"), lineId: other }), {
    status: 422,
  });
  await assert.rejects(
    db.$executeRaw`DELETE FROM supply_reservation_event`,
    /42501/,
  );
  const transfer = (data: object, actor: Member = brg) =>
    writeTransfers(db, actor, data);
  const hold = full?.holds[0];
  assert.ok(hold && full);
  const issue = { ...send(hold.holdId, full.version, "300"), lineId: other };
  await assert.rejects(transfer({ ...issue, confirmed: false }, wh), {
    status: 422,
  });
  const sent = await transfer(issue, wh);
  assert.deepEqual(await transfer(issue, wh), sent);
  const dispatchId = sent.id;
  const inspect = async () => {
    const row = (await readTransfers(db, brg, { tenantId })).transfers.find(
      (v) => v.id === dispatchId,
    );
    assert.ok(row);
    return row;
  };
  const destination = (await readStorage(db, brg, { tenantId })).locations.find(
    (l) => l.type === "BRIGADE",
  );
  assert.ok(destination);
  const event = (expectedVersion: number) => ({
    ...key(),
    dispatchId,
    expectedVersion,
    document: randomUUID(),
  });
  const good = (expectedVersion: number, quantity: string) => ({
    ...event(expectedVersion),
    kind: "GOOD",
    quantity,
    locationId: destination.id,
  });
  const receipt = good(0, "280");
  await assert.rejects(transfer(receipt, wh), { status: 403 });
  await assert.rejects(transfer({ ...receipt, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(transfer({ ...receipt, locationId: bad }), {
    status: 422,
  });
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_transfer_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(transfer(receipt));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_transfer_fail`;
  }
  assert.equal((await inspect()).remaining, "300");
  const results = await Promise.all([transfer(receipt), transfer(receipt)]);
  assert.deepEqual(results[0], results[1]);
  assert.equal((await inspect()).remaining, "20");
  await assert.rejects(
    transfer({
      ...receipt,
      commandKey: randomUUID(),
      expectedVersion: 1,
      quantity: "1",
    }),
    { status: 409 },
  );
  const excess = await transfer(good(1, "21"));
  assert.equal(excess.outcome, "EXCESS");
  assert.equal((await inspect()).remaining, "20");
  const cancellation = {
    ...key(),
    kind: "CANCEL",
    id: full.requestId,
    expectedVersion: 3,
    reason: "QA",
  };
  await assert.rejects(writeRequests(db, eng, cancellation), { status: 409 });
  assert.ok(view);
  await writeRequests(db, eng, {
    ...cancellation,
    ...key(),
    id: view.requestId,
  });
  assert.equal((await inspect()).remaining, "20");
  const canceled = (await readRequests(db, dir, { tenantId })).requests.find(
    (row) => row.id === view.requestId,
  );
  assert.equal(canceled?.lines[0]?.transit, "150");
  assert.equal((await inspect()).remaining, "20");
  const race2 = await Promise.allSettled([
    transfer(good(2, "5")),
    transfer(good(2, "5")),
  ]);
  assert.equal(race2.filter((r) => r.status === "fulfilled").length, 1);
  await transfer({
    ...event(3),
    kind: "DAMAGED",
    quantity: "5",
    locationId: bad,
    reason: "QA",
  });
  const refused = await transfer({
    ...event(4),
    kind: "REFUSE",
    quantity: "10",
    reason: "QA",
  });
  assert.equal((await inspect()).remaining, "10");
  const loss = {
    ...event(5),
    kind: "LOSS",
    quantity: "10",
    reason: "QA",
    refusalId: refused.id,
  };
  await assert.rejects(transfer(loss), { status: 403 });
  await transfer(loss, dir);
  const final = await inspect();
  assert.deepEqual(
    [
      final.shipped,
      final.received,
      final.damaged,
      final.remaining,
      final.lost,
      final.pending,
    ],
    ["300", "290", "5", "0", "10", "10"],
  );
  const close = { ...event(6), kind: "CLOSE", reason: "QA" };
  await transfer(close, eng);
  assert.equal((await inspect()).pending, "0");
  const snapshot = await readStorage(db, dir, { tenantId });
  const balance = (id: string) =>
    snapshot.balances.find(
      (x) => x.locationId === id && x.materialId === materialId,
    )?.physical;
  assert.deepEqual(
    [balance(destination.id), balance(bad), balance(transitId)],
    ["285", "5", "150"],
  );
  const position = {
    tenantId,
    projectId,
    locationId: destination.id,
    materialId,
    assetId: null,
  };
  const current = async () => {
    const pos = (await readAllocations(db, brg, { tenantId })).positions.find(
      (r) => r.locationId === destination.id && r.materialId === materialId,
    );
    assert.ok(pos);
    return pos;
  };
  const before = await current();
  const allocate = {
    ...position,
    ...key(),
    assignmentId,
    expectedVersion: before.version,
    quantity: "120",
    kind: "ALLOCATE",
  };
  const allocateAs = (data: object, actor: Member = brg) =>
    writeAllocations(db, actor, data);
  await assert.rejects(allocateAs(allocate, dir), { status: 403 });
  await assert.rejects(allocateAs({ ...allocate, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(allocateAs({ ...allocate, projectId: randomUUID() }), {
    status: 403,
  });
  await assert.rejects(
    allocateAs({ ...allocate, assignmentId: randomUUID() }),
    { status: 403 },
  );
  await assert.rejects(allocateAs({ ...allocate, quantity: "286" }), {
    status: 422,
  });
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_alloc_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(allocateAs(allocate));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_alloc_fail`;
  }
  assert.deepEqual(await current(), before);
  const result = await allocateAs(allocate);
  assert.equal(result.state, "ALLOCATED");
  assert.deepEqual(await allocateAs(allocate), result);
  const verify = async (
    available: string,
    held: string,
    allocated: string,
    expense: string,
  ) => {
    const page = await readStorage(db, dir, { tenantId });
    const item = page.balances.find(
      (x) => x.locationId === destination.id && x.materialId === materialId,
    );
    assert.deepEqual(
      [
        item?.physical,
        item?.held,
        item?.available,
        item?.allocation.allocated,
        item?.allocation.expense,
      ],
      ["285", held, available, allocated, expense],
    );
    assert.deepEqual(page.movements, snapshot.movements);
  };
  await verify("165", "120", "120", "0");
  const spend = {
    ...position,
    ...key(),
    sourceId: result.id,
    expectedVersion: result.version,
    kind: "EXPENSE",
    quantity: "50",
  };
  await assert.rejects(allocateAs(spend), { status: 422 });
  const pending = await holdForExpense(db, brg, spend);
  assert.deepEqual(await holdForExpense(db, brg, spend), pending);
  await verify("165", "120", "70", "50");
  const freeAllocation = {
    ...spend,
    ...key(),
    expectedVersion: pending.version,
    kind: "RELEASE",
    quantity: "20",
  };
  await assert.rejects(
    allocateAs({ ...freeAllocation, sourceId: pending.id }),
    { status: 409 },
  );
  const outcomes = await Promise.allSettled([
    allocateAs(freeAllocation),
    allocateAs({ ...freeAllocation, ...key() }),
  ]);
  assert.equal(outcomes.filter((x) => x.status === "fulfilled").length, 1);
  await verify("185", "100", "50", "50");
  await writeNorms(db, dir, {
    ...key(),
    projectId,
    lineId: work,
    planRevision: 1,
    materialId,
    kind: "MANUAL",
    quantity: "110",
    reason: "QA",
  });
  const proposal = await allocateAs({
    ...allocate,
    ...key(),
    expectedVersion: (await current()).version,
    quantity: "20",
  });
  assert.equal(proposal.state, "PENDING");
  await verify("185", "100", "50", "50");
  const decision = {
    ...position,
    ...key(),
    kind: "APPROVE",
    requestId: proposal.id,
    expectedVersion: proposal.version,
    reason: "QA",
  };
  await assert.rejects(allocateAs(decision), { status: 403 });
  assert.equal((await allocateAs(decision, eng)).state, "ALLOCATED");
  await verify("165", "120", "70", "50");
  const after = await current();
  await assert.rejects(
    allocateAs({
      ...allocate,
      ...key(),
      expectedVersion: after.version,
      quantity: "166",
    }),
    { status: 422 },
  );
  const secondRequest = await allocateAs({
    ...allocate,
    ...key(),
    expectedVersion: after.version,
    quantity: "15",
  });
  assert.equal(secondRequest.state, "PENDING");
  const reject = {
    ...decision,
    ...key(),
    expectedVersion: after.version,
    kind: "REJECT",
    requestId: secondRequest.id,
  };
  assert.equal((await allocateAs(reject, eng)).state, "REJECTED");
  assert.deepEqual(await current(), after);
  await assert.rejects(
    allocateAs({ ...reject, ...key(), kind: "APPROVE" }, eng),
    { status: 403 },
  );
  await assert.rejects(db.$executeRaw`DELETE FROM brigade_allocation`, /42501/);
  console.log(
    "OPS-13 AT-18/19 PASS custody 285, 70 allocated, 50 pending expense, 165 free; scope, rollback, excess and release race",
  );
  const extra = await create("TEMP");
  const incoming = {
    ...key(),
    kind: "EXTERNAL",
    materialId,
    unitId,
    assetId: null,
    locationId: extra,
    expectedVersion: 0,
    quantity: "15",
    confirmed: true,
    supplier: "QA",
    document: "EXT-1",
    reason: "QA",
  };
  await assert.rejects(transfer(incoming), { status: 403 });
  const ext = await transfer(incoming, wh);
  assert.deepEqual(await transfer(incoming, wh), ext);
  await assert.rejects(
    transfer(
      { ...incoming, ...key(), expectedVersion: 1, document: "ext-1" },
      wh,
    ),
    { status: 409 },
  );
  assert.equal(
    (await readStorage(db, dir, { tenantId })).balances.find(
      (b) => b.locationId === extra,
    )?.physical,
    "15",
  );
  await assert.rejects(db.$executeRaw`DELETE FROM supply_delivery`, /42501/);
  console.log(
    "OPS-12 AT-14/15/16/17 LC-F01 PASS: 300/280/20, 285+5+10, replay, race, excess, rollback",
  );
  await changeAssignment(db, dir, {
    ...grant,
    commandKey: randomUUID(),
    active: false,
    generation: grantResult.generation,
    expectedVersion: grantResult.version,
  });
  await assert.rejects(post(initial), { status: 403 });
  console.log(
    "OPS-11 AT-12/13/14: physical, partial, own holds, expiry/dispatch, rollback and revoked replay PASS",
  );
}
