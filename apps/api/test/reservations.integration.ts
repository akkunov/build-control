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
