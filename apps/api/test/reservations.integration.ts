import { exerciseInvoices } from "./invoices.integration.js";
import { directorJournal } from "../src/modules/audit/journal.js";
import { exerciseSupplier } from "./supplier.integration.js";
import { fulfillmentChecks } from "./fulfillment.integration.js";
import { readAudit } from "../src/modules/audit/service.js";
import { readPowers } from "../src/modules/access/powers.js";
import { downloadAttachment } from "../src/modules/attachments/service.js";
import { resolveAttachmentParent } from "../src/modules/attachments/parent.js";
import { readProjects, writeProject } from "../src/modules/projects/service.js";
import { delivery } from "../src/modules/delivery/service.js";
import {
  readAllocations,
  writeAllocations,
  holdForExpense,
} from "../src/modules/allocations/service.js";
import {
  readTransfers,
  writeTransfers,
} from "../src/modules/transfers/service.js";
import { readReports } from "../src/modules/reports/service.js";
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
import {
  recordInventory,
  inventoryDocument,
  postInventory,
} from "../src/modules/inventory/ledger.js";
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
import { writePlan } from "../src/modules/projects/plans.js";
import {
  readConsolidated,
  writeConsolidated,
} from "../src/modules/norms/consolidated.js";
import {
  readPlanNeeds,
  writePlanNeeds,
  writeReplenishment,
} from "../src/modules/norms/plan.js";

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
  otherLeader: Member,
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
  const submit = async (quantity: string, requestedNeed = needId) => {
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
      lines: [{ needId: requestedNeed, unitId, quantity }],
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
  const keeperInbox = async (warehouse = warehouseId) => {
    const response = await delivery(db, wh, {
      tenantId,
      action: "INBOX",
      viewAs: "WH",
    });
    assert.equal(response.action, "INBOX");
    assert.ok(response.asOf);
    return response.items.filter((n) => n.warehouseId === warehouse);
  };
  const keeperProfile = async (warehouse = warehouseId) => {
    const profile = await delivery(db, wh, {
      tenantId,
      action: "PROFILE",
      role: "WH",
    });
    assert.equal(profile.action, "PROFILE");
    assert.ok(profile.warehouseEvents);
    const grants = new Set(profile.home.resources.map((x) => x.id));
    assert.ok(
      profile.warehouseEvents.every(
        (e) =>
          e.kind === "CLOSURE" || (e.warehouseId && grants.has(e.warehouseId)),
      ),
    );
    assert.equal(
      profile.unread,
      profile.warehouseEvents.filter((e) => !e.read).length,
    );
    const events = profile.warehouseEvents.filter(
      (e) => e.warehouseId === warehouse,
    );
    assert.deepEqual(events, await keeperInbox(warehouse));
    return events;
  };
  assert.deepEqual(await keeperInbox(), []);
  assert.deepEqual(await keeperProfile(), []);
  await assert.rejects(post(initial), { status: 403 });
  const grantResult = await changeAssignment(db, dir, grant);
  await assert.rejects(post({ ...initial, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(writeReservations(db, dir, initial), { status: 403 });
  const count = (
    warehouseId: string,
    kind: string,
    expectedVersion: number,
    options: object = {},
  ) => ({
    ...key(),
    warehouseId,
    kind,
    expectedVersion,
    confirmed: true,
    document: randomUUID(),
    reason: "QA",
    ...options,
  });
  const countAs = (cmd: object, actor = wh) => writeStorage(db, actor, cmd);
  const session = async (id: string) => {
    const s = (await readStorage(db, dir, { tenantId })).counts.find(
      (x) => x.warehouseId === id,
    );
    assert.ok(s);
    return s;
  };
  const measured = (actual: string) => [{ materialId, assetId: null, actual }];
  {
    const w = (
      await storage({ kind: "WAREHOUSE", name: "Count QA", projectId: null })
    ).id;
    const makeZone = async (type: string) =>
      (
        await storage({
          kind: "LOCATION",
          warehouseId: w,
          name: type,
          type,
          brigadeId: null,
        })
      ).id;
    const a = await makeZone("ZONE"),
      b = await makeZone("QUARANTINE");
    const run = (kind: string, v: number, o: object = {}) =>
      count(w, kind, v, o);
    const lock = (v: number, locationId: string) =>
      run("LOCK_ZONE", v, { locationId });
    const submitCount = (
      v: number,
      locationId: string,
      lines: ReturnType<typeof measured>,
    ) => run("COUNT_ZONE", v, { locationId, lines });
    const start = run("START_COUNT", 1, { mode: "OPENING" });
    await assert.rejects(countAs(start), { status: 403 });
    await changeAssignment(db, dir, { ...grant, ...key(), resourceId: w });
    const plan = run("PLAN_COUNT", 0, {
      firstDue: "2026-12-01",
      intervalDays: 30,
    });
    await assert.rejects(countAs(plan), { status: 403 });
    await countAs(plan, dir);
    await countAs(start);
    await countAs(lock(2, a));
    await assert.rejects(countAs(submitCount(3, a, measured("1.0001"))), {
      status: 422,
    });
    await assert.rejects(
      countAs(submitCount(3, a, [...measured("1"), ...measured("2")])),
      { status: 409 },
    );
    await countAs(
      run("COUNT_ZONE", 3, {
        locationId: a,
        lines: [
          { materialId, assetId: null, actual: "8.5", findingNote: "Box A" },
        ],
      }),
    );
    await assert.rejects(countAs(run("CONFIRM_COUNT", 4), dir), {
      status: 409,
    });
    await countAs(lock(4, b));
    await countAs(submitCount(5, b, []));
    const approve = run("CONFIRM_COUNT", 6);
    await assert.rejects(countAs(approve), { status: 403 });
    await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_count_fail CHECK(false) NOT VALID`;
    try {
      await assert.rejects(countAs(approve, dir));
    } finally {
      await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_count_fail`;
    }
    assert.equal((await session(w)).version, 6);
    const opened = await countAs(approve, dir);
    assert.deepEqual(await countAs(approve, dir), opened);
    await assert.rejects(countAs(run("START_COUNT", 7, { mode: "OPENING" })), {
      status: 409,
    });
    await countAs(run("START_COUNT", 7, { mode: "PERIODIC" }));
    const race = await Promise.allSettled([
      countAs(lock(8, a)),
      countAs(lock(8, b)),
    ]);
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    const active = (await session(w)).zones.find((x) => x.stage === "COUNTING");
    assert.ok(active);
    await countAs(run("INTERRUPT_ZONE", 9, { locationId: active.locationId }));
    await countAs(lock(10, a));
    const detail = { tenantId, viewRole: "WH", countDetails: true };
    const blind = await readStorage(db, wh, detail);
    assert.deepEqual(blind.balances, []);
    assert.deepEqual(blind.movements, []);
    const check = blind.counts.find((x) => x.warehouseId === w);
    assert.equal(check?.details?.places, 2);
    assert.equal(check?.details?.canOpen, false);
    const blank = check?.zones.find((x) => x.locationId === a)?.lines[0];
    assert.ok(blank);
    assert.deepEqual(
      [blank.reserved, blank.free, blank.stockVersion, blank.findingNote],
      [null, null, null, null],
    );
    assert.equal(
      check?.history.find((e) => e.lines?.length)?.lines?.[0]?.findingNote,
      "Box A",
    );
    assert.deepEqual(check?.details?.changes, []);
    assert.deepEqual(
      [blank.expected, blank.actual, blank.difference, blank.pending],
      [null, null, null, null],
    );
    await assert.rejects(readStorage(db, wh, { ...detail, viewRole: "DIR" }), {
      status: 403,
    });
    await assert.rejects(
      readStorage(db, dir, { tenantId, countDetails: true }),
      { status: 403 },
    );
    const receive = (to: string, toVersion: number) =>
      db.$transaction((tx) =>
        recordInventory(
          tx,
          wh,
          inventoryDocument.parse({
            ...key(),
            sourceId: randomUUID(),
            reference: "QA",
            effectiveAt: new Date().toISOString(),
            lines: [
              {
                lineId: randomUUID(),
                materialId,
                unitId,
                assetId: null,
                from: null,
                fromVersion: 0,
                to,
                toVersion,
                kind: "RECEIPT",
                quantity: "1",
              },
            ],
          }),
          randomUUID(),
        ),
      );
    await assert.rejects(receive(a, 1), { status: 409 });
    await receive(b, 0);
    await assert.rejects(countAs(submitCount(11, a, [])), { status: 409 });
    const attempt = submitCount(11, a, measured("8.5"));
    const probe = {
      ...detail,
      countProbe: { warehouseId: w, commandKey: attempt.commandKey },
    };
    const lookup = async () =>
      (await readStorage(db, wh, probe)).counts.find(
        (x) => x.warehouseId === w,
      );
    assert.equal((await lookup())?.details?.recordedVersion, null);
    await assert.rejects(readStorage(db, dir, { ...probe, viewRole: "DIR" }), {
      status: 403,
    });
    await assert.rejects(
      readStorage(db, wh, {
        ...probe,
        countProbe: { ...probe.countProbe, warehouseId: randomUUID() },
      }),
      { status: 403 },
    );
    const receipt = await countAs(attempt);
    assert.deepEqual(await countAs(attempt), receipt);
    assert.equal((await lookup())?.details?.recordedVersion, 12);
    await assert.rejects(countAs({ ...attempt, lines: measured("8") }), {
      status: 409,
    });
    await receive(a, 1);
    const changed = await lookup();
    assert.deepEqual(
      changed?.details?.changes.map((x) => [
        x.locationId,
        x.physical,
        x.held,
        x.document,
      ]),
      [
        [a, "1", "0", "QA"],
        ...(active.locationId === b ? [[b, "1", "0", "QA"]] : []),
      ],
    );
    assert.equal(
      changed?.zones.find((x) => x.locationId === a)?.lines[0]?.free,
      "8.5",
    );
    console.log(
      "ROLE-INVENTORY-15 blind snapshot, movement, scoped receipt and safe replay PASS",
    );
    assert.equal(
      (await session(w)).zones.find((x) => x.locationId === a)?.stage,
      "RECOUNT",
    );
    await countAs(lock(12, b));
    await countAs(submitCount(13, b, measured("2")));
    assert.equal(
      (await session(w)).zones.find((x) => x.locationId === b)?.stage,
      "RECONCILING",
    );
    await assert.rejects(countAs(run("CONFIRM_COUNT", 14), dir), {
      status: 409,
    });
    const unconfirmed = (await session(w)).zones.find(
      (x) => x.locationId === b,
    )?.measurementId;
    assert.ok(unconfirmed);
    await countAs(lock(14, b));
    await countAs(submitCount(15, b, measured("1")));
    const reviewed = (
      await readStorage(db, dir, { ...detail, viewRole: "DIR" })
    ).counts.find((x) => x.warehouseId === w);
    const attempts = reviewed?.history.filter(
      (e) =>
        e.sessionId === reviewed.sessionId &&
        e.locationId === b &&
        e.kind === "COUNT_ZONE",
    );
    assert.deepEqual(
      attempts?.map((e) => e.lines?.[0]?.difference),
      ["0", "1"],
    );
    assert.equal(
      reviewed?.zones.find((z) => z.locationId === b)?.stage,
      "COUNTED",
    );
    console.log(
      "OPS-19 scoped inventory sheet, blind entry and distinct prior measurements PASS",
    );
    await countAs(lock(16, a));
    await countAs(submitCount(17, a, measured("9.5")));
    await countAs(run("CONFIRM_COUNT", 18), dir);
    const checks = await readReports(db, dir, {
      tenantId,
      report: "R05",
      warehouseId: w,
    });
    assert.ok(
      checks.rows.some(
        (x) =>
          x.status === "CONFIRMED" &&
          x.documents.some((y) => y.quantity === "2") &&
          x.measures.some((y) => y.key === "actual" && y.value === "1"),
      ),
    );
    assert.notEqual((await session(w)).due, "2026-12-01");
    assert.equal((await session(w)).sessionId, null);
    await countAs(run("START_COUNT", 19, { mode: "DISPUTE" }));
    await countAs(lock(20, a));
    const measurement = await countAs(submitCount(21, a, measured("10.5")));
    const act = {
      ...key(),
      kind: "REPORT_CASE",
      category: "SURPLUS",
      measurementId: measurement.id,
      locationId: a,
      materialId,
      assetId: null,
      expectedVersion: 2,
      quantity: "1",
      document: randomUUID(),
      reason: "QA",
      evidence: "Double checked",
    };
    const report = (values: object, member = wh) =>
      writeTransfers(db, member, values);
    await assert.rejects(report(act, dir), { status: 403 });
    for (const override of [
      { quantity: "2" },
      { category: "SHORTAGE" },
      { measurementId: unconfirmed },
      { expectedVersion: 1 },
    ])
      await assert.rejects(report({ ...act, ...override }), { status: 409 });
    const result = await report(act);
    assert.deepEqual(await report(act), result);
    await assert.rejects(report({ ...act, ...key(), document: randomUUID() }), {
      status: 409,
    });
    const withCase = await lookup();
    assert.equal(withCase?.details?.cases[0]?.document, act.document);
    assert.equal(
      withCase?.zones.find((x) => x.locationId === a)?.lines[0]?.caseDocument,
      act.document,
    );
    const [balance] = await db.$queryRaw<
      { value: string }[]
    >`SELECT trim_scale(physical)::text AS value FROM inventory_balance WHERE tenant_id=${tenantId}::uuid AND location_id=${a}::uuid AND material_id=${materialId}::uuid`;
    assert.equal(balance?.value, "9.5");
    const reportWithAct = await readReports(db, wh, {
      tenantId,
      viewRole: "WH",
      report: "R05",
      locationId: a,
      materialId,
    });
    const reported = reportWithAct.rows.find((row) =>
      row.documents.some((doc) => doc.id === measurement.id),
    );
    assert.equal(
      reported?.documents.filter(
        (doc) => doc.kind === "SURPLUS" && doc.ref === act.document,
      ).length,
      1,
    );
    assert.equal(
      reported?.measures.find((m) => m.key === "reserved")?.value,
      "0",
    );
    console.log(
      "ROLE-REPORTS-16 R05 last attempt, reserve and linked surplus act PASS",
    );
    // A lock created before the upgrade has no record of the reserved quantity.
    const legacy = randomUUID();
    await owner.$executeRaw`WITH old_lock AS (
      INSERT INTO count_event(tenant_id,warehouse_id,id,version,session_id,location_id,actor_id,kind,document,reason)
      SELECT tenant_id,warehouse_id,${legacy}::uuid,23,session_id,location_id,actor_id,'LOCK_ZONE','QA-legacy','QA'
      FROM count_event WHERE tenant_id=${tenantId}::uuid AND warehouse_id=${w}::uuid AND version=21
      RETURNING tenant_id,id,location_id)
      INSERT INTO count_line(tenant_id,event_id,material_id,asset_id,stock_version,expected,pending)
      SELECT l.tenant_id,l.id,b.material_id,b.asset_id,b.version,b.physical,0
      FROM old_lock l JOIN inventory_balance b USING(tenant_id,location_id)`;
    await countAs(submitCount(23, a, measured("9.5")));
    const historic = (await session(w)).zones.find((z) => z.locationId === a)
      ?.lines[0];
    assert.deepEqual(
      [historic?.expected, historic?.reserved, historic?.free],
      ["9.5", null, null],
    );
    console.log("ROLE-INVENTORY-15 legacy lock preserves unknown reserve PASS");
    await countAs(run("ABORT_COUNT", 24));
    console.log(
      "ROLE-INVENTORY-15 measurement-bound act, wrong quantity, stale version, scope, repeated report, no automatic receipt PASS",
    );
    console.log(
      "OPS-19 AT-34/35/36/38/39 opening, rollback, race, blind zones, separate attempts, intervening movement, surplus and recurring schedule PASS",
    );
  }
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
  const shortages = async () => {
    const summary = (await readPlanNeeds(db, dir, { tenantId, projectId }))
      .replenishment;
    const material = summary?.rows.find((r) => r.materialId === materialId);
    assert.ok(summary && material);
    return { summary, material };
  };
  const beforeHold = await shortages();
  assert.equal(beforeHold.material.unreserved, "1500");
  assert.equal(beforeHold.material.remaining, "1500");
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
  const unread = (await keeperInbox()).filter((n) => n.kind === "RESERVE");
  const a = unread.find((n) => n.caseId === lineId),
    b = unread.find((n) => n.caseId === other);
  assert.ok(a && b && !a.read && !b.read);
  assert.equal(
    (await keeperProfile()).find((e) => e.caseId === lineId)?.read,
    false,
  );
  assert.equal(a.warehouse, "QA holds");
  assert.equal(a.context?.shortage, "1200");
  const stamp = ({
    caseId,
    kind,
    version,
    overdue,
  }: (typeof unread)[number]) => ({ caseId, kind, version, overdue });
  const batch = {
    ...key(),
    action: "READ",
    viewAs: "WH",
    ...stamp(a),
    additional: [stamp(b)],
  };
  const read = (data: object) => delivery(db, wh, data);
  await assert.rejects(read({ ...batch, viewAs: "DIR" }), { status: 422 });
  await assert.rejects(read({ ...batch, tenantId: foreign }), { status: 403 });
  await assert.rejects(read({ ...batch, additional: [stamp(a)] }), {
    status: 422,
  });
  await assert.rejects(
    read({ ...batch, additional: [{ ...stamp(b), version: b.version + 1 }] }),
    { status: 403 },
  );
  await assert.rejects(
    read({ ...batch, additional: [{ ...stamp(b), caseId: randomUUID() }] }),
    { status: 403 },
  );
  assert.ok(
    (await keeperInbox())
      .filter((n) => n.kind === "RESERVE")
      .every((n) => !n.read),
  );
  const [saved, retried] = await Promise.all([read(batch), read(batch)]);
  assert.deepEqual(saved, retried);
  assert.deepEqual(await read(batch), saved);
  await assert.rejects(
    read({ ...batch, ...stamp(b), additional: [stamp(a)] }),
    { code: "KEY_CONFLICT" },
  );
  const receipts = await owner.$queryRaw<
    { count: number }[]
  >`SELECT count(*)::int AS count FROM command_audit a JOIN command_outbox o ON o.event_id=a.id
     WHERE a.tenant_id=${tenantId}::uuid AND a.operation='delivery.READ' AND a.command_key=${batch.commandKey}::uuid`;
  assert.equal(receipts[0]?.count, 1);
  assert.equal(
    (await keeperInbox()).filter((n) => n.kind === "RESERVE" && n.read).length,
    2,
  );
  const held = await post(initial);
  const afterHold = (await shortages()).material;
  assert.equal(afterHold.reserved, "300");
  assert.equal(afterHold.unreserved, "1200");
  assert.equal(afterHold.remaining, "1200");
  assert.equal(afterHold.physical, beforeHold.material.physical);
  assert.equal(afterHold.shortage, beforeHold.material.shortage);
  // Another eligible warehouse has 9.5 units from the inventory exercise.
  assert.equal(beforeHold.material.free, "1009.5");
  assert.equal(afterHold.free, "709.5");
  assert.equal(afterHold.shortage, "490.5");
  const receiving = fulfillmentChecks(
    owner,
    db,
    dir,
    wh,
    tenantId,
    foreign,
    warehouseId,
  );
  let tracked: string;
  {
    // The same central warehouses serve a second project. Its requirement
    // cannot use stock earmarked for the first project.
    const { projectId: second } = await writeProject(db, dir, {
      ...key(),
      kind: "CREATE",
      name: "QA replenishment",
      address: "QA",
      foremanId: null,
      layout: { blocks: 1, floors: 1, numbering: { start: 1, skipZero: true } },
    });
    const scope = { tenantId, projectId: second };
    const floor = (await readProjects(db, dir, scope)).nodes?.find(
      (n) => n.level === "FLOOR",
    );
    assert.ok(floor);
    const { nodeId: zoneId } = await writeProject(db, dir, {
      ...key(),
      ...scope,
      kind: "ADD_NODE",
      level: "ZONE",
      label: "QA",
      parentId: floor.id,
      expectedVersion: 1,
    });
    await writeProject(db, dir, {
      ...key(),
      ...scope,
      kind: "ACTIVATE",
      expectedVersion: 2,
    });
    const [type] = await db.$queryRaw<
      { id: string }[]
    >`SELECT work_type_id AS id FROM project_plan_line WHERE tenant_id=${tenantId}::uuid AND project_id=${projectId}::uuid AND id=${work}::uuid`;
    assert.ok(type);
    const { id: lineId } = await writePlan(db, dir, {
      ...key(),
      ...scope,
      kind: "APPROVE",
      workTypeId: type.id,
      zoneId,
      quantity: "1",
      deadline: "2099-01-01",
      note: null,
    });
    const all = await readPlanNeeds(db, dir, scope);
    if (all.pending)
      await writePlanNeeds(db, dir, {
        ...key(),
        ...scope,
        snapshot: all.snapshot,
      });
    const compare = async (quantity: string) => {
      await writeNorms(db, dir, {
        ...key(),
        ...scope,
        lineId,
        materialId,
        planRevision: 1,
        kind: "MANUAL",
        quantity,
        reason: "QA",
      });
      const page = await readPlanNeeds(db, dir, scope);
      assert.equal(page.pending, 0);
      const summary = page.replenishment;
      const row = summary?.rows.find((i) => i.materialId === materialId);
      assert.ok(summary && row);
      assert.deepEqual(
        [row.reserved, row.free, row.unreserved],
        ["0", "709.5", "0"],
      );
      return { summary, row };
    };
    const partial = await compare("800");
    assert.equal(partial.row.shortage, "90.5");
    await writeReplenishment(db, dir, {
      ...key(),
      ...scope,
      kind: "DRAFT",
      snapshot: partial.summary.snapshot,
      version: 0,
      materialIds: [materialId],
    });
    const saved = (await readPlanNeeds(db, dir, scope)).replenishment?.draft;
    assert.equal(saved?.items[0]?.quantity, "90.5");
    const overview = () => readConsolidated(db, dir, { tenantId });
    await assert.rejects(readConsolidated(db, eng, { tenantId }), {
      status: 403,
    });
    await assert.rejects(readConsolidated(db, dir, { tenantId: foreign }), {
      status: 403,
    });
    await assert.rejects(readConsolidated(db, dir, scope), { status: 422 });
    const company = await overview();
    const row = company.rows.find((x) => x.materialId === materialId);
    assert.ok(row);
    assert.deepEqual(
      [row.quantity, row.reserved, row.remaining, row.free, row.shortage],
      ["2300", "300", "2000", "709.5", "1290.5"],
    );
    assert.equal(row.sites.length, 2);
    assert.equal(
      row.sites.find((s) => s.projectId === projectId)?.required,
      "1200",
    );
    assert.equal(
      row.sites.find((s) => s.projectId === second)?.required,
      "800",
    );
    assert.equal(company.draft, null);
    const prepare = (page: typeof company) => ({
      ...key(),
      kind: "DRAFT",
      version: page.version,
      snapshot: page.snapshot,
      materialIds: [materialId],
    });
    const send = (d: object) => writeConsolidated(db, dir, d);
    const pending = company.projects.filter((x) => x.pending);
    if (pending.length)
      await assert.rejects(send(prepare(company)), { status: 422 });
    for (const active of pending) {
      const target = { tenantId, projectId: active.projectId };
      const plan = await readPlanNeeds(db, dir, target);
      await writePlanNeeds(db, dir, {
        ...key(),
        ...target,
        snapshot: plan.snapshot,
      });
    }
    const ready = await overview();
    assert.ok(ready.projects.every((x) => !x.pending));
    const command = prepare(ready);
    await assert.rejects(writeConsolidated(db, wh, command), { status: 403 });
    await assert.rejects(send({ ...command, tenantId: foreign }), {
      status: 403,
    });
    await assert.rejects(send({ ...command, projectId }), { status: 422 });
    await assert.rejects(send({ ...command, quantity: "3" }), { status: 422 });
    await assert.rejects(
      send({ ...command, materialIds: [materialId, materialId] }),
      { status: 422 },
    );
    await assert.rejects(send({ ...command, materialIds: [randomUUID()] }), {
      status: 422,
    });
    await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_company_fail CHECK(false) NOT VALID`;
    try {
      await assert.rejects(send(command));
    } finally {
      await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_company_fail`;
    }
    assert.deepEqual(await overview(), ready);
    const operations = [command, prepare(ready)];
    const race = await Promise.allSettled(operations.map(send));
    assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
    const outcome = race.find((x) => x.status === "fulfilled");
    assert.ok(outcome);
    const replay = operations[race.indexOf(outcome)];
    assert.ok(replay);
    assert.deepEqual(await send(replay), outcome.value);
    await assert.rejects(send({ ...replay, materialIds: [] }), { status: 409 });
    await assert.rejects(
      writeConsolidated(db, { ...dir, sessionId: randomUUID() }, replay),
      { status: 403 },
    );
    const [receipt] = await owner.$queryRaw<
      { id: string }[]
    >`SELECT a.id FROM command_audit a JOIN command_outbox o ON o.event_id=a.id WHERE a.tenant_id=${tenantId}::uuid AND a.fact_id=${outcome.value.id}::uuid`;
    assert.ok(receipt);
    for (const event of [
      (
        await directorJournal(db, dir, {
          tenantId,
          mode: "detail",
          event: receipt.id,
        })
      ).events[0],
      (await readAudit(db, dir, { tenantId, entryId: receipt.id })).events[0],
    ]) {
      assert.equal(event?.action, "CONSOLIDATE");
      assert.equal(event.after, "1");
    }
    const committed = await overview();
    assert.equal(committed.draft?.items[0]?.quantity, "1290.5");
    assert.equal(committed.draft?.current, true);
    const siteDraft = (await readPlanNeeds(db, dir, scope)).replenishment;
    assert.ok(siteDraft?.draft?.current);
    tracked = await receiving.start(scope.projectId);
    const verifyStaleFiles = await exerciseSupplier(
      owner,
      db,
      dir,
      wh,
      tenantId,
      foreign,
      scope.projectId,
      committed,
      siteDraft,
    );
    assert.deepEqual(
      (await readPlanNeeds(db, dir, scope)).replenishment?.draft,
      saved,
    );
    assert.deepEqual((await shortages()).material, afterHold);
    console.log(
      "ROLE-CONSOLIDATED-REPLENISHMENT-29 two projects, 2300 planned, 300 reserved, shared 709.5 once, shortage 1290.5, isolated drafts, access, race, audit and rollback PASS",
    );
    const full = await compare("709.5");
    await verifyStaleFiles();
    assert.equal((await overview()).draft?.current, false);
    await assert.rejects(send(prepare(committed)), { status: 409 });
    assert.deepEqual(await send(replay), outcome.value);
    const revised = await overview();
    assert.equal(
      revised.rows.find((x) => x.materialId === materialId)?.shortage,
      "1200",
    );
    assert.equal((await send(prepare(revised))).version, 2);
    assert.equal(
      (
        await send({
          ...prepare(await overview()),
          kind: "DISCARD",
          materialIds: [],
        })
      ).version,
      3,
    );
    assert.equal((await overview()).draft, null);
    assert.equal(full.summary.draft?.current, false);
    assert.equal(full.row.shortage, "0");
    await assert.rejects(
      writeReplenishment(db, dir, {
        ...key(),
        ...scope,
        kind: "DRAFT",
        snapshot: full.summary.snapshot,
        version: 1,
        materialIds: [materialId],
      }),
      { status: 422 },
    );
    assert.equal((await compare("1")).row.shortage, "0");
    assert.deepEqual((await shortages()).material, afterHold);
    const isolated = (
      await catalog({
        kind: "CREATE",
        unitId,
        categoryId,
        name: "QA local surplus",
        usageType: "CONSUMABLE",
        trackingMode: "QUANTITY",
      })
    ).id;
    const need = async (p: string, line: string, quantity: string) =>
      writeNorms(db, dir, {
        ...key(),
        projectId: p,
        lineId: line,
        planRevision: 1,
        materialId: isolated,
        kind: "MANUAL",
        quantity,
        reason: "QA",
      });
    await need(projectId, work, "600.25");
    await need(second, lineId, "400.25");
    const local = (
      await storage({
        kind: "WAREHOUSE",
        name: "QA second site",
        projectId: second,
      })
    ).id;
    await changeAssignment(db, dir, { ...grant, ...key(), resourceId: local });
    const place = async (warehouseId: string, type: string) =>
      (
        await storage({
          kind: "LOCATION",
          type,
          warehouseId,
          name: "QA " + type,
          brigadeId: null,
        })
      ).id;
    const site = await place(local, "TEMP");
    const central = await place(warehouseId, "ZONE");
    const baseline = await overview();
    const inbound = {
      ...key(),
      sourceId: randomUUID(),
      reference: "QA-29",
      effectiveAt: new Date().toISOString(),
      lines: [
        { to: site, quantity: "530.25" },
        { to: central, quantity: "100.125" },
      ].map((line) => ({
        ...line,
        lineId: randomUUID(),
        materialId: isolated,
        unitId,
        assetId: null,
        from: null,
        fromVersion: 0,
        toVersion: 0,
        kind: "OPENING",
      })),
    };
    await postInventory(db, wh, inbound, async () => inbound);
    await assert.rejects(
      send({ ...prepare(baseline), materialIds: [isolated] }),
      { status: 409 },
    );
    const exact = (await overview()).rows.find(
      (x) => x.materialId === isolated,
    );
    assert.ok(exact);
    assert.deepEqual(
      [exact.quantity, exact.remaining, exact.free, exact.shortage],
      ["1000.5", "600.25", "100.125", "500.125"],
    );
    assert.equal(
      exact.sites.find((x) => x.projectId === second)?.required,
      "0",
    );
    assert.equal(
      exact.sites.find((x) => x.projectId === second)?.localFree,
      "530.25",
    );
    await need(projectId, work, "100.125");
    const covered = await overview();
    assert.equal(
      covered.rows.find((x) => x.materialId === isolated)?.shortage,
      "0",
    );
    await assert.rejects(
      send({ ...prepare(covered), materialIds: [isolated] }),
      { status: 422 },
    );
    console.log(
      "ROLE-CONSOLIDATED-REPLENISHMENT-29 exact decimal, local surplus stays local, changed plan and stock, covered items, revision and withdrawal PASS",
    );
    console.log(
      "ROLE-MATERIAL-SHORTAGE-28 shared warehouses, foreign reserve, covered item refused, surplus clamped PASS",
    );
  }
  await assert.rejects(
    writeReplenishment(db, dir, {
      ...key(),
      projectId,
      kind: "DRAFT",
      version: beforeHold.summary.version,
      snapshot: beforeHold.summary.snapshot,
      materialIds: [materialId],
    }),
    { status: 409 },
  );
  const updated = await keeperInbox(),
    changed = updated.find((n) => n.caseId === lineId);
  assert.ok(changed && !changed.read && changed.version > a.version);
  assert.equal(changed.context?.reserved, "300");
  assert.equal(changed.context?.shortage, "900");
  const shift = await keeperProfile();
  assert.ok(shift.find((e) => e.caseId === lineId)?.context?.expiresAt);
  assert.equal(shift.find((e) => e.caseId === other)?.read, true);
  assert.ok(updated.find((n) => n.caseId === other)?.read);
  await assert.rejects(read(batch), { status: 403 });
  console.log(
    "ROLE-NOTIFICATIONS-17 scoped batch, stale selection, two reads, one audit/outbox and changed reservation PASS",
  );
  assert.deepEqual(await post(initial), held);
  await assert.rejects(post({ ...initial, quantity: "100" }), {
    code: "KEY_CONFLICT",
  });
  assert.deepEqual(await stock(), ["1000", "300", "700", 1]);
  {
    const run = (kind: string, v: number, data: object = {}) =>
      countAs(count(warehouseId, kind, v, data));
    await run("START_COUNT", 0, { mode: "PERIODIC" });
    assert.ok(
      (await keeperProfile()).some(
        (e) => e.kind === "COUNT_ACTIVE" && e.caseId === warehouseId,
      ),
    );
    assert.ok(
      (await keeperInbox()).some(
        (n) => n.kind === "COUNT_ACTIVE" && n.caseId === warehouseId,
      ),
    );
    await run("LOCK_ZONE", 1, { locationId });
    const row = async () =>
      (await session(warehouseId)).zones.find(
        (x) => x.locationId === locationId,
      )?.lines[0];
    assert.equal((await row())?.reserved, null);
    await run("COUNT_ZONE", 2, { locationId, lines: measured("1000") });
    const x = await row();
    assert.deepEqual(
      [x?.expected, x?.reserved, x?.free, x?.difference],
      ["1000", "300", "700", "0"],
    );
    await run("ABORT_COUNT", 3);
    console.log(
      "ROLE-INVENTORY-15 physical 1000 includes 300 reserved, 700 free PASS",
    );
  }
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
  console.log("AT-13 partial reserve 700 of 900, shortage 200 PASS");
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
  const inTransit = (await shortages()).material;
  assert.equal(inTransit.reserved, "200");
  assert.equal(inTransit.transit, "100");
  assert.equal(inTransit.free, afterHold.free);
  assert.equal(inTransit.shortage, afterHold.shortage);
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
  assert.ok(view);
  assert.match(view.createdDay, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(view.holds.every((h) => h.locationId && h.assetId === null));
  assert.ok(Number.isInteger(view.scale));
  const director = (await readRequests(db, dir, { tenantId })).requests.find(
    (r) => r.id === view?.requestId,
  );
  assert.equal(director?.lines[0]?.transit, "150");
  console.log(
    "AT-14 dispatch before expiry, release after expiry, transit 150 PASS",
  );
  assert.ok(director?.lines[0]?.holds.length);
  assert.ok(
    director.lines[0].holds.every(
      (h) => !("locationId" in h) && !("assetId" in h),
    ),
  );
  const concurrent = await Promise.allSettled(
    [1, 2].map(() => post({ ...reserve(0, "300"), lineId: other })),
  );
  assert.equal(concurrent.filter((r) => r.status === "fulfilled").length, 1);
  const full = (await readReservations(db, wh, { tenantId })).lines.find(
    (l) => l.id === other,
  );
  assert.equal(full?.shortage, "0");
  assert.equal(full?.reserved, "300");
  async function supply(actor: Member, home: "BRG" | "WH") {
    const page = await delivery(db, actor, { tenantId, action: "INBOX", home });
    assert.equal(page.action, "INBOX");
    assert.ok(page.home);
    return page.home.supply;
  }
  assert.equal(
    (await supply(wh, "WH")).find((s) => s.id === other && s.kind === "ISSUE")
      ?.reserved,
    "300",
  );
  assert.deepEqual(await stock(), ["850", "300", "550", 3]);
  const filters = { tenantId, report: "R01", locationId, materialId };
  const currentStock = await readReports(db, wh, filters);
  assert.deepEqual(
    currentStock.rows[0]?.measures.map((m) => m.value),
    ["850", "850", "300", "550", "300"],
  );
  assert.equal(
    (
      await readReports(db, dir, {
        tenantId,
        report: "R03",
        materialId,
        through: "2000-01-01",
      })
    ).rows.length,
    0,
  );
  await assert.rejects(
    readReports(db, brg, {
      ...filters,
      export: "EXCEL",
      asOf: currentStock.asOf,
    }),
    { status: 403 },
  );
  await assert.rejects(
    readReports(db, dir, { ...filters, tenantId: foreign }),
    { status: 403 },
  );
  await assert.rejects(post({ ...reserve(1, "1"), lineId: other }), {
    status: 422,
  });
  await assert.rejects(
    db.$executeRaw`DELETE FROM supply_reservation_event`,
    /42501/,
  );
  const transfer = (data: object, actor: Member = brg) =>
    writeTransfers(db, actor, data);
  async function verifyReturnAudit(
    action: "REQUEST_RETURN" | "REPORT_MISMATCH",
    sourceId: string,
    document: string,
    reason: string,
  ) {
    const log = await directorJournal(db, dir, {
      tenantId,
      mode: "page",
      query: document,
    });
    const documents = await readAudit(db, dir, { tenantId, action, sourceId });
    const entries = log.events.filter((e) => e.action === action);
    assert.equal(entries.length, 1);
    assert.equal(documents.total, 1);
    assert.equal(entries[0]?.id, documents.events[0]?.id);
    for (const entry of [...entries, ...documents.events]) {
      assert.equal(entry.document, document);
      assert.equal(entry.reason, reason);
      assert.equal(entry.deviation, action === "REPORT_MISMATCH");
    }
  }
  const hold = full?.holds[0];
  assert.ok(hold && full);
  const issue = { ...send(hold.holdId, full.version, "300"), lineId: other };
  await assert.rejects(transfer({ ...issue, confirmed: false }, wh), {
    status: 422,
  });
  const sent = await transfer(issue, wh);
  const blocked = async (category: string) => {
    const page = await readProjects(db, dir, { tenantId, projectId });
    assert.ok(
      page.closure?.blockers.some((x) => x.category === category),
      category,
    );
    await assert.rejects(
      writeProject(db, dir, {
        ...key(),
        kind: "CLOSE_PROJECT",
        projectId,
        confirmed: true,
        expectedVersion: page.projects[0]?.version,
      }),
      { status: 409 },
    );
    console.log("OPS-22 AT-42", category, "PASS");
  };
  await blocked("TRANSIT");
  await blocked("REQUEST");
  assert.deepEqual(await transfer(issue, wh), sent);
  const dispatchId = sent.id;
  const whDispatch = (
    await readTransfers(db, wh, { tenantId, viewRole: "WH" })
  ).transfers.find((x) => x.id === sent.id);
  assert.equal(whDispatch?.warehouseId, full.warehouseId);
  assert.match(whDispatch?.createdDay ?? "", /^\d{4}-\d{2}-\d{2}$/);
  const otherView = (
    await readTransfers(db, brg, { tenantId, viewRole: "BRG" })
  ).transfers.find((x) => x.id === sent.id);
  assert.equal(otherView?.warehouseId, null);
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
  for (const [actor, role] of [
    [wh, "WH"],
    [brg, "BRG"],
  ] as const) {
    const shipments = (await supply(actor, role)).filter(
      (s) => s.kind === "TRANSIT" && s.id === dispatchId,
    );
    assert.deepEqual(
      shipments.map((s) => s.quantity),
      ["20"],
    );
  }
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
  console.log(
    "AT-15/16 received 280 of 300 once, excess 21 blocked, transit 20 PASS",
  );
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
  console.log("AT-17 cancellation preserves transit 150 and 20 PASS");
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
  // Refusals, over-delivery attempts and retries must not inflate the receipt.
  async function compareDispatch(expected: string[]) {
    for (const [actor, viewRole] of [
      [wh, "WH"],
      [brg, "BRG"],
      [eng, "ENG"],
      [dir, "DIR"],
    ] as const) {
      const page = await readTransfers(db, actor, { tenantId, viewRole });
      const rows = page.transfers.filter((t) => t.id === dispatchId);
      assert.deepEqual(
        rows.map((t) => [
          t.shipped,
          t.received,
          t.damaged,
          t.remaining,
          t.lost,
        ]),
        [expected],
        viewRole,
      );
      const feed = await delivery(db, actor, {
        tenantId,
        action: "INBOX",
        home: viewRole,
      });
      assert.equal(feed.action, "INBOX");
      assert.ok(feed.home);
      const cards = feed.home.supply.filter(
        (r) => r.id === dispatchId && r.source === "DISPATCH",
      );
      assert.deepEqual(
        cards.map((x) => [x.kind, x.quantity]),
        viewRole === "DIR" || expected[3] === "0"
          ? []
          : [["TRANSIT", expected[3]]],
        viewRole,
      );
    }
  }
  await compareDispatch(["300", "290", "5", "10", "0"]);
  const loss = {
    ...event(5),
    kind: "LOSS",
    quantity: "10",
    reason: "QA",
    refusalId: refused.id,
  };
  await assert.rejects(transfer(loss), { status: 403 });
  await transfer(loss, dir);
  assert.equal((await shortages()).material.pendingLoss, "10");
  await compareDispatch(["300", "290", "5", "0", "10"]);
  console.log(
    "ROLE-FLOWS-19 four scoped dispatch journals and open transit after split, refusal and loss PASS",
  );
  await blocked("EXCEPTION");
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
  assert.equal((await shortages()).material.closed, "10");
  assert.equal((await shortages()).material.pendingLoss, "0");
  assert.equal((await inspect()).pending, "0");
  const settledLine = (await readRequests(db, dir, { tenantId })).requests.find(
    (r) => r.id === full.requestId,
  )?.lines[0];
  assert.ok(settledLine);
  assert.deepEqual(
    [
      settledLine.quantity,
      settledLine.received,
      settledLine.damaged,
      settledLine.lost,
      settledLine.pendingLoss,
      settledLine.transit,
    ],
    ["300", "290", "5", "10", "0", "0"],
  );
  await assert.rejects(
    transfer({ ...close, ...key(), expectedVersion: 7, kind: "REORDER" }, eng),
    { status: 422 },
  );
  const snapshot = await readStorage(db, dir, { tenantId });
  const balance = (id: string) =>
    snapshot.balances.find(
      (x) => x.locationId === id && x.materialId === materialId,
    )?.physical;
  assert.deepEqual(
    [balance(destination.id), balance(bad), balance(transitId)],
    ["285", "5", "150"],
  );
  const crewStock = await readReports(db, brg, {
    tenantId,
    report: "R02",
    locationId: destination.id,
    materialId,
  });
  assert.equal(crewStock.rows[0]?.measures[0]?.value, "285");
  const movements = await readReports(db, brg, {
    tenantId,
    report: "R03",
    movement: "ISSUE",
    materialId,
  });
  assert.ok(
    movements.rows.length > 0 &&
      movements.rows.every(
        (x) => x.locationId === destination.id && x.documents.length === 1,
      ),
  );
  assert.deepEqual(
    await readReports(db, wh, { ...filters, asOf: currentStock.asOf }),
    currentStock,
  );
  console.log(
    "OPS-20 R01/R02/R03 as-of, scoped export, movement and exact holds PASS",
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
  const finish = {
    ...position,
    ...key(),
    expectedVersion: result.version,
    sourceId: result.id,
    kind: "FINISH",
    quantity: "10",
    nextAssignmentId: null,
    reason: "Completion",
  };
  await assert.rejects(allocateAs(finish), { status: 403 });
  await assert.rejects(allocateAs(finish, eng), { status: 409 });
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
    const row = (await shortages()).material;
    assert.equal(row.allocated, allocated);
    assert.equal(row.reviewing, expense);
    assert.equal(row.atCrews, available);
    assert.deepEqual(page.movements, snapshot.movements);
  };
  await verify("165", "120", "120", "0");
  // Seed the technical completion projection in this isolated test database.
  // Restore it for the independent work review tests that reuse the assignment.
  const tail = await allocateAs({
    ...allocate,
    ...key(),
    quantity: "10",
    expectedVersion: result.version,
  });
  const [initialWork] = await owner.$queryRaw<
    { accepted: string }[]
  >`SELECT accepted::text FROM project_assignment WHERE tenant_id=${tenantId}::uuid AND id=${assignmentId}::uuid`;
  assert.ok(initialWork);
  await owner.$executeRaw`UPDATE project_assignment SET accepted=quantity WHERE tenant_id=${tenantId}::uuid AND id=${assignmentId}::uuid`;
  try {
    const close = {
      ...finish,
      ...key(),
      expectedVersion: tail.version,
      sourceId: tail.id,
    };
    const released = await allocateAs(close, eng);
    assert.equal(released.state, "RELEASED");
    assert.deepEqual(await allocateAs(close, eng), released);
    await verify("165", "120", "120", "0");
    console.log(
      "OPS-16 completed assignment: release to crew, unchanged physical and movement history PASS",
    );
  } finally {
    await owner.$executeRaw`UPDATE project_assignment SET accepted=${initialWork.accepted}::numeric WHERE tenant_id=${tenantId}::uuid AND id=${assignmentId}::uuid`;
  }
  const spend = {
    ...position,
    ...key(),
    sourceId: result.id,
    expectedVersion: (await current()).version,
    kind: "EXPENSE",
    quantity: "50",
  };
  await assert.rejects(allocateAs(spend), { status: 422 });
  const pending = await holdForExpense(db, brg, spend);
  assert.deepEqual(await holdForExpense(db, brg, spend), pending);
  await verify("165", "120", "70", "50");
  {
    const w = destination.warehouseId;
    if (
      !(await readStorage(db, wh, { tenantId })).counts.some(
        (s) => s.warehouseId === w && s.canCount,
      )
    )
      await changeAssignment(db, dir, { ...grant, ...key(), resourceId: w });
    const area = { locationId: destination.id };
    await countAs(count(w, "START_COUNT", 0, { mode: "DISPUTE" }));
    await countAs(count(w, "LOCK_ZONE", 1, area));
    assert.equal(
      (await session(w)).zones.find((z) => z.locationId === destination.id)
        ?.lines[0]?.expected,
      null,
    );
    await countAs(
      count(w, "COUNT_ZONE", 2, { ...area, lines: measured("235") }),
    );
    const line = (await session(w)).zones
      .find((z) => z.locationId === destination.id)
      ?.lines.find((l) => l.materialId === materialId);
    assert.deepEqual(
      [line?.expected, line?.actual, line?.pending, line?.difference],
      ["285", "235", "50", "-50"],
    );
    await assert.rejects(countAs(count(w, "CONFIRM_COUNT", 3), dir), {
      status: 409,
    });
    await assert.rejects(
      transfer({
        ...key(),
        kind: "REPORT_CASE",
        locationId: destination.id,
        materialId,
        assetId: null,
        category: "SHORTAGE",
        quantity: "50",
        reason: "QA",
        document: randomUUID(),
        evidence: "QA",
        expectedVersion: (await current()).version,
      }),
      { status: 409 },
    );
    await countAs(count(w, "ABORT_COUNT", 3));
    await verify("165", "120", "70", "50");
    console.log(
      "OPS-19 AT-37 pending expense explains variance only after review, no second shortage PASS",
    );
  }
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
  console.log(
    "ROLE-MATERIAL-SHORTAGE-28 real stock, partial reserve, transit, loss decision, allocations and unposted expense PASS",
  );
  const crossLine = await submit("1");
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
  const linked = {
    ...incoming,
    fulfillment: { revisionId: tracked, version: 0 },
  };
  const ext = await transfer(linked, wh);
  assert.deepEqual(await transfer(linked, wh), ext);
  await receiving.verify(tracked, "15", "75.5", "0");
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

  const returnedMaterial = (
    await catalog({
      kind: "CREATE",
      name: "QA return",
      categoryId,
      unitId,
      usageType: "CONSUMABLE",
      trackingMode: "QUANTITY",
    })
  ).id;
  const stockDoc = inventoryDocument.parse({
    ...opening,
    ...key(),
    sourceId: randomUUID(),
    lines: [
      {
        ...opening.lines[0],
        lineId: randomUUID(),
        materialId: returnedMaterial,
        to: destination.id,
        quantity: "35",
      },
    ],
  });
  await db.$transaction((tx) =>
    recordInventory(tx, wh, stockDoc, randomUUID()),
  );
  const prepare = {
    ...key(),
    kind: "PREPARE",
    fromId: destination.id,
    targetId: extra,
    transitId,
    materialId: returnedMaterial,
    assetId: null,
    lineId: null,
    quantity: "30",
    expectedVersion: 1,
    document: "RETURN-302",
    reason: "Work completed",
  };
  await assert.rejects(transfer(prepare, dir), { status: 403 });
  await assert.rejects(transfer({ ...prepare, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(transfer({ ...prepare, quantity: "36" }), {
    status: 422,
  });
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_custody_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(transfer(prepare));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_custody_fail`;
  }
  const sourceChoices = async () =>
    (await readTransfers(db, brg, { tenantId, viewRole: "BRG", routing: true }))
      .stockOptions ?? [];
  const returnedChoice = (await sourceChoices()).find(
    (x) => x.materialId === returnedMaterial && x.locationId === destination.id,
  );
  assert.equal(returnedChoice?.available, "35");
  assert.ok(
    returnedChoice?.targets.some(
      (target) =>
        target.id === extra && target.transit.some((t) => t.id === transitId),
    ),
  );
  await assert.rejects(
    readTransfers(db, brg, {
      tenantId: foreign,
      viewRole: "BRG",
      routing: true,
    }),
    { status: 403 },
  );
  assert.equal(
    (await readTransfers(db, dir, { tenantId, viewRole: "DIR", routing: true }))
      .stockOptions,
    undefined,
  );
  const prepared = await transfer(prepare);
  const ownMove = (
    await readTransfers(db, brg, { tenantId, viewRole: "BRG" })
  ).movements.find((x) => x.id === prepared.id);
  assert.ok(ownMove?.canSend && ownMove.canCancel && !ownMove.canReceive);
  assert.equal(
    (await sourceChoices()).find((x) => x.materialId === returnedMaterial)
      ?.available,
    "5",
  );
  await assert.rejects(
    writeStorage(db, dir, {
      ...key(),
      kind: "CLOSE",
      id: transitId,
      expectedVersion: 1,
    }),
    { status: 409, code: "NODE_IN_USE" },
  );
  assert.deepEqual(await transfer(prepare), prepared);
  const action = (kind: string, expectedVersion: number) => ({
    ...key(),
    moveId: prepared.id,
    kind,
    expectedVersion,
    confirmed: true,
    reason: "QA",
    document: randomUUID(),
  });
  const journal = async () => {
    const x = (await readTransfers(db, dir, { tenantId })).movements.find(
      (m) => m.id === prepared.id,
    );
    assert.ok(x);
    return x;
  };
  const amounts = async () => {
    const list = (await readStorage(db, dir, { tenantId })).balances.filter(
      (b) => b.materialId === returnedMaterial,
    );
    return [destination.id, transitId, extra, bad].map((id) => {
      const b = list.find((x) => x.locationId === id);
      return [b?.physical ?? "0", b?.held ?? "0"];
    });
  };
  assert.deepEqual((await amounts())[0], ["35", "30"]);
  assert.equal((await journal()).approval, "NONE");
  const incomingNotices = async () =>
    (await keeperInbox()).filter((n) => n.caseId === prepared.id);
  assert.deepEqual(await incomingNotices(), []);
  await assert.rejects(transfer(action("SHIP", 1), wh), { status: 403 });
  const ship = action("SHIP", 1);
  const shipped = await transfer(ship);
  assert.deepEqual(await transfer(ship), shipped);
  await assert.rejects(transfer(action("VOID", 2)), { status: 409 });
  const receivingMove = (
    await readTransfers(db, wh, { tenantId, viewRole: "WH" })
  ).movements.find((x) => x.id === prepared.id);
  assert.ok(
    receivingMove?.canReceive &&
      !receivingMove.canSend &&
      !receivingMove.canCancel,
  );
  assert.ok(receivingMove.isolation.some((x) => x.id === bad));
  assert.equal(receivingMove.direction, "RETURN");
  for (const [actor, role, kind] of [
    [brg, "BRG", "TRANSIT"],
    [wh, "WH", "RECEIVE"],
  ] as const) {
    const movement = (await supply(actor, role)).find(
      (r) => r.id === prepared.id && r.source === "MOVEMENT",
    );
    assert.equal(movement?.kind, kind);
    assert.equal(movement.quantity, "30");
  }
  console.log(
    "ROLE-FLOWS-19 return is outgoing for the crew and incoming for the warehouse PASS",
  );
  const arrival = await incomingNotices();
  assert.equal(
    (await keeperProfile()).find((e) => e.caseId === prepared.id)?.kind,
    "INCOMING",
  );
  assert.equal(arrival.length, 1);
  assert.equal(arrival[0]?.kind, "INCOMING");
  assert.equal(arrival[0]?.context?.quantity, "30");
  assert.equal(arrival[0]?.context?.document, prepare.document);
  assert.ok(receivingMove.warehouseIds.length > 0);
  assert.deepEqual((await journal()).warehouseIds, []);
  assert.equal(receivingMove.individual, false);
  assert.match(receivingMove.createdDay, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((await journal()).isolation.length, 0);
  const accept = { ...action("ACCEPT", 2), quantity: "25" };
  await assert.rejects(transfer(accept), { status: 403 });
  const acceptRace = await Promise.allSettled([
    transfer(accept, wh),
    transfer({ ...accept, ...key() }, wh),
  ]);
  assert.equal(acceptRace.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await journal()).remaining, "5");
  const afterReceipt = await incomingNotices();
  assert.equal(afterReceipt.length, 1);
  assert.equal(afterReceipt[0]?.context?.quantity, "5");
  assert.equal(afterReceipt[0]?.context?.total, "30");
  assert.notEqual(afterReceipt[0]?.version, arrival[0]?.version);
  await assert.rejects(
    transfer(
      { ...action("ISOLATE", 3), quantity: "5", quarantineId: extra },
      wh,
    ),
    { status: 422 },
  );
  const isolate = { ...action("ISOLATE", 3), quantity: "5", quarantineId: bad };
  await transfer(isolate, wh);
  assert.deepEqual(await incomingNotices(), []);
  assert.deepEqual(await amounts(), [
    ["5", "0"],
    ["0", "0"],
    ["25", "0"],
    ["5", "0"],
  ]);
  assert.equal((await journal()).remaining, "0");
  assert.equal((await journal()).damaged, "5");
  assert.equal((await journal()).events.length, 3);
  const completed = await journal();
  assert.deepEqual(
    [completed.received, completed.damaged, completed.remaining],
    ["25", "5", "0"],
  );
  assert.deepEqual(
    completed.events.map((e) => e.kind),
    ["SHIP", "ACCEPT", "ISOLATE"],
  );
  assert.ok(
    completed.events.every((e) =>
      /^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}$/.test(e.at),
    ),
  );
  assert.equal(completed.canReceive, false);
  await assert.rejects(db.$executeRaw`DELETE FROM custody_step`, /42501/);
  console.log(
    "OPS-15 AT-25/26/30: return 30 = 25 accepted + 5 quarantined, race and journal PASS",
  );
  // Snapshot of a second crew's custody, with a separate authenticated leader.
  const crew2 = randomUUID(),
    place2 = randomUUID();
  await owner.$executeRaw`INSERT INTO project_brigade(tenant_id,id,label,leader_id) VALUES(${tenantId}::uuid,${crew2}::uuid,'Direct QA',${otherLeader.membershipId}::uuid)`;
  await changeAssignment(db, dir, {
    ...grant,
    ...key(),
    kind: "crew",
    role: "BRG",
    resourceId: crew2,
    membershipId: otherLeader.membershipId,
  });
  await owner.$executeRaw`INSERT INTO stock_location(tenant_id,id,warehouse_id,project_id,brigade_id,name,kind,holder_id) VALUES(${tenantId}::uuid,${place2}::uuid,${destination.warehouseId}::uuid,${projectId}::uuid,${crew2}::uuid,'Direct QA','BRIGADE',${otherLeader.membershipId}::uuid)`;
  const siteTransit = (
    await storage({
      kind: "LOCATION",
      type: "TRANSIT",
      warehouseId: destination.warehouseId,
      name: "Direct QA transit",
      brigadeId: null,
    })
  ).id;
  const direct = {
    ...prepare,
    ...key(),
    targetId: place2,
    transitId: siteTransit,
    quantity: "4",
    expectedVersion: 4,
    document: "DIRECT-303",
  };
  const peer = (await sourceChoices()).find(
    (x) => x.materialId === returnedMaterial,
  );
  assert.ok(peer?.targets.some((x) => x.id === place2));
  assert.equal(
    (await sourceChoices()).some((x) => x.locationId === place2),
    false,
  );
  const directId = (await transfer(direct)).id;
  const step = (moveId: string, kind: string, version: number) => ({
    ...action(kind, version),
    moveId,
  });
  await assert.rejects(transfer(step(directId, "SHIP", 1)), { status: 403 });
  await assert.rejects(transfer(step(directId, "AUTHORIZE", 1), dir), {
    status: 403,
  });
  await transfer(step(directId, "AUTHORIZE", 1), eng);
  await transfer(step(directId, "SHIP", 2));
  await transfer(
    { ...step(directId, "ACCEPT", 3), quantity: "4" },
    otherLeader,
  );
  assert.deepEqual(
    (await amounts()).map((x) => x[0]),
    ["1", "0", "25", "5"],
  );
  const secondBalance = (
    await readStorage(db, dir, { tenantId })
  ).balances.find(
    (x) => x.locationId === place2 && x.materialId === returnedMaterial,
  );
  assert.equal(secondBalance?.physical, "4");
  const reverse = await transfer(
    {
      ...direct,
      ...key(),
      fromId: place2,
      targetId: destination.id,
      document: "DIRECT-304",
      expectedVersion: 1,
    },
    otherLeader,
  );
  await transfer(step(reverse.id, "VOID", 1), otherLeader);
  assert.equal(
    (await readStorage(db, dir, { tenantId })).balances.find(
      (x) => x.locationId === place2 && x.materialId === returnedMaterial,
    )?.available,
    "4",
  );
  console.log(
    "AT-25 direct transfer via transit, ENG decision, different sender and receiver, cancellation before shipment PASS",
  );

  const origin = randomUUID();
  await owner.$executeRaw`INSERT INTO project(tenant_id,id,name,status,version) VALUES(${tenantId}::uuid,${origin}::uuid,'Supply origin','ACTIVE',1)`;
  const senderWarehouse = (
    await storage({
      kind: "WAREHOUSE",
      name: "Supply origin",
      projectId: origin,
    })
  ).id;
  const sourcePlace = async (type: string) =>
    (
      await storage({
        kind: "LOCATION",
        type,
        warehouseId: senderWarehouse,
        name: type,
        brigadeId: null,
      })
    ).id;
  const zone = await sourcePlace("ZONE"),
    road = await sourcePlace("TRANSIT");
  await changeAssignment(db, dir, {
    ...grant,
    ...key(),
    resourceId: senderWarehouse,
  });
  const initialCross = {
    ...opening,
    ...key(),
    sourceId: randomUUID(),
    lines: [
      { ...opening.lines[0], lineId: randomUUID(), quantity: "2", to: zone },
    ],
  };
  await postInventory(db, wh, initialCross, async () => initialCross);
  const cross = {
    ...prepare,
    ...key(),
    fromId: zone,
    targetId: destination.id,
    transitId: road,
    materialId,
    quantity: "1",
    document: "CROSS-305",
    lineId: crossLine,
  };
  await assert.rejects(transfer({ ...cross, lineId: null }, wh), {
    status: 422,
  });
  await assert.rejects(transfer({ ...cross, lineId: other }, wh), {
    status: 409,
  });
  await assert.rejects(transfer({ ...cross, lineId }, wh), { status: 409 });
  const crossId = (await transfer(cross, wh)).id;
  assert.equal(
    (await readTransfers(db, dir, { tenantId })).movements.find(
      (x) => x.id === crossId,
    )?.shortage,
    "1",
  );
  assert.equal(
    (await readTransfers(db, dir, { tenantId })).movements.find(
      (x) => x.id === crossId,
    )?.canApprove,
    true,
  );
  await assert.rejects(transfer(step(crossId, "AUTHORIZE", 1), eng), {
    status: 403,
  });
  await transfer(step(crossId, "AUTHORIZE", 1), dir);
  const outgoing = async () =>
    (await keeperInbox(senderWarehouse)).filter((n) => n.caseId === crossId);
  assert.deepEqual(await outgoing(), []);
  await transfer(step(crossId, "SHIP", 2), wh);
  const dispatched = await outgoing();
  assert.equal(
    (await keeperProfile(senderWarehouse)).find((e) => e.caseId === crossId)
      ?.kind,
    "OUTGOING",
  );
  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0]?.kind, "OUTGOING");
  assert.equal(dispatched[0]?.context?.document, cross.document);
  assert.equal(dispatched[0]?.context?.quantity, "1");
  await transfer({ ...step(crossId, "ACCEPT", 3), quantity: "1" });
  assert.deepEqual(await outgoing(), []);
  console.log(
    "ROLE-NOTIFICATIONS-17 shipped only, incoming 30 to 5, isolation, outgoing closed on acceptance PASS",
  );
  assert.equal((await current()).physical, "286");
  const [fulfilled] = await db.$queryRaw<
    { received: string }[]
  >`SELECT received::text FROM supply_balance WHERE tenant_id=${tenantId}::uuid AND id=${crossLine}::uuid`;
  assert.equal(fulfilled?.received, "1");
  const back = (
    await transfer({
      ...prepare,
      ...key(),
      materialId,
      quantity: "1",
      document: "RETURN-306",
      expectedVersion: (await current()).version,
    })
  ).id;
  await transfer(step(back, "SHIP", 1));
  await transfer({ ...step(back, "ACCEPT", 2), quantity: "1" }, wh);
  assert.equal((await current()).physical, "285");
  console.log(
    "OPS-15 cross-project approved demand, director approval, supply progress and return without reopening demand PASS",
  );
  const positionAt = async (location: string) => {
    const [row] = await db.$queryRaw<
      { physical: string; held: string; version: number }[]
    >`SELECT physical::text,held::text,version FROM inventory_balance WHERE tenant_id=${tenantId}::uuid AND location_id=${location}::uuid AND material_id=${materialId}::uuid`;
    assert.ok(row);
    return row;
  };
  const reportCase = async (category: string) => ({
    ...key(),
    kind: "REPORT_CASE",
    category,
    locationId: extra,
    materialId,
    quantity: "2",
    assetId: null,
    expectedVersion: (await positionAt(extra)).version,
    reason: "QA",
    document: randomUUID(),
    evidence: "Count sheet",
  });
  const caseStep = (caseId: string, kind: string, expectedVersion: number) => ({
    ...key(),
    kind,
    caseId,
    expectedVersion,
    document: randomUUID(),
    reason: "QA",
    confirmed: true,
  });
  const investigate = (
    caseId: string,
    resolution: string,
    targetId: string | null = null,
    originalId: string | null = null,
  ) => ({
    ...caseStep(caseId, "INVESTIGATE", 1),
    resolution,
    evidence: "QA inspection",
    targetId,
    originalId,
  });
  const decisionCase = (caseId: string) => ({
    ...caseStep(caseId, "DECIDE_CASE", 2),
    approve: true,
  });
  const caseView = async (id: string) =>
    (await readTransfers(db, dir, { tenantId })).cases.find((x) => x.id === id);
  {
    const spot = await storage({
      kind: "LOCATION",
      warehouseId: destination.warehouseId,
      type: "TEMP",
      name: "Review QA",
      brigadeId: null,
    });
    const incident = await transfer(
      {
        ...(await reportCase("SURPLUS")),
        locationId: spot.id,
        expectedVersion: 0,
      },
      dir,
    );
    const data = await caseView(incident.id);
    assert.ok(data?.reviewers.some((x) => x.id === eng.membershipId));
    const assign = {
      ...caseStep(incident.id, "ASSIGN_REVIEWER", 1),
      reviewerId: eng.membershipId,
    };
    await assert.rejects(
      transfer({ ...assign, reviewerId: wh.membershipId }, dir),
      { status: 403 },
    );
    await assert.rejects(transfer(assign, eng), { status: 403 });
    await assert.rejects(
      transfer({ ...assign, reviewerId: randomUUID() }, dir),
      { status: 403 },
    );
    await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_assignment_fail CHECK(false) NOT VALID`;
    try {
      await assert.rejects(transfer(assign, dir));
    } finally {
      await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_assignment_fail`;
    }
    assert.equal((await caseView(incident.id))?.version, 1);
    const [receipt, replay] = await Promise.all([
      transfer(assign, dir),
      transfer(assign, dir),
    ]);
    assert.deepEqual(receipt, replay);
    await assert.rejects(
      transfer({ ...assign, reason: "Conflicting assignment" }, dir),
      { status: 409 },
    );
    assert.deepEqual(await transfer(assign, dir), receipt);
    assert.equal(receipt.version, 2);
    await assert.rejects(transfer({ ...assign, ...key() }, dir), {
      status: 409,
    });
    const investigateAssigned = {
      ...investigate(incident.id, "ADJUST"),
      expectedVersion: 2,
    };
    await assert.rejects(transfer(investigateAssigned, dir), { status: 403 });
    await transfer(investigateAssigned, eng);
    await assert.rejects(
      transfer({ ...decisionCase(incident.id), expectedVersion: 3 }, dir),
      { status: 403 },
    );
    console.log("OPS-17 reviewer scope, replay, version and independence PASS");
  }
  const checkStock = async (physical: string, held: string) => {
    const p = await positionAt(extra);
    assert.deepEqual([p.physical, p.held], [physical, held]);
  };
  await checkStock("16", "0");
  const report = await reportCase("SHORTAGE");
  await assert.rejects(transfer(report, brg), { status: 403 });
  await assert.rejects(transfer({ ...report, tenantId: foreign }, wh), {
    status: 403,
  });
  const opened = await transfer(report, wh);
  assert.deepEqual(await transfer(report, wh), opened);
  await checkStock("16", "2");
  await transfer(investigate(opened.id, "WRITE_OFF"), wh);
  assert.equal((await caseView(opened.id))?.stage, "ESCALATED");
  await assert.rejects(transfer(decisionCase(opened.id), wh), { status: 403 });
  await assert.rejects(transfer(caseStep(opened.id, "POST_CASE", 2), wh), {
    status: 409,
  });
  await transfer({ ...decisionCase(opened.id), approve: false }, dir);
  await transfer(
    { ...investigate(opened.id, "FOUND"), expectedVersion: 3 },
    wh,
  );
  await transfer({ ...decisionCase(opened.id), expectedVersion: 4 }, dir);
  await checkStock("16", "2");
  const replayCase = caseStep(opened.id, "POST_CASE", 5);
  await transfer(replayCase, wh);
  await checkStock("16", "0");
  assert.equal((await caseView(opened.id))?.history.at(-1)?.factId, null);
  await transfer(caseStep(opened.id, "CLOSE_CASE", 6), wh);
  assert.equal((await caseView(opened.id))?.stage, "CLOSED");
  console.log(
    "OPS-17 AT-27/28 rejected own shortage, return for investigation, found without receipt PASS",
  );
  const settle = async (
    category: string,
    resolution: string,
    target: string | null = null,
    original: string | null = null,
  ) => {
    const { id } = await transfer(await reportCase(category), wh);
    await transfer(investigate(id, resolution, target, original), wh);
    const before = await positionAt(extra);
    assert.ok((await caseView(id))?.canApprove);
    await transfer(decisionCase(id), dir);
    assert.deepEqual(await positionAt(extra), before);
    const cmd = caseStep(id, "POST_CASE", 3);
    if (resolution === "REVERSE") {
      await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_stock_case_fail CHECK(false) NOT VALID`;
      try {
        await assert.rejects(transfer(cmd, wh));
      } finally {
        await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_stock_case_fail`;
      }
      assert.deepEqual(await positionAt(extra), before);
    }
    const race = await Promise.allSettled([
      transfer(cmd, wh),
      transfer({ ...cmd, ...key() }, wh),
    ]);
    assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
    if (race[0]?.status === "fulfilled")
      assert.deepEqual(await transfer(cmd, wh), race[0].value);
    assert.equal((await caseView(id))?.stage, "RESOLVED");
    await transfer(caseStep(id, "CLOSE_CASE", 4), wh);
  };
  const zoneFound = locationId;
  const zoneBefore = (await positionAt(zoneFound)).physical;
  await settle("SHORTAGE", "RELOCATE", zoneFound);
  await checkStock("14", "0");
  assert.equal(
    BigInt((await positionAt(zoneFound)).physical),
    BigInt(zoneBefore) + 2n,
  );
  await settle("SURPLUS", "ADJUST");
  await checkStock("16", "0");
  const [original] = await db.$queryRaw<
    { id: string }[]
  >`SELECT fact_id AS id FROM supply_external WHERE tenant_id=${tenantId}::uuid AND id=${ext.id}::uuid`;
  assert.ok(original);
  await settle("DOCUMENT", "REVERSE", null, original.id);
  await receiving.verify(tracked, "13", "77.5", "2");
  await checkStock("14", "0");
  await settle("SHORTAGE", "WRITE_OFF");
  await checkStock("12", "0");
  await settle("DAMAGE", "QUARANTINE", bad);
  await checkStock("10", "0");
  const recount = await transfer(await reportCase("SURPLUS"), wh);
  await assert.rejects(transfer(await reportCase("SURPLUS"), wh), {
    status: 409,
  });
  await transfer(investigate(recount.id, "ADJUST"), wh);
  await transfer(decisionCase(recount.id), dir);
  await transfer(
    {
      ...incoming,
      ...key(),
      quantity: "1",
      expectedVersion: (await positionAt(extra)).version,
      document: "EXT-recount",
    },
    wh,
  );
  await assert.rejects(transfer(caseStep(recount.id, "POST_CASE", 3), wh), {
    status: 409,
  });
  await transfer(
    { ...decisionCase(recount.id), approve: false, expectedVersion: 3 },
    dir,
  );
  await transfer(
    { ...investigate(recount.id, "DISMISS"), expectedVersion: 4 },
    wh,
  );
  await transfer({ ...decisionCase(recount.id), expectedVersion: 5 }, dir);
  await transfer(caseStep(recount.id, "POST_CASE", 6), wh);
  await transfer(caseStep(recount.id, "CLOSE_CASE", 7), wh);
  await checkStock("11", "0");
  console.log(
    "OPS-17 duplicate surplus blocked, changed stock invalidates count, returned and reconciled without duplicate receipt PASS",
  );
  const photoId = randomUUID();
  const readPhoto = (user: Member, id: string, file = photoId) =>
    downloadAttachment(
      db,
      resolveAttachmentParent,
      user,
      tenantId,
      { kind: "stockCase", id },
      file,
    );
  let photoCase: string;
  {
    const source = await positionAt(extra),
      isolated = await positionAt(bad);
    const doc = {
      ...(await reportCase("DAMAGE")),
      isolation: { locationId: bad, confirmed: true },
    };
    await assert.rejects(transfer(doc, dir), { status: 403 });
    await assert.rejects(
      transfer({ ...doc, ...key(), category: "SHORTAGE" }, wh),
      { status: 422 },
    );
    await assert.rejects(
      transfer(
        { ...doc, ...key(), isolation: { locationId, confirmed: true } },
        wh,
      ),
      { status: 422 },
    );
    await assert.rejects(transfer({ ...doc, ...key(), quantity: "12" }, wh));
    await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_isolation_fail CHECK(false) NOT VALID`;
    try {
      await assert.rejects(transfer(doc, wh));
    } finally {
      await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_isolation_fail`;
    }
    assert.deepEqual(await positionAt(extra), source);
    assert.deepEqual(await positionAt(bad), isolated);
    const act = await transfer(doc, wh);
    assert.deepEqual(await transfer(doc, wh), act);
    await assert.rejects(transfer({ ...doc, ...key() }, wh), { status: 409 });
    const after = await positionAt(bad);
    await checkStock("9", "0");
    assert.equal(BigInt(after.physical), BigInt(isolated.physical) + 2n);
    assert.equal(BigInt(after.held), BigInt(isolated.held) + 2n);
    const overview = await readTransfers(db, wh, {
      tenantId,
      viewRole: "WH",
      routing: true,
    });
    const rec = overview.cases.find((c) => c.id === act.id);
    assert.ok(rec?.source && rec.inQuarantine && rec.canAttach);
    assert.deepEqual(rec.attachments, []);
    assert.ok(!(await caseView(act.id))?.canAttach);
    assert.ok(
      overview.stockOptions?.some(
        (p) => p.locationId === extra && p.isolation.some((x) => x.id === bad),
      ),
    );
    const attached = await db.$queryRaw<
      unknown[]
    >`SELECT 1 FROM attachment_parent WHERE tenant_id=${tenantId}::uuid AND kind='stockCase' AND id=${act.id}::uuid`;
    assert.equal(attached.length, 1);
    // Seed both scanner verdicts here. The HTTPS suite exercises the scanner and upload path.
    photoCase = act.id;
    const blockedId = randomUUID();
    for (const [id, verdict] of [
      [photoId, "clean"],
      [blockedId, "infected"],
    ] as const) {
      await owner.$executeRaw`INSERT INTO private_attachment(tenant_id,id,actor_id,parent_kind,parent_id,media_type,content,digest,scan_result)
        VALUES(${tenantId}::uuid,${id}::uuid,${wh.actorId}::uuid,'stockCase',${act.id}::uuid,'image/png','proof'::bytea,sha256('proof'::bytea),${verdict})`;
    }
    assert.deepEqual((await caseView(act.id))?.attachments, [
      { id: photoId, mediaType: "image/png" },
    ]);
    assert.equal((await readPhoto(wh, act.id)).media_type, "image/png");
    await assert.rejects(readPhoto(wh, recount.id), { status: 404 });
    await assert.rejects(readPhoto(dir, act.id, blockedId), { status: 404 });
    await assert.rejects(readPhoto(brg, act.id), { status: 404 });
    await transfer(investigate(act.id, "RELOCATE", extra), wh);
    assert.equal(
      await db.$transaction((tx) =>
        resolveAttachmentParent(
          tx,
          wh,
          tenantId,
          { kind: "stockCase", id: act.id },
          "upload",
        ),
      ),
      null,
    );
    await assert.rejects(transfer(decisionCase(act.id), wh), { status: 403 });
    await transfer(decisionCase(act.id), dir);
    assert.deepEqual(await positionAt(bad), after);
    await transfer(caseStep(act.id, "POST_CASE", 3), wh);
    await transfer(caseStep(act.id, "CLOSE_CASE", 4), wh);
    await checkStock("11", "0");
    assert.equal((await positionAt(bad)).physical, isolated.physical);
    assert.equal((await positionAt(bad)).held, isolated.held);
    const loss = await transfer(
      {
        ...(await reportCase("DAMAGE")),
        locationId: bad,
        quantity: "1",
        expectedVersion: (await positionAt(bad)).version,
      },
      wh,
    );
    await transfer(investigate(loss.id, "WRITE_OFF"), wh);
    assert.equal((await caseView(loss.id))?.stage, "ESCALATED");
    await assert.rejects(transfer(decisionCase(loss.id), wh), { status: 403 });
    await transfer(decisionCase(loss.id), dir);
    assert.equal((await positionAt(bad)).physical, isolated.physical);
    await transfer(caseStep(loss.id, "POST_CASE", 3), wh);
    assert.equal(
      BigInt((await positionAt(bad)).physical),
      BigInt(isolated.physical) - 1n,
    );
    await transfer(caseStep(loss.id, "CLOSE_CASE", 4), wh);
    console.log(
      "ROLE-QUARANTINE-13 scoped isolation, rollback, replay, independent release and loss PASS",
    );
  }
  await assert.rejects(db.$executeRaw`DELETE FROM stock_case_event`, /42501/);
  console.log(
    "OPS-17 AT-26/29/38/39 quarantine, linked correction, race, rollback, relocation, confirmed surplus and loss PASS",
  );
  for (const individual of [true, false]) {
    const equipmentId = (
      await catalog({
        kind: "CREATE",
        unitId,
        categoryId,
        name: individual ? "QA Hammer" : "QA props",
        usageType: "RETURNABLE",
        trackingMode: individual ? "INDIVIDUAL" : "QUANTITY",
      })
    ).id;
    const assetId = individual ? randomUUID() : null;
    const quantity = individual ? "1" : "6";
    const intake = {
      ...incoming,
      ...key(),
      locationId,
      materialId: equipmentId,
      quantity,
      assetId,
      expectedVersion: 0,
      document: randomUUID(),
      ...(individual
        ? { inventoryNumber: "Drill-101", kit: "Case and cable" }
        : {}),
    };
    await assert.rejects(transfer(intake, dir), { status: 403 });
    if (individual)
      await assert.rejects(
        transfer({ ...intake, inventoryNumber: undefined }, wh),
        { status: 422 },
      );
    else
      await assert.rejects(transfer({ ...intake, inventoryNumber: "QA" }, wh), {
        status: 422,
      });
    const receivedTool = await transfer(intake, wh);
    assert.deepEqual(await transfer(intake, wh), receivedTool);
    if (individual) {
      await assert.rejects(
        transfer(
          {
            ...intake,
            ...key(),
            assetId: randomUUID(),
            document: randomUUID(),
            inventoryNumber: " DRILL-101 ",
          },
          wh,
        ),
        { status: 409 },
      );
    }
    const needTool = (
      await writeNorms(db, dir, {
        ...key(),
        projectId,
        lineId: work,
        planRevision: 1,
        materialId: equipmentId,
        kind: "MANUAL",
        quantity,
        reason: "QA",
      })
    ).id;
    const supplyId = await submit(quantity, needTool);
    const toolReservation = await post({
      ...reserve(0, quantity),
      lineId: supplyId,
      assetId,
    });
    const outbound = {
      ...send(toolReservation.holdId, toolReservation.version, quantity),
      lineId: supplyId,
    };
    await assert.rejects(transfer(outbound, wh), { status: 422 });
    await assert.rejects(
      transfer({ ...outbound, returnDue: "2000-01-01" }, wh),
      { status: 422 },
    );
    const dispatchTool = { ...outbound, returnDue: "2099-12-31" };
    if (individual) {
      const check = {
        locationId,
        assetId,
        document: randomUUID(),
        reason: "QA",
        confirmed: true,
      };
      await transfer(
        {
          ...check,
          ...key(),
          kind: "SCHEDULE_INSPECTION",
          expectedVersion: 0,
          due: "2000-01-01",
          inspectorId: wh.membershipId,
          qualification: "QA certificate",
        },
        dir,
      );
      await assert.rejects(transfer({ ...dispatchTool, ...key() }, wh), {
        status: 409,
      });
      await transfer(
        {
          ...check,
          ...key(),
          kind: "INSPECT_ASSET",
          expectedVersion: 1,
          passed: true,
          nextDue: "2099-12-31",
        },
        wh,
      );
      console.log(
        "OPS-18 AT-33 overdue blocks dispatch after reservation PASS",
      );
    }
    const results = await Promise.allSettled([
      transfer(dispatchTool, wh),
      transfer({ ...dispatchTool, ...key() }, wh),
    ]);
    const fulfilledTools = results.filter((r) => r.status === "fulfilled");
    assert.equal(fulfilledTools.length, 1);
    const shippedTool = fulfilledTools[0]?.value;
    assert.ok(shippedTool);
    const registry = async () => await readTransfers(db, dir, { tenantId });
    const positions = async () =>
      (await registry()).equipment.filter((x) => x.materialId === equipmentId);
    assert.deepEqual(
      (await positions()).map((x) => x.kind),
      ["TRANSIT"],
    );
    const take = { ...good(0, quantity), dispatchId: shippedTool.id };
    await transfer(take);
    const loan = async () => {
      const value = (await registry()).loans.find(
        (x) => x.materialId === equipmentId,
      );
      assert.ok(value);
      return value;
    };
    const toolSource = (await sourceChoices()).find(
      (x) =>
        x.materialId === equipmentId &&
        x.assetId === assetId &&
        x.locationId === destination.id,
    );
    assert.ok(toolSource?.targets.some((x) => x.id === extra && !x.brigade));
    const issuedTool = await loan();
    assert.equal(issuedTool.remaining, quantity);
    assert.equal(issuedTool.due, "2099-12-31");
    assert.equal(issuedTool.number, individual ? "DRILL-101" : null);
    assert.equal(issuedTool.overdue, false);
    const extend = {
      ...key(),
      kind: "EXTEND_LOAN",
      loanId: issuedTool.id,
      returnDue: "2100-01-15",
      confirmed: true,
      reason: "QA",
      document: randomUUID(),
      expectedVersion: issuedTool.version,
    };
    await assert.rejects(transfer(extend), { status: 403 });
    await assert.rejects(transfer(extend, dir), { status: 403 });
    await assert.rejects(
      transfer({ ...extend, returnDue: issuedTool.due }, eng),
      { status: 422 },
    );
    if (individual) {
      const early = {
        ...extend,
        ...key(),
        kind: "REQUEST_RETURN",
        returnDue: "2099-12-25",
        document: issuedTool.document,
      };
      await assert.rejects(transfer(early), { status: 403 });
      await assert.rejects(transfer(early, dir), { status: 403 });
      await assert.rejects(
        transfer({ ...early, returnDue: issuedTool.due }, wh),
        { status: 422 },
      );
      await assert.rejects(transfer({ ...early, document: "unrelated" }, wh), {
        status: 422,
      });
      const receipt = await transfer(early, wh);
      assert.deepEqual(await transfer(early, wh), receipt);
      await verifyReturnAudit(
        "REQUEST_RETURN",
        issuedTool.id,
        early.document,
        early.reason,
      );
      await assert.rejects(transfer({ ...early, ...key() }, wh), {
        status: 409,
      });
      const shown = (
        await readTransfers(db, brg, { tenantId, viewRole: "BRG" })
      ).loans.find((l) => l.id === issuedTool.id);
      assert.equal(shown?.earlyReturns.length, 1);
      assert.equal(shown?.earlyReturns[0]?.requested, early.returnDue);
      assert.equal(shown?.earlyReturns[0]?.current, true);
      assert.equal(shown?.due, issuedTool.due);
      assert.equal(shown?.version, issuedTool.version);
      assert.equal(shown?.remaining, quantity);
      const messages = async (actor: Member) => {
        const data = await delivery(db, actor, { tenantId, action: "INBOX" });
        assert.equal(data.action, "INBOX");
        return data.items.filter(
          (x) => x.kind === "RETURN_REQUEST" && x.caseId === receipt.id,
        );
      };
      const [notice] = await messages(brg);
      assert.ok(notice && !notice.read);
      assert.equal((await messages(otherLeader)).length, 0);
      await delivery(db, brg, {
        ...key(),
        action: "READ",
        caseId: receipt.id,
        kind: notice.kind,
        version: notice.version,
        overdue: notice.overdue,
      });
      assert.equal((await messages(brg))[0]?.read, true);
    }
    const ask = { ...extend, ...key(), kind: "REQUEST_EXTENSION" };
    await assert.rejects(transfer(ask, wh), { status: 403 });
    await assert.rejects(transfer(ask, otherLeader), { status: 403 });
    await assert.rejects(transfer({ ...ask, returnDue: issuedTool.due }), {
      status: 422,
    });
    const previewLoan = async () =>
      (
        await readPowers(db, eng, {
          tenantId,
          projectId,
          document: "extendReturn",
          documentId: issuedTool.id,
        })
      ).documents[0];
    assert.equal((await previewLoan())?.status, "READY");
    const proposed = await transfer(ask);
    assert.equal((await previewLoan())?.status, "PENDING");
    assert.deepEqual(await transfer(ask), proposed);
    assert.equal((await loan()).due, issuedTool.due);
    assert.equal((await loan()).requests[0]?.status, "PENDING");
    assert.equal((await loan()).requests[0]?.canDecide, false);
    assert.equal(
      (await readTransfers(db, eng, { tenantId, viewRole: "ENG" })).loans.find(
        (x) => x.id === issuedTool.id,
      )?.requests[0]?.canDecide,
      true,
    );
    assert.ok(
      !(
        await readTransfers(db, otherLeader, { tenantId, viewRole: "BRG" })
      ).loans.some((x) => x.id === issuedTool.id),
    );
    await assert.rejects(transfer({ ...ask, reason: "different" }), {
      status: 409,
    });
    await assert.rejects(transfer({ ...ask, ...key() }), { status: 409 });
    await assert.rejects(transfer(extend, eng), { status: 409 });
    const reject = {
      ...key(),
      kind: "REJECT_EXTENSION",
      requestId: proposed.id,
      loanId: issuedTool.id,
      expectedVersion: issuedTool.version,
      confirmed: true,
      document: issuedTool.document,
      reason: "Next crew needs it",
    };
    await assert.rejects(transfer(reject), { status: 403 });
    await assert.rejects(transfer(reject, dir), { status: 403 });
    const rejected = await transfer(reject, eng);
    assert.deepEqual(await transfer(reject, eng), rejected);
    assert.equal((await loan()).requests[0]?.decisionReason, reject.reason);
    assert.equal((await loan()).requests[0]?.status, "REJECTED");
    assert.equal((await loan()).due, issuedTool.due);
    assert.equal((await loan()).extensions.length, 0);
    const extended = await transfer(extend, eng);
    assert.deepEqual(await transfer(extend, eng), extended);
    await assert.rejects(transfer({ ...extend, ...key() }, eng), {
      status: 409,
    });
    const changed = await loan();
    assert.equal(changed.due, extend.returnDue);
    assert.equal(changed.originalDue, issuedTool.due);
    if (individual) assert.equal(changed.earlyReturns[0]?.current, false);
    assert.equal(changed.extensions.length, 1);
    const askAgain = {
      ...ask,
      ...key(),
      expectedVersion: extended.version,
      returnDue: "2100-01-20",
    };
    const next = await transfer(askAgain);
    const approve = {
      ...reject,
      ...key(),
      kind: "APPROVE_EXTENSION",
      reason: "Site work",
      expectedVersion: extended.version,
      requestId: next.id,
    };
    await assert.rejects(
      transfer({ ...approve, requestId: proposed.id }, eng),
      { status: 409 },
    );
    const decisions = await Promise.allSettled([
      transfer(approve, eng),
      transfer({ ...approve, ...key() }, eng),
    ]);
    assert.equal(decisions.filter((r) => r.status === "fulfilled").length, 1);
    const approved = await loan();
    assert.equal(approved.due, askAgain.returnDue);
    assert.equal(approved.requests[0]?.status, "APPROVED");
    assert.equal(approved.requests[0]?.currentDue, extend.returnDue);
    assert.equal(approved.extensions.length, 2);
    assert.deepEqual(await transfer(askAgain), next);
    const beforeReturn = await transfer({
      ...askAgain,
      ...key(),
      expectedVersion: approved.version,
      returnDue: "2100-01-25",
    });
    const registryReport = await readReports(db, dir, {
      tenantId,
      report: "R06",
      materialId: equipmentId,
    });
    assert.equal(registryReport.rows[0]?.date, approved.due);
    assert.equal(registryReport.rows[0]?.returnOverdue, false);
    assert.ok("inspectionDue" in registryReport.rows[0]);
    console.log(
      "ROLE-REPORTS-16 R06 independent inspection and return fields PASS",
    );
    assert.equal(
      registryReport.rows[0]?.measures.find((m) => m.key === "loan")?.value,
      quantity,
    );
    console.log("OPS-20 R05/R06 reconciled counts and loan term PASS");
    assert.equal((await positions()).length, 1);
    const [issuedPosition] = await positions();
    assert.ok(issuedPosition);
    assert.equal(issuedPosition.locationId, destination.id);
    await assert.rejects(
      db.$transaction((tx) =>
        recordInventory(
          tx,
          brg,
          inventoryDocument.parse({
            ...stockDoc,
            ...key(),
            sourceId: randomUUID(),
            lines: [
              {
                kind: "CONSUMPTION",
                materialId: equipmentId,
                assetId,
                unitId,
                quantity,
                from: destination.id,
                to: null,
                fromVersion: issuedPosition.version,
                toVersion: 0,
                lineId: randomUUID(),
              },
            ],
          }),
          randomUUID(),
        ),
      ),
      { status: 422 },
    );
    const backTool = {
      ...prepare,
      ...key(),
      materialId: equipmentId,
      assetId,
      quantity,
      document: randomUUID(),
      expectedVersion: issuedPosition.version,
    };
    await assert.rejects(transfer(backTool), { status: 422 });
    await assert.rejects(transfer({ ...backTool, loanId: randomUUID() }), {
      status: 409,
    });
    const draftReturn = await transfer({
      ...backTool,
      ...key(),
      loanId: issuedTool.id,
      document: randomUUID(),
    });
    assert.equal((await loan()).returning, quantity);
    assert.equal((await loan()).requests[0]?.status, "SUPERSEDED");
    const tooLate = {
      ...approve,
      ...key(),
      requestId: beforeReturn.id,
      expectedVersion: approved.version,
    };
    await assert.rejects(transfer(tooLate, eng), { status: 409 });
    await transfer(step(draftReturn.id, "VOID", 1));
    await assert.rejects(transfer(tooLate, eng), { status: 409 });
    assert.equal((await loan()).due, approved.due);
    assert.equal((await loan()).returning, "0");
    assert.equal((await loan()).remaining, quantity);
    const returning = await transfer({
      ...backTool,
      expectedVersion: (await positions())[0]?.version,
      loanId: issuedTool.id,
    });
    assert.equal((await loan()).returning, quantity);
    await assert.rejects(
      transfer(
        {
          ...extend,
          ...key(),
          returnDue: "2100-01-25",
          expectedVersion: approved.version,
        },
        eng,
      ),
      { status: 409 },
    );
    await transfer(step(returning.id, "SHIP", 1));
    assert.equal((await loan()).remaining, quantity);
    if (!individual) {
      await transfer({ ...step(returning.id, "ACCEPT", 2), quantity: "4" }, wh);
      assert.equal((await loan()).remaining, "2");
    }
    const acceptedBack = {
      ...step(returning.id, "ACCEPT", individual ? 2 : 3),
      quantity: individual ? "1" : "2",
    };
    const checked = {
      ...acceptedBack,
      check: { observed: " drill-101 ", kitComplete: true, revision: 2 },
    };
    const inspections = async () =>
      (await registry()).movements.find((m) => m.id === returning.id)?.checks;
    if (individual) {
      const wrong = {
        ...step(returning.id, "REPORT_MISMATCH", 2),
        issue: "NUMBER",
        revision: 0,
        observed: "DRILL-9",
      };
      await assert.rejects(transfer(wrong), { status: 403 });
      await assert.rejects(transfer(acceptedBack, wh), { status: 422 });
      await assert.rejects(
        transfer(
          {
            ...checked,
            check: { ...checked.check, revision: 0, observed: wrong.observed },
          },
          wh,
        ),
        { status: 422 },
      );
      await assert.rejects(transfer({ ...wrong, observed: "DRILL-101" }, wh), {
        status: 422,
      });
      const mismatch = await transfer(wrong, wh);
      assert.deepEqual(await transfer(wrong, wh), mismatch);
      await verifyReturnAudit(
        "REPORT_MISMATCH",
        returning.id,
        wrong.document,
        wrong.reason,
      );
      await assert.rejects(
        transfer({ ...checked, check: { ...checked.check, revision: 0 } }, wh),
        { status: 409 },
      );
      await transfer(
        {
          ...wrong,
          ...key(),
          observed: "DRILL-101",
          issue: "KIT",
          revision: 1,
        },
        wh,
      );
      assert.equal((await inspections())?.length, 2);
      assert.equal((await loan()).remaining, "1");
      assert.equal((await loan()).returning, "1");
      assert.equal((await positions())[0]?.kind, "TRANSIT");
    }
    const closing = individual ? checked : acceptedBack;
    const completed = await transfer(closing, wh);
    assert.deepEqual(await transfer(closing, wh), completed);
    if (individual) {
      console.log(
        "ROLE-EQUIPMENT-14 scoped request, inbox, term, mismatch, kit, replay and stale check PASS",
      );
      assert.equal(completed.version, 3);
      assert.deepEqual((await inspections())?.map((c) => c.outcome).sort(), [
        "ACCEPT",
        "KIT",
        "NUMBER",
      ]);
    }
    assert.equal((await loan()).remaining, "0");
    assert.equal((await loan()).returning, "0");
    assert.deepEqual(
      (await positions()).map((x) => [x.locationId, x.physical]),
      [[extra, quantity]],
    );
    assert.equal(
      (await readTransfers(db, otherLeader, { tenantId })).equipment.some(
        (x) => x.materialId === equipmentId,
      ),
      false,
    );
    if (!individual) {
      // WH 044–047. A grouped return can be inspected and released in smaller portions.
      const batch = async (place: string) => {
        const item = (
          await readTransfers(db, wh, {
            tenantId,
            viewRole: "WH",
            routing: true,
          })
        ).stockOptions?.find(
          (p) => p.materialId === equipmentId && p.locationId === place,
        );
        assert.ok(item);
        return item;
      };
      const inspectBatch = async (
        from: string,
        to: string,
        amount: string,
        resolution: "QUARANTINE" | "RELOCATE",
      ) => {
        const proposal = await transfer(
          {
            ...(await reportCase("DAMAGE")),
            materialId: equipmentId,
            locationId: from,
            quantity: amount,
            expectedVersion: (await batch(from)).version,
          },
          wh,
        );
        assert.equal((await batch(from)).held, amount);
        await transfer(investigate(proposal.id, resolution, to), wh);
        const held = await batch(from);
        await transfer(decisionCase(proposal.id), dir);
        assert.deepEqual(await batch(from), held);
        await transfer(caseStep(proposal.id, "POST_CASE", 3), wh);
        await transfer(caseStep(proposal.id, "CLOSE_CASE", 4), wh);
      };
      await inspectBatch(extra, bad, "5", "QUARANTINE");
      assert.equal((await batch(bad)).physical, "5");
      assert.equal((await batch(extra)).available, "1");
      await inspectBatch(bad, extra, "2", "RELOCATE");
      const remainder = await batch(bad);
      assert.equal(remainder.physical, "3");
      assert.equal(remainder.held, "0");
      assert.equal(remainder.available, "0");
      assert.deepEqual(remainder.targets, []);
      assert.equal((await batch(extra)).available, "3");
      console.log(
        "ROLE-QUARANTINE-13 grouped return 5 = 2 released + 3 blocked PASS",
      );
    } else {
      const servicePlace = await create("SERVICE");
      const tech = (kind: string, expectedVersion: number, place = extra) => ({
        ...key(),
        assetId,
        locationId: place,
        kind,
        expectedVersion: expectedVersion + 2,
        document: randomUUID(),
        reason: "QA",
        confirmed: true,
      });
      const schedule = {
        ...tech("SCHEDULE_INSPECTION", 0),
        inspectorId: wh.membershipId,
        qualification: "QA certificate",
        due: "2000-01-01",
      };
      await assert.rejects(transfer(schedule, wh), { status: 403 });
      await assert.rejects(
        transfer({ ...schedule, inspectorId: dir.membershipId }, dir),
        { status: 403 },
      );
      await transfer(schedule, dir);
      const position = async () => {
        const p = (await positions()).find((x) => x.assetId === assetId);
        assert.ok(p);
        return p;
      };
      assert.equal((await position()).inspectionOverdue, true);
      const attemptHold = async () => {
        const p = await position();
        return db.$transaction((tx) =>
          recordInventory(
            tx,
            wh,
            inventoryDocument.parse({
              ...stockDoc,
              ...key(),
              sourceId: randomUUID(),
              lines: [
                {
                  kind: "HOLD",
                  materialId: equipmentId,
                  assetId,
                  unitId,
                  quantity,
                  from: extra,
                  to: null,
                  fromVersion: p.version,
                  toVersion: 0,
                  lineId: randomUUID(),
                },
              ],
            }),
            randomUUID(),
          ),
        );
      };
      await assert.rejects(attemptHold(), { status: 409 });
      await assert.rejects(
        transfer(
          { ...schedule, ...key(), expectedVersion: 3, due: "2099-12-31" },
          dir,
        ),
        { status: 422 },
      );
      const inspect = (v: number, place: string, passed = true) => ({
        ...tech("INSPECT_ASSET", v, place),
        passed,
        nextDue: passed ? "2099-12-31" : null,
      });
      await transfer(inspect(1, extra), wh);
      assert.equal((await position()).blocked, false);
      const fault = tech("REPORT_FAULT", 2);
      const savedFault = await transfer(fault, wh);
      const safety = async (actor: Member) => {
        const data = await delivery(db, actor, { tenantId, action: "INBOX" });
        assert.equal(data.action, "INBOX");
        return data.items.filter(
          (x) => x.caseId === assetId && x.kind === "SAFETY",
        );
      };
      const [notice] = await safety(wh);
      assert.ok(notice?.urgent && !notice.read);
      await delivery(db, wh, {
        ...key(),
        action: "READ",
        kind: notice.kind,
        version: notice.version,
        overdue: notice.overdue,
        caseId: assetId,
      });
      assert.deepEqual(await safety(wh), [{ ...notice, read: true }]);
      assert.equal((await safety(dir))[0]?.read, false);
      assert.ok((await position()).blocked);
      const whView = await readTransfers(db, wh, {
        tenantId,
        viewRole: "WH",
        routing: true,
      });
      assert.equal(
        whView.equipment.find((x) => x.assetId === assetId)?.canService,
        true,
      );
      assert.equal(
        whView.stockOptions?.find((x) => x.assetId === assetId)?.available,
        "0",
      );
      assert.equal((await position()).canService, false);
      console.log(
        "OPS-21 live safety, independent read and continued block PASS",
      );

      assert.deepEqual(await transfer(fault, wh), savedFault);
      await assert.rejects(transfer({ ...fault, ...key() }, wh), {
        status: 409,
      });
      await assert.rejects(attemptHold(), { status: 409 });
      await assert.rejects(transfer(inspect(3, extra), wh), { status: 409 });
      const quarantine = { ...tech("QUARANTINE_ASSET", 3), targetId: bad };
      await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_maint_fail CHECK(false) NOT VALID`;
      try {
        await assert.rejects(transfer(quarantine, wh));
      } finally {
        await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_maint_fail`;
      }
      assert.equal((await position()).locationId, extra);
      await transfer(quarantine, wh);
      await transfer(
        { ...tech("SEND_SERVICE", 4, bad), targetId: servicePlace },
        wh,
      );
      assert.equal((await position()).kind, "SERVICE");
      await assert.rejects(transfer(inspect(5, servicePlace), wh), {
        status: 409,
      });
      await transfer(
        { ...tech("RETURN_SERVICE", 5, servicePlace), targetId: bad },
        wh,
      );
      const restore = (v: number) => ({
        ...tech("RESTORE_ASSET", v, bad),
        targetId: extra,
      });
      await assert.rejects(transfer(restore(6), wh), { status: 409 });
      await assert.rejects(transfer(inspect(6, bad), dir), { status: 403 });
      await transfer(inspect(6, bad, false), wh);
      await assert.rejects(transfer(restore(7), wh), { status: 409 });
      await transfer(inspect(7, bad), wh);
      await transfer(restore(8), wh);
      assert.equal((await position()).blocked, false);
      assert.equal((await position()).serviceHistory.length, 11);
      await transfer({ ...tech("QUARANTINE_ASSET", 9), targetId: bad }, wh);
      await assert.rejects(transfer(restore(10), wh), { status: 409 });
      const retired = await transfer(
        {
          ...(await reportCase("DAMAGE")),
          locationId: bad,
          materialId: equipmentId,
          assetId,
          quantity,
          expectedVersion: (await position()).version,
        },
        wh,
      );
      await transfer(investigate(retired.id, "WRITE_OFF"), wh);
      await assert.rejects(transfer(decisionCase(retired.id), wh), {
        status: 403,
      });
      await transfer(decisionCase(retired.id), dir);
      await transfer(caseStep(retired.id, "POST_CASE", 3), wh);
      await transfer(caseStep(retired.id, "CLOSE_CASE", 4), wh);
      assert.equal(
        (await registry()).retiredEquipment.find((x) => x.assetId === assetId)
          ?.serviceHistory.length,
        12,
      );
      const archive = (await registry()).retiredEquipment.find(
        (x) => x.assetId === assetId,
      );
      assert.ok(archive?.history.some((e) => e.document === intake.document));
      assert.equal((await positions()).length, 0);
      console.log(
        "OPS-18 AT-33 overdue, fault, quarantine, repair, inspection, rollback, restoration and independent write-off PASS",
      );
      const historicalAsset = randomUUID();
      const seed = inventoryDocument.parse({
        ...opening,
        ...key(),
        sourceId: randomUUID(),
        lines: [
          {
            ...opening.lines[0],
            lineId: randomUUID(),
            materialId: equipmentId,
            assetId: historicalAsset,
            quantity: "1",
            to: extra,
          },
        ],
      });
      await postInventory(db, wh, seed, async () => seed);
      const registration = {
        ...key(),
        kind: "REGISTER_ASSET",
        assetId: historicalAsset,
        materialId: equipmentId,
        inventoryNumber: "LEGACY-101",
        kit: "Case",
        document: "QA opening",
        reason: "QA",
        confirmed: true,
        locationId: extra,
        expectedVersion: 1,
      };
      await assert.rejects(transfer(registration, dir), { status: 403 });
      await assert.rejects(
        transfer({ ...registration, expectedVersion: 2 }, wh),
        { status: 409 },
      );
      const countVersion = (await session(warehouseId)).version;
      const area = { locationId: extra };
      await countAs(
        count(warehouseId, "START_COUNT", countVersion, { mode: "DISPUTE" }),
      );
      await countAs(count(warehouseId, "LOCK_ZONE", countVersion + 1, area));
      await assert.rejects(transfer(registration, wh), { status: 409 });
      assert.equal(
        (await positions()).find((x) => x.assetId === historicalAsset)?.number,
        null,
      );
      await countAs(
        count(warehouseId, "INTERRUPT_ZONE", countVersion + 2, area),
      );
      await countAs(count(warehouseId, "ABORT_COUNT", countVersion + 3));
      const registered = await transfer(registration, wh);
      assert.deepEqual(await transfer(registration, wh), registered);
      const restored = (await positions()).find(
        (x) => x.assetId === historicalAsset,
      );
      assert.equal(restored?.number, "LEGACY-101");
      assert.equal(restored?.physical, "1");
      assert.equal(restored?.history.length, 1);
      {
        const otherPlace = (
          await storage({
            kind: "LOCATION",
            type: "TEMP",
            warehouseId,
            brigadeId: null,
            name: "Serial QA",
          })
        ).id;
        const v = (await session(warehouseId)).version;
        const send = (kind: string, step: number, data: object = {}) =>
          countAs(count(warehouseId, kind, v + step, data));
        await send("START_COUNT", 0, { mode: "DISPUTE" });
        await send("LOCK_ZONE", 1, area);
        const others = await db.$queryRaw<
          { materialId: string; assetId: string | null; actual: string }[]
        >`SELECT material_id AS "materialId",asset_id AS "assetId",physical::text AS actual FROM inventory_balance WHERE tenant_id=${tenantId}::uuid AND location_id=${extra}::uuid AND asset_id IS DISTINCT FROM ${historicalAsset}::uuid`;
        const position = {
          materialId: equipmentId,
          assetId: historicalAsset,
          actual: "1",
        };
        const checked = (checkedNumber: string) =>
          send("COUNT_ZONE", 2, {
            ...area,
            lines: [...others, { ...position, checkedNumber }],
          });
        await assert.rejects(checked("OTHER-101"), { status: 422 });
        await checked("LEGACY-101");
        const counted = (await session(warehouseId)).zones
          .find((x) => x.locationId === extra)
          ?.lines.find((l) => l.assetId === historicalAsset);
        assert.equal(counted?.checkedNumber, "LEGACY-101");
        assert.equal(counted?.kit, "Case");
        await send("LOCK_ZONE", 3, { locationId: otherPlace });
        const findNumber = (foundNumber: string) =>
          send("COUNT_ZONE", 4, {
            locationId: otherPlace,
            lines: [{ ...position, assetId: null, foundNumber }],
          });
        await assert.rejects(findNumber("unknown"), { status: 422 });
        await assert.rejects(findNumber("legacy-101"), { status: 409 });
        await send("INTERRUPT_ZONE", 4, { locationId: otherPlace });
        await send("ABORT_COUNT", 5);
        console.log(
          "ROLE-INVENTORY-15 serial and kit, unknown number and duplicate across locations PASS",
        );
      }
      console.log(
        "ROLE-EQUIPMENT-14 zone lock blocks registration; retry after unlock preserves one asset PASS",
      );
      const batch = {
        ...intake,
        ...key(),
        assetId: randomUUID(),
        inventoryNumber: "DRILL-411",
        quantity: "2",
        document: randomUUID(),
        additionalAssets: [
          { inventoryNumber: "DRILL-412", kit: "Case and handle" },
        ],
      };
      await assert.rejects(transfer({ ...batch, quantity: "3" }, wh), {
        status: 422,
      });
      for (const number of [" drill-411 ", " ＤＲＩＬＬ-101 "]) {
        await assert.rejects(
          transfer(
            {
              ...batch,
              additionalAssets: [{ inventoryNumber: number, kit: "Case" }],
            },
            wh,
          ),
          { status: 409 },
        );
        assert.ok(
          !(await positions()).some((x) => x.assetId === batch.assetId),
        );
      }
      const received = await transfer(batch, wh);
      assert.equal(received.quantity, "2");
      assert.deepEqual(await transfer(batch, wh), received);
      const pair = (await positions()).filter((x) =>
        x.history.some((e) => e.document === batch.document),
      );
      assert.equal(new Set(pair.map((x) => x.assetId)).size, 2);
      assert.deepEqual(pair.map((x) => x.number).sort(), [
        "DRILL-411",
        "DRILL-412",
      ]);
      assert.ok(
        pair.every((x) => x.physical === "1" && x.history.length === 1),
      );
      console.log(
        "ROLE-EQUIPMENT-14 two numbered tools on one receipt, conflict rollback, archive and replay PASS",
      );
      console.log(
        "OPS-18 registered opening stock without duplicate receipt and voided draft return PASS",
      );
    }
  }
  await assert.rejects(db.$executeRaw`DELETE FROM equipment_asset`, /42501/);
  await assert.rejects(
    db.$executeRaw`DELETE FROM equipment_extension_request WHERE false`,
    /42501/,
  );
  await assert.rejects(
    db.$executeRaw`UPDATE equipment_extension_decision SET approved=false WHERE false`,
    /42501/,
  );
  console.log(
    "OPS-18 extension request, rejection, approval race, scope, replay and return cutoff PASS",
  );
  console.log(
    "OPS-18 AT-31 scoped extension, asset number, single dispatch, no consumption, group partial receipt, return only through transfer PASS",
  );
  const deliveryPlace = async (name: string) =>
    (
      await storage({
        kind: "LOCATION",
        type: "TEMP",
        name,
        warehouseId,
        brigadeId: null,
      })
    ).id;
  const revoked = await receiving.finish(
    tracked,
    incoming,
    await deliveryPlace("QA 31 A"),
    await deliveryPlace("QA 31 B"),
  );
  const verifyInvoices = await exerciseInvoices(
    owner,
    db,
    dir,
    wh,
    eng,
    tenantId,
    foreign,
    warehouseId,
    await deliveryPlace("Invoice QA"),
    materialId,
    unitId,
  );
  await changeAssignment(db, dir, {
    ...grant,
    commandKey: randomUUID(),
    active: false,
    generation: grantResult.generation,
    expectedVersion: grantResult.version,
  });
  await assert.rejects(readPhoto(wh, photoCase), { status: 404 });
  await revoked();
  await verifyInvoices();
  assert.deepEqual(await keeperInbox(), []);
  assert.deepEqual(await keeperProfile(), []);
  console.log(
    "ROLE-PROFILE-18 WH scoped shift, partial reservation and expiry, read version, inventory, both directions and revocation PASS",
  );
  await assert.rejects(read(batch), { status: 403 });
  console.log(
    "ROLE-NOTIFICATIONS-17 revoked warehouse omitted and replay denied PASS",
  );
  assert.equal((await readPhoto(dir, photoCase)).media_type, "image/png");
  console.log(
    "ROLE-QUARANTINE-13 cross-parent, blocked file, role and assignment revocation PASS",
  );
  await assert.rejects(transfer(replayCase, wh), { status: 403 });
  await assert.rejects(transfer(isolate, wh), { status: 403 });
  await assert.rejects(post(initial), { status: 403 });
  console.log(
    "OPS-11 AT-12/13/14: physical, partial, own holds, expiry/dispatch, rollback and revoked replay PASS",
  );
}
