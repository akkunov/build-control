import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import {
  readSuppliers,
  writeSupplier,
} from "../src/modules/transfers/suppliers.js";
import {
  readInvoices,
  receiveInvoice,
} from "../src/modules/transfers/invoices.js";

export async function exerciseSuppliers(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  wh: Identity,
  eng: Identity,
  tenantId: string,
  foreign: string,
  locationId: string,
  materialId: string,
  unitId: string,
  externalId: string,
) {
  const view = { tenantId, viewRole: "WH", search: "tEsT 32", page: 0 };
  const query = (overrides: object = {}) =>
    readSuppliers(db, wh, { ...view, ...overrides });
  const [card] = (await query()).cards;
  assert.ok(card);
  const partnerId = card.id;
  assert.deepEqual(
    [card.version, card.documents, card.compared, card.matched, card.open],
    [0, 2, 2, 1, 1],
  );
  const profile = {
    kind: "PARTNER",
    tenantId,
    commandKey: randomUUID(),
    partnerId,
    expectedVersion: 0,
    name: card.name,
    legalName: "Test Ltd",
    registration: "001030",
    address: "Бишкек",
    phone: "+996 000 000 000",
    contact: "QA",
    email: "test@example.invalid",
    materialIds: [materialId],
  };
  const save = (p: object) => writeSupplier(db, dir, p);
  await assert.rejects(readSuppliers(db, eng, view), { status: 403 });
  await assert.rejects(query({ tenantId: foreign }), { status: 403 });
  await assert.rejects(query({ viewRole: "DIR" }), { status: 403 });
  await assert.rejects(writeSupplier(db, wh, profile), { status: 403 });
  await assert.rejects(save({ ...profile, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(save({ ...profile, materialIds: [randomUUID()] }), {
    status: 422,
  });
  await assert.rejects(
    save({ ...profile, materialIds: [materialId, materialId] }),
    { status: 422 },
  );
  await assert.rejects(save({ ...profile, email: "QA" }), { status: 422 });
  await assert.rejects(
    save({ ...profile, partnerId: null, name: "  test 32 " }),
    { status: 409 },
  );
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_partner_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(save(profile));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_partner_fail`;
  }
  assert.equal((await query()).cards[0]?.version, 0);
  const receipt = await save(profile);
  assert.deepEqual(await save(profile), receipt);
  await assert.rejects(save({ ...profile, contact: "Changed" }), {
    status: 409,
  });
  await assert.rejects(save({ ...profile, commandKey: randomUUID() }), {
    status: 409,
  });
  const [current] = (await query({ materialIds: [materialId] })).cards;
  assert.equal(current?.registration, "001030");
  assert.equal(current?.materials[0]?.id, materialId);
  assert.deepEqual((await query({ materialIds: [randomUUID()] })).cards, []);
  const doc = {
    tenantId,
    locationId,
    commandKey: randomUUID(),
    partner: { id: partnerId, version: 1 },
    supplier: card.name,
    document: "QA33",
    confirmed: true,
    reason: "QA",
    lines: [
      { materialId, unitId, quantity: "1", declared: "1", expectedVersion: 3 },
    ],
  };
  await assert.rejects(
    receiveInvoice(db, wh, { ...doc, supplier: "Another" }),
    { status: 409 },
  );
  await assert.rejects(
    receiveInvoice(db, wh, { ...doc, partner: { id: partnerId, version: 0 } }),
    { status: 409 },
  );
  await receiveInvoice(db, wh, doc);
  await save({
    ...profile,
    expectedVersion: 1,
    commandKey: randomUUID(),
    registration: "001031",
    materialIds: [],
  });
  assert.equal((await query()).cards[0]?.registration, "001031");
  assert.deepEqual((await query({ materialIds: [materialId] })).cards, []);
  const originals = (
    await readInvoices(db, wh, {
      tenantId,
      viewRole: "WH",
      supplier: "",
      page: 0,
      partnerId,
    })
  ).invoices;
  assert.equal(
    originals.find((d) => d.document === "QA33")?.profile?.registration,
    "001030",
  );
  assert.equal(originals.find((d) => d.id === externalId)?.profile, null);
  console.log(
    "ROLE-SUPPLIERS-33 profile, tenant, role, revision, material links, frozen receipt, duplicate and rollback PASS",
  );
  const detail = async () =>
    (await query({ partnerId })).differences.find(
      (x) => x.externalId === externalId,
    );
  const initial = await detail();
  assert.equal(initial?.remaining, "1.75");
  assert.equal(initial?.candidates.length, 1);
  const candidate = initial?.candidates[0];
  assert.ok(candidate);
  assert.equal(candidate.document, "NEXT");
  assert.equal(candidate.amount, "1");
  const schedule = {
    kind: "PROMISE",
    commandKey: randomUUID(),
    tenantId,
    materialId,
    externalId,
    expectedVersion: 0,
    due: "2020-02-29",
  };
  const apply = (d: object) => writeSupplier(db, wh, d);
  await assert.rejects(save(schedule), { status: 403 });
  await assert.rejects(apply({ ...schedule, due: "2021-02-29" }), {
    status: 422,
  });
  await assert.rejects(apply({ ...schedule, externalId: randomUUID() }), {
    status: 403,
  });
  await apply(schedule);
  assert.equal((await query()).cards[0]?.overdue, 1);
  const revised = {
    ...schedule,
    commandKey: randomUUID(),
    expectedVersion: 1,
    due: "2099-01-01",
  };
  await apply(revised);
  assert.equal((await query()).cards[0]?.overdue, 0);
  const credit = {
    kind: "MAKEUP",
    commandKey: randomUUID(),
    tenantId,
    materialId,
    externalId,
    deliveryId: candidate.id,
    quantity: candidate.amount,
    expectedVersion: 2,
  };
  await assert.rejects(apply({ ...credit, quantity: "1.75" }), { status: 409 });
  await assert.rejects(apply({ ...credit, deliveryId: externalId }), {
    status: 409,
  });
  const untracked = originals.find((d) => d.document === "QA33");
  assert.ok(untracked);
  await assert.rejects(apply({ ...credit, deliveryId: untracked.id }), {
    status: 409,
  });
  const ledger = () =>
    owner.$queryRaw`SELECT id FROM inventory_fact WHERE tenant_id=${tenantId}::uuid ORDER BY id`;
  const before = await ledger();
  const commands = [credit, { ...credit, commandKey: randomUUID() }];
  const race = await Promise.allSettled(commands.map(apply));
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const winner = commands[race.findIndex((r) => r.status === "fulfilled")];
  assert.ok(winner);
  assert.equal((await apply(winner)).version, 3);
  await assert.rejects(
    apply({ ...credit, commandKey: randomUUID(), expectedVersion: 3 }),
    { status: 409 },
  );
  const partial = await detail();
  assert.equal(partial?.remaining, "0.75");
  assert.equal(partial?.credited, "1");
  assert.equal(partial?.events.length, 3);
  assert.deepEqual(partial?.candidates, []);
  assert.deepEqual(await ledger(), before);
  await assert.rejects(
    db.$executeRaw`DELETE FROM supply_followup WHERE false`,
    /42501/,
  );
  console.log(
    "ROLE-SUPPLIERS-33 overdue, rescheduling, wrong order denied, competing makeup, exact residual 0.75 and no ledger mutation PASS",
  );
  return async () => {
    await assert.rejects(apply(winner), { status: 403 });
    await assert.rejects(apply(schedule), { status: 403 });
    const visible = await query().catch((e: unknown) => {
      assert.ok(e instanceof Error && "status" in e && e.status === 403);
      return null;
    });
    assert.ok(
      !visible || visible.cards.every((x) => x.documents === 0 && x.open === 0),
    );
    console.log(
      "ROLE-SUPPLIERS-33 revoked warehouse hides performance and denies replay PASS",
    );
  };
}
