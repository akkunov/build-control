import { readReports } from "../src/modules/reports/service.js";
import { delivery } from "../src/modules/delivery/service.js";
import { projectSheet } from "../src/modules/delivery/render.js";
import { dispatch } from "../src/modules/delivery/worker.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import {
  changeAssignment,
  type Identity,
} from "../src/modules/access/service.js";
import { writeStorage, readStorage } from "../src/modules/storage/service.js";
import { writeCatalog } from "../src/modules/catalog/service.js";
import { postInventory } from "../src/modules/inventory/ledger.js";

export async function exerciseInventory(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  wh: Identity & { membershipId: string },
  eng: Identity,
  tenantId: string,
  foreign: string,
  browserFixture = false,
  worker?: PrismaClient,
) {
  const key = () => ({ tenantId, commandKey: randomUUID() });
  const storage = (data: object) =>
    writeStorage(db, dir, { ...key(), ...data });
  const catalog = (data: object) =>
    writeCatalog(db, dir, { ...key(), ...data });
  const holderId = wh.membershipId;
  const warehouse = await storage({
    kind: "WAREHOUSE",
    name: "Я · Тестовый склад",
    projectId: null,
    holderId,
  });
  async function location(type: string) {
    return (
      await storage({
        kind: "LOCATION",
        name: type === "ZONE" ? "Основная зона" : type,
        type,
        warehouseId: warehouse.id,
        holderId,
        brigadeId: null,
      })
    ).id;
  }
  const a = await location("ZONE"),
    b = await location("TEMP"),
    transit = await location("TRANSIT");
  const unitId = (await catalog({ kind: "UNIT", symbol: "г", scale: 6 })).id;
  const categoryId = (await catalog({ kind: "CATEGORY", name: "Сухие смеси" }))
    .id;
  const create = {
    kind: "CREATE",
    categoryId,
    unitId,
    name: "Цемент М400",
    usageType: "CONSUMABLE",
    trackingMode: "QUANTITY",
  };
  const materialId = (await catalog(create)).id;
  const base = {
    materialId,
    unitId,
    assetId: null,
    from: null,
    to: a,
    fromVersion: 0,
    toVersion: 0,
  };
  const line = (values: object) => ({
    ...base,
    lineId: randomUUID(),
    ...values,
  });
  const doc = (...lines: object[]) => ({
    ...key(),
    sourceId: randomUUID(),
    reference: "QA-483",
    effectiveAt: "2026-12-23T04:00:00Z",
    lines,
  });
  const opening = doc(line({ kind: "OPENING", quantity: "1000" }));
  // Fixture replaces only the source module, not the ledger, scope or transaction.
  const post = (d: ReturnType<typeof doc>, actor: Identity = wh) =>
    postInventory(db, actor, d, async () => d);
  const send = (values: object) => post(doc(line(values)));
  await assert.rejects(post(opening), { status: 403 });
  const grant = {
    ...key(),
    membershipId: holderId,
    kind: "warehouse" as const,
    role: "WH" as const,
    resourceId: warehouse.id,
    expectedVersion: 0,
    generation: null,
    active: true,
    reason: "QA",
    policies: [],
  };
  const access = await changeAssignment(db, dir, grant);
  await assert.rejects(post(opening, eng), { status: 403 });
  await assert.rejects(post({ ...opening, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(
    postInventory(db, wh, opening, async () => null),
    { status: 403 },
  );
  const first = await post(opening);
  assert.deepEqual(await post(opening), first);
  await assert.rejects(post({ ...opening, reference: "other" }), {
    code: "KEY_CONFLICT",
  });
  await assert.rejects(post({ ...opening, commandKey: randomUUID() }), {
    status: 409,
  });
  await assert.rejects(send({ kind: "OPENING", quantity: "1000" }), {
    status: 409,
  });
  const snapshot = () => readStorage(db, dir, { tenantId });
  async function check(
    place: string,
    physical: string,
    held: string,
    available: string,
  ) {
    const row = (await snapshot()).balances.find(
      (x) => x.locationId === place && x.materialId === materialId,
    );
    assert.deepEqual(
      [row?.physical, row?.held, row?.available],
      [physical, held, available],
    );
  }
  await check(a, "1000", "0", "1000");
  const debit = (kind: string, quantity: string, fromVersion: number) => ({
    kind,
    quantity,
    from: a,
    to: null,
    fromVersion,
  });
  const hold = await send(debit("HOLD", "300", 1));
  await check(a, "1000", "300", "700");
  if (browserFixture) return;
  assert.equal((await snapshot()).movements.length, 1);
  await assert.rejects(send(debit("HOLD", "701", 2)), {
    code: "INVALID_QUANTITY",
  });
  await assert.rejects(storage({ kind: "CLOSE", id: a, expectedVersion: 1 }), {
    code: "NODE_IN_USE",
  });
  await assert.rejects(
    catalog({
      kind: "SET_ACTIVE",
      id: materialId,
      active: false,
      expectedVersion: 1,
    }),
    { code: "NODE_IN_USE" },
  );
  const race = await Promise.allSettled([
    send(debit("CONSUMPTION", "600", 2)),
    send(debit("CONSUMPTION", "600", 2)),
  ]);
  assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
  assert.ok(
    race.some(
      (x) => x.status === "rejected" && x.reason.code === "VERSION_CONFLICT",
    ),
  );
  await check(a, "400", "300", "100");
  const [held] = hold.lines;
  assert.ok(held);
  await assert.rejects(
    send({ ...debit("RELEASE", "301", 3), holdId: held.factId }),
    { status: 409 },
  );
  await post(
    doc(
      line({ ...debit("RELEASE", "300", 3), holdId: held.factId }),
      line({ ...debit("MOVE", "300", 4), to: transit }),
    ),
  );
  await check(a, "100", "0", "100");
  await check(transit, "300", "0", "0");
  await assert.rejects(send({ ...debit("HOLD", "1", 1), from: transit }), {
    code: "INVALID_REQUEST",
  });
  await send({
    kind: "MOVE",
    quantity: "300",
    from: transit,
    to: b,
    fromVersion: 1,
  });
  await check(b, "300", "0", "300");
  await assert.rejects(
    send({ kind: "RECEIPT", quantity: "0.0000001", toVersion: 5 }),
    { code: "INVALID_QUANTITY" },
  );
  await send({ kind: "RECEIPT", quantity: "0.000001", toVersion: 5 });
  await check(a, "100.000001", "0", "100.000001");
  const received = (await snapshot()).movements.find(
    (x) => x.kind === "RECEIPT",
  );
  assert.ok(received);
  await send({
    ...debit("CORRECTION", "0.000001", 6),
    correctionOf: received.id,
    reason: "QA",
  });
  await assert.rejects(
    send({
      ...debit("CORRECTION", "0.000001", 7),
      correctionOf: received.id,
      reason: "QA",
    }),
    { status: 409 },
  );
  const tool = (
    await catalog({
      ...create,
      name: "QA Drill",
      usageType: "RETURNABLE",
      trackingMode: "INDIVIDUAL",
    })
  ).id;
  const assetId = randomUUID(),
    asset = { materialId: tool, assetId, kind: "OPENING", quantity: "1" };
  await send(asset);
  await assert.rejects(send({ ...asset, to: b }), { status: 409 });
  await assert.rejects(send({ ...asset, ...debit("CONSUMPTION", "1", 1) }), {
    status: 422,
  });
  await send({ ...asset, from: a, to: b, kind: "MOVE", fromVersion: 1 });
  await assert.rejects(
    send({ ...asset, assetId: randomUUID(), quantity: "1.1" }),
    { code: "INVALID_QUANTITY" },
  );
  const otherUnit = (
    await catalog({ kind: "UNIT", symbol: "QA-RPT", scale: 2 })
  ).id;
  const otherMaterial = (
    await catalog({ ...create, unitId: otherUnit, name: "QA report unit" })
  ).id;
  await send({
    materialId: otherMaterial,
    unitId: otherUnit,
    kind: "RECEIPT",
    quantity: "3.75",
  });
  const before = await snapshot();
  await assert.rejects(
    post(
      doc(
        line({ kind: "RECEIPT", toVersion: 7, quantity: "100" }),
        line(debit("CONSUMPTION", "201", 8)),
      ),
    ),
    { code: "INVALID_QUANTITY" },
  );
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_inventory_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(
      send({ kind: "RECEIPT", quantity: "1", toVersion: 7 }),
    );
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_inventory_fail`;
  }
  assert.deepEqual(await snapshot(), before);
  await assert.rejects(
    db.$executeRaw`DELETE FROM inventory_fact WHERE tenant_id=${tenantId}::uuid`,
    /42501/,
  );
  await assert.rejects(
    db.$executeRaw`UPDATE inventory_document SET reference='edited'`,
    /42501/,
  );
  await assert.rejects(
    db.$executeRaw`UPDATE inventory_balance SET physical=0`,
    /42501/,
  );
  await assert.rejects(
    db.$executeRaw`SELECT inventory_rebuild(${tenantId}::uuid)`,
    /42501/,
  );
  const report = await readReports(db, dir, { tenantId, report: "R01" });
  const byUnit = report.rows.filter(
    (row) =>
      row.locationId === a &&
      [materialId, otherMaterial].includes(row.materialId),
  );
  assert.equal(byUnit.length, 2);
  assert.equal(
    byUnit.find((row) => row.unit === "QA-RPT")?.measures[0]?.value,
    "3.75",
  );
  assert.equal(byUnit.find((row) => row.unit === "г")?.materialId, materialId);
  console.log("OPS-20 AT-41 totals separated by material and unit PASS");
  const frozen = { tenantId, report: "R01", asOf: report.asOf };
  const scoped = await readReports(db, wh, frozen);
  assert.ok(scoped.rows.length > 0);
  assert.deepEqual(
    await readReports(db, wh, { ...frozen, viewRole: "WH" }),
    scoped,
  );
  await assert.rejects(readReports(db, wh, { ...frozen, viewRole: "DIR" }), {
    status: 403,
  });
  const selection = {
    ...frozen,
    viewRole: "WH" as const,
    report: "R01" as const,
    snapshot: scoped.snapshot,
    selection: [0],
  };
  const single = await readReports(db, wh, selection);
  assert.deepEqual(single.rows, [scoped.rows[0]]);
  for (const indexes of [[], [0, 0], [1, 0], [-1], [scoped.rows.length]]) {
    await assert.rejects(
      readReports(db, wh, { ...selection, selection: indexes }),
      { status: 422 },
    );
  }
  const old = { ...selection, snapshot: "0".repeat(64) };
  await assert.rejects(readReports(db, wh, old), { status: 409 });
  await assert.rejects(
    readReports(db, wh, { ...selection, snapshot: undefined }),
    { status: 422 },
  );
  const point = {
    tenantId,
    report: "R03",
    through: "2020-02-29",
    throughTime: "15:41:20",
  };
  const exact = await readReports(db, wh, point);
  assert.equal(exact.asOf, "2020-02-29T09:41:20.999999Z");
  assert.equal(exact.localTime, "29.02.2020 15:41:20");
  assert.equal(exact.rows.length, 0);
  await assert.rejects(readReports(db, wh, { ...point, through: undefined }), {
    status: 422,
  });
  await assert.rejects(
    readReports(db, wh, { ...point, throughTime: "24:00:00" }),
    { status: 422 },
  );
  console.log(
    "ROLE-REPORTS-16 scoped row selection, changed snapshot and Bishkek second boundary PASS",
  );
  let download: object | undefined;
  if (worker) {
    const cmd = {
      tenantId,
      action: "EXPORT",
      query: { ...frozen, viewRole: "WH" },
      commandKey: randomUUID(),
      format: "XLSX",
      language: "ru",
    };
    await assert.rejects(delivery(db, wh, { ...cmd, query: old }), {
      status: 409,
    });
    const queued = await delivery(db, wh, { ...cmd, query: selection });
    assert.equal(queued.action, "EXPORT");
    assert.deepEqual(
      await delivery(db, wh, { ...cmd, query: selection }),
      queued,
    );
    const [stored] = await owner.$queryRaw<
      { snapshot: unknown }[]
    >`SELECT snapshot FROM report_job WHERE id=${queued.id}::uuid`;
    const sheet = projectSheet(single, selection, "ru");
    assert.equal(sheet.rows.length, 1);
    assert.deepEqual(stored?.snapshot, sheet);
    assert.doesNotMatch(
      JSON.stringify(sheet),
      /[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i,
    );
    download = { tenantId, action: "DOWNLOAD", jobId: queued.id };
    await assert.rejects(delivery(db, dir, download), { status: 403 });
    await assert.rejects(delivery(db, wh, { ...download, tenantId: foreign }), {
      status: 403,
    });
    await assert.rejects(
      dispatch(worker, db, "delivery.EXPORT", async () => {
        throw Error("QA");
      }),
    );
    const retry = await delivery(db, wh, download);
    assert.equal(retry.action, "DOWNLOAD");
    assert.equal(retry.state, "RETRY");
    await owner.$executeRaw`UPDATE command_outbox o SET available_at=clock_timestamp() FROM command_audit a WHERE a.id=o.event_id AND a.fact_id=${queued.id}::uuid`;
    assert.deepEqual(
      (
        await Promise.all([
          dispatch(worker, db, "delivery.EXPORT"),
          dispatch(worker, db, "delivery.EXPORT"),
        ])
      ).sort(),
      ["delivered", "empty"],
    );
    const ready = await delivery(db, wh, download);
    assert.equal(ready.action, "DOWNLOAD");
    assert.equal(ready.state, "READY");
    assert.ok(ready.content?.startsWith("UEs"));
    assert.deepEqual(await delivery(db, wh, download), ready);
    const large = await delivery(db, wh, { ...cmd, commandKey: randomUUID() });
    assert.equal(large.action, "EXPORT");
    assert.equal(
      await dispatch(worker, db, "delivery.EXPORT", async () =>
        Buffer.alloc(16 * 1024 * 1024 + 1),
      ),
      "delivered",
    );
    const refused = await delivery(db, wh, {
      tenantId,
      action: "DOWNLOAD",
      jobId: large.id,
    });
    assert.ok(
      refused.action === "DOWNLOAD" &&
        refused.state === "TOO_LARGE" &&
        refused.content === null,
    );
    assert.equal(await dispatch(worker, db, "delivery.EXPORT"), "empty");
    console.log(
      "ROLE-REPORTS-16 selected file projection, rejected stale export and 16 MiB limit PASS",
    );
    const other = await delivery(db, wh, {
      ...cmd,
      commandKey: randomUUID(),
      format: "PDF",
    });
    assert.equal(other.action, "EXPORT");
    for (let attempt = 1; attempt <= 3; attempt++) {
      const fail = dispatch(worker, db, "delivery.EXPORT", async () => {
        throw Error("QA");
      });
      if (attempt < 3) await assert.rejects(fail);
      else assert.equal(await fail, "delivered");
      await owner.$executeRaw`UPDATE command_outbox o SET available_at=clock_timestamp() FROM command_audit a WHERE a.id=o.event_id AND a.fact_id=${other.id}::uuid`;
    }
    const poll = () =>
      delivery(db, wh, { tenantId, action: "DOWNLOAD", jobId: other.id });
    const failed = await poll();
    assert.ok(
      failed.action === "DOWNLOAD" &&
        failed.state === "FAILED" &&
        !failed.content,
    );
    await owner.$executeRaw`UPDATE report_job SET expires_at=clock_timestamp() WHERE id=${other.id}::uuid`;
    const expired = await poll();
    assert.ok(
      expired.action === "DOWNLOAD" &&
        expired.state === "EXPIRED" &&
        !expired.content,
    );
    console.log("OPS-20 three failures and expiry PASS");
  }
  await owner.$executeRaw`DELETE FROM inventory_balance WHERE tenant_id=${tenantId}::uuid`;
  assert.deepEqual(await readReports(db, dir, frozen), report);
  await owner.$executeRaw`SELECT inventory_rebuild(${tenantId}::uuid)`;
  assert.deepEqual(await snapshot(), before);
  await changeAssignment(db, dir, {
    ...grant,
    commandKey: randomUUID(),
    active: false,
    generation: access.generation,
    expectedVersion: access.version,
  });
  assert.deepEqual(
    await readReports(db, dir, { ...frozen, export: "EXCEL" }),
    report,
  );
  await assert.rejects(
    readReports(db, wh, {
      ...frozen,
      locationId: scoped.rows[0]?.locationId,
      export: "PDF",
    }),
    { status: 403 },
  );
  console.log(
    "OPS-20 AT-02/40 R01 stable before, during and after rebuild; revoked export denied PASS",
  );
  if (download) {
    await assert.rejects(delivery(db, wh, download), { status: 403 });
    console.log(
      "OPS-20 AT-02/47 export retry, owner isolation, concurrent workers and revoked download PASS",
    );
  }
  await assert.rejects(post(opening), { status: 403 });
  assert.deepEqual((await readStorage(db, wh, { tenantId })).balances, []);
  console.log(
    "Inventory AT-12/22/34/40/44: scope, holds, race, opening, transfer, corrections, asset, rollback and rebuild PASS",
  );
}
