import { exerciseSuppliers } from "./suppliers.integration.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import {
  readInvoices,
  receiveInvoice,
} from "../src/modules/transfers/invoices.js";
import { readFulfillment } from "../src/modules/norms/fulfillment.js";
import { downloadAttachment } from "../src/modules/attachments/service.js";
import { resolveAttachmentParent } from "../src/modules/attachments/parent.js";

export async function exerciseInvoices(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  wh: Identity,
  eng: Identity,
  tenantId: string,
  foreign: string,
  warehouseId: string,
  locationId: string,
  materialId: string,
  unitId: string,
) {
  const [tool] = await owner.$queryRaw<
    { id: string; unit: string }[]
  >`SELECT id,unit_id AS unit FROM catalog_material WHERE tenant_id=${tenantId}::uuid AND active AND tracking_mode='INDIVIDUAL' AND usage_type='RETURNABLE' ORDER BY id LIMIT 1`;
  assert.ok(tool);
  // Installed tracked order in an isolated fixture. The browser creates one through the normal workflow.
  const revisionId = randomUUID();
  await owner.$executeRaw`INSERT INTO replenishment_revision(tenant_id,project_id,id,revision,source_hash,actor_id)
  VALUES(${tenantId}::uuid,NULL,${revisionId}::uuid,90001,repeat('1',64),${dir.actorId}::uuid)`;
  await owner.$executeRaw`INSERT INTO replenishment_item(tenant_id,revision_id,material_id,unit_id,quantity) VALUES
  (${tenantId}::uuid,${revisionId}::uuid,${materialId}::uuid,${unitId}::uuid,8.25),
  (${tenantId}::uuid,${revisionId}::uuid,${tool.id}::uuid,${tool.unit}::uuid,2)`;
  await owner.$executeRaw`INSERT INTO replenishment_tracking(tenant_id,revision_id,warehouse_id,actor_id) VALUES(${tenantId}::uuid,${revisionId}::uuid,${warehouseId}::uuid,${dir.actorId}::uuid)`;
  const bulk = {
    materialId,
    unitId,
    expectedVersion: 0,
    orderVersion: 0,
    declared: "9",
    quantity: "7.25",
    note: "Short delivery",
  };
  const equipment = {
    materialId: tool.id,
    unitId: tool.unit,
    expectedVersion: 0,
    orderVersion: 0,
    declared: "2",
    quantity: "2",
    assets: [
      { inventoryNumber: "QA-32-A", kit: "A" },
      { inventoryNumber: "QA-32-B", kit: "B" },
    ],
  };
  const receipt = {
    tenantId,
    locationId,
    revisionId,
    commandKey: randomUUID(),
    supplier: "Test 32",
    document: "QA-32",
    confirmed: true,
    reason: "QA",
    lines: [bulk, equipment],
  };
  const query = { tenantId, page: 0, supplier: "tEsT 32", viewRole: "WH" };
  const post = (data: object) => receiveInvoice(db, wh, data);
  const history = () => readInvoices(db, wh, query);
  const order = async () =>
    (
      await readFulfillment(db, dir, { tenantId, page: 0, filter: "ALL" })
    ).orders.find((r) => r.id === revisionId);
  const stock = () =>
    owner.$queryRaw<
      { id: string }[]
    >`SELECT id FROM inventory_fact WHERE tenant_id=${tenantId}::uuid AND to_id=${locationId}::uuid`;
  await assert.rejects(readInvoices(db, eng, query), { status: 403 });
  await assert.rejects(readInvoices(db, wh, { ...query, viewRole: "DIR" }), {
    status: 403,
  });
  await assert.rejects(
    readInvoices(db, dir, { ...query, tenantId: foreign, viewRole: "DIR" }),
    { status: 403 },
  );
  await assert.rejects(receiveInvoice(db, dir, receipt), { status: 403 });
  await assert.rejects(post({ ...receipt, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(post({ ...receipt, locationId: randomUUID() }), {
    status: 403,
  });
  for (const lines of [
    [bulk, bulk],
    [{ ...bulk, quantity: "8.251" }],
    [{ ...bulk, quantity: "8.5" }],
    [{ ...bulk, note: undefined }],
    [{ ...bulk, declared: "0", quantity: "0" }],
    [{ ...bulk, quantity: "0" }],
    [{ ...bulk, unitId: randomUUID() }],
    [bulk, { ...equipment, quantity: "1" }],
  ]) {
    await assert.rejects(post({ ...receipt, lines }), { status: 422 });
  }
  await assert.rejects(
    post({ ...receipt, lines: [bulk, { ...equipment, orderVersion: 1 }] }),
    { status: 409 },
  );
  await assert.rejects(
    post({
      ...receipt,
      lines: [
        bulk,
        { ...equipment, assets: [equipment.assets[0], equipment.assets[0]] },
      ],
    }),
    { status: 409 },
  );
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_invoice_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(post(receipt));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_invoice_fail`;
  }
  assert.deepEqual(await stock(), []);
  assert.deepEqual((await history()).invoices, []);
  assert.equal((await order())?.state, "OPEN");
  const race = [
    receipt,
    { ...receipt, commandKey: randomUUID(), document: "QA-32b" },
  ];
  const results = await Promise.allSettled(race.map(post));
  assert.equal(
    results.filter((r) => r.status === "fulfilled").length,
    1,
    JSON.stringify(results),
  );
  const winner = race[results.findIndex((r) => r.status === "fulfilled")];
  assert.ok(winner);
  const saved = await post(winner);
  assert.equal(saved.positions, 2);
  assert.deepEqual(await post(winner), saved);
  await assert.rejects(post({ ...winner, reason: "changed" }), { status: 409 });
  assert.equal((await stock()).length, 3);
  assert.equal((await order())?.state, "PARTIAL");
  const first = (await history()).invoices[0];
  assert.ok(first);
  assert.equal(first.id, saved.id);
  assert.equal(first.lines.length, 2);
  assert.equal(first.lines[0]?.declared, "9");
  assert.equal(first.lines[0]?.received, "7.25");
  assert.deepEqual(first.lines[1]?.numbers, ["QA-32-A", "QA-32-B"]);
  assert.equal(first.lines[1]?.received, "2");
  assert.equal(first.canAttach, true);
  const [event] = await owner.$queryRaw<
    { n: number }[]
  >`SELECT count(*)::int n FROM command_audit a JOIN command_outbox o ON o.event_id=a.id WHERE a.tenant_id=${tenantId}::uuid AND a.fact_id=${first.id}::uuid`;
  assert.equal(event?.n, 1);
  console.log(
    "ROLE-SUPPLIER-INVOICES-32 two materials, two numbered tools, linked receipt, concurrency, rollback, replay and one audit event PASS",
  );
  const follow = {
    ...receipt,
    commandKey: randomUUID(),
    document: "NEXT",
    lines: [
      {
        ...bulk,
        expectedVersion: 1,
        orderVersion: 1,
        declared: "1",
        quantity: "1",
        note: undefined,
      },
    ],
  };
  await assert.rejects(
    post({
      ...follow,
      document: winner.document.toLowerCase(),
      supplier: " test 32 ",
    }),
    { status: 409 },
  );
  await post(follow);
  assert.equal((await order())?.state, "CLOSED");
  assert.equal((await history()).invoices.length, 2);
  const otherId = randomUUID();
  await post({
    tenantId,
    locationId,
    commandKey: otherId,
    supplier: "QA zero",
    document: "QA zero",
    confirmed: true,
    reason: "partial",
    lines: [
      { materialId, unitId, quantity: "1", declared: "1", expectedVersion: 2 },
      {
        materialId: tool.id,
        unitId: tool.unit,
        quantity: "0",
        declared: "1",
        expectedVersion: 0,
        note: "Missing",
      },
    ],
  });
  const partial = (
    await readInvoices(db, wh, { ...query, supplier: "QA zero" })
  ).invoices[0];
  assert.equal(partial?.lines[1]?.received, "0");
  assert.equal(partial?.lines[1]?.note, "Missing");
  assert.equal((await stock()).length, 5);
  const old = (
    await readInvoices(db, wh, { ...query, supplier: "QA" })
  ).invoices.find((i) => i.document === "EXT-1");
  assert.equal(old?.lines[0]?.declared, null);
  assert.equal(old?.lines[0]?.corrected, "2");
  assert.equal(old?.lines[0]?.net, "13");
  console.log(
    "ROLE-SUPPLIER-INVOICES-32 zero delivery without ledger fact, legacy history and reversal PASS",
  );
  const clean = randomUUID(),
    blocked = randomUUID();
  for (const [file, verdict] of [
    [clean, "clean"],
    [blocked, "infected"],
  ] as const) {
    await owner.$executeRaw`INSERT INTO private_attachment(tenant_id,id,actor_id,parent_kind,parent_id,media_type,content,digest,scan_result)
    VALUES(${tenantId}::uuid,${file}::uuid,${wh.actorId}::uuid,'invoice',${first.id}::uuid,'image/png','proof'::bytea,sha256('proof'::bytea),${verdict})`;
  }
  const file = (id: Identity, key = clean, parent = first.id) =>
    downloadAttachment(
      db,
      resolveAttachmentParent,
      id,
      tenantId,
      { kind: "invoice", id: parent },
      key,
    );
  assert.equal((await file(wh)).media_type, "image/png");
  assert.equal((await file(dir)).media_type, "image/png");
  await assert.rejects(file(eng), { status: 404 });
  await assert.rejects(file({ ...dir, sessionId: randomUUID() }), {
    status: 404,
    code: "TARGET_UNAVAILABLE",
  });
  await assert.rejects(file(dir, blocked), { status: 404 });
  await assert.rejects(file(wh, clean, randomUUID()), { status: 404 });
  const director = (
    await readInvoices(db, dir, { ...query, viewRole: "DIR" })
  ).invoices.find((i) => i.id === first.id);
  assert.equal(director?.canAttach, false);
  assert.deepEqual(director?.attachments, [
    { id: clean, mediaType: "image/png" },
  ]);
  assert.deepEqual(
    (await readInvoices(db, dir, { ...query, viewRole: "DIR", supplier: "%" }))
      .invoices,
    [],
  );
  await assert.rejects(
    db.$executeRaw`DELETE FROM supply_receipt_line WHERE false`,
    /42501/,
  );
  const verifyPartner = await exerciseSuppliers(
    owner,
    db,
    dir,
    wh,
    eng,
    tenantId,
    foreign,
    locationId,
    materialId,
    unitId,
    first.id,
  );
  return async () => {
    await verifyPartner();
    await assert.rejects(post(winner), { status: 403 });
    assert.deepEqual((await history()).invoices, []);
    await assert.rejects(file(wh), { status: 404 });
    console.log(
      "ROLE-SUPPLIER-INVOICES-32 duplicate supplier number, completion, private file scope, quarantine and revoked replay PASS",
    );
  };
}
