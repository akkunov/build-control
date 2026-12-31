import { inflateRawSync } from "node:zlib";
import { projectSheet, workbook } from "../src/modules/delivery/render.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  deliveryRequest,
  reportsQuery,
  storageCommand,
  storageQuery,
} from "@build-control/contracts/access";

test("OPS-07: administrative warehouse and location commands cannot edit stock or scope", () => {
  const tenantId = randomUUID();
  assert.equal(
    storageQuery.safeParse({ tenantId, role: "DIR" }).success,
    false,
  );
  const base = {
    tenantId,
    commandKey: randomUUID(),
    name: "Zone",
    holderId: randomUUID(),
  };
  const warehouse = { ...base, kind: "WAREHOUSE", projectId: null };
  const location = {
    ...base,
    kind: "LOCATION",
    warehouseId: randomUUID(),
    brigadeId: null,
    type: "TEMP",
  };
  for (const command of [warehouse, location]) {
    assert.ok(storageCommand.safeParse(command).success);
    for (const extra of [
      { quantity: "1" },
      { actorId: randomUUID() },
      { active: true },
      { name: "  " },
      { role: "DIR" },
    ])
      assert.equal(
        storageCommand.safeParse({ ...command, ...extra }).success,
        false,
      );
  }
  assert.equal(
    storageCommand.safeParse({ ...location, projectId: randomUUID() }).success,
    false,
  );
});
test("AT-30: handover requires a version, reconciliation, document and reason", () => {
  const base = {
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    id: randomUUID(),
    expectedVersion: 1,
  };
  const proposal = {
    ...base,
    kind: "PROPOSE",
    holderId: randomUUID(),
    document: "QA",
    reason: "QA",
    reconciled: true,
  };
  assert.ok(storageCommand.safeParse(proposal).success);
  for (const extra of [
    { document: " " },
    { reason: "" },
    { reconciled: false },
    { expectedVersion: 0 },
  ])
    assert.equal(
      storageCommand.safeParse({ ...proposal, ...extra }).success,
      false,
    );
  assert.equal(
    storageCommand.safeParse({
      ...base,
      kind: "ACCEPT",
      holderId: randomUUID(),
    }).success,
    false,
  );
});

test("OPS-19: count reports accept zero, reject fabricated snapshots and require confirmation", () => {
  const base = {
    tenantId: randomUUID(),
    warehouseId: randomUUID(),
    commandKey: randomUUID(),
    expectedVersion: 3,
    document: "QA",
    reason: "QA",
    confirmed: true,
  };
  const line = { materialId: randomUUID(), assetId: null, actual: "0" };
  const report = {
    ...base,
    kind: "COUNT_ZONE",
    locationId: randomUUID(),
    lines: [line],
  };
  assert.deepEqual(storageCommand.parse(report), report);
  for (const change of [
    { confirmed: false },
    { expectedVersion: -1 },
    { actorId: randomUUID() },
    { lines: [{ ...line, expected: "9" }] },
    ...["-1", "01", "1e2", 0].map((actual) => ({
      lines: [{ ...line, actual }],
    })),
  ])
    assert.equal(
      storageCommand.safeParse({ ...report, ...change }).success,
      false,
    );
  const plan = {
    ...base,
    kind: "PLAN_COUNT",
    firstDue: "2027-01-05",
    intervalDays: 30,
  };
  assert.deepEqual(storageCommand.parse(plan), plan);
  assert.equal(
    storageCommand.safeParse({ ...plan, intervalDays: 0 }).success,
    false,
  );
});

test("OPS-20 restricts report, filter and export contracts to scoped inputs", () => {
  const query = {
    tenantId: randomUUID(),
    report: "R03",
    movement: "RECEIPT",
    through: "2028-02-29",
    asOf: "2028-02-29T10:05:00.123456Z",
    export: "EXCEL",
  };
  assert.deepEqual(reportsQuery.parse(query), query);
  for (const patch of [
    { role: "DIR" },
    { actorId: randomUUID() },
    { report: "R07" },
    { movement: "UNKNOWN" },
    { through: "2027-02-29" },
    { asOf: "0000-01-01T00:00:00Z" },
    { export: "CSV" },
    { tenantId: null },
    { locationId: "*" },
  ])
    assert.equal(reportsQuery.safeParse({ ...query, ...patch }).success, false);
});

test("OPS-20 warehouse report accepts precise local time and indexes, never row data", () => {
  const query = {
    tenantId: randomUUID(),
    viewRole: "WH",
    report: "R05",
    through: "2026-12-25",
    throughTime: "15:41:00",
    asOf: "2026-12-25T09:41:00.999999Z",
    snapshot: "a".repeat(64),
    selection: [0, 2, 18],
  };
  assert.deepEqual(reportsQuery.parse(query), query);
  for (const patch of [
    { selection: [] },
    { selection: [0, -1] },
    { selection: [0.5] },
    { selection: [{ quantity: "1000" }] },
    { snapshot: "bad" },
    { throughTime: "15:60:00" },
    { throughTime: "12:01:00Z" },
    { throughTime: "12:01:00.500" },
    { rows: [] },
  ])
    assert.equal(reportsQuery.safeParse({ ...query, ...patch }).success, false);
});

test("OPS-20 private export uses text cells and omits actor, UUIDs and notes across R01-R06", () => {
  const tenantId = randomUUID(),
    asOf = new Date().toISOString();
  for (const report of ["R01", "R02", "R03", "R04", "R05", "R06"] as const) {
    const query = {
      tenantId,
      report,
      asOf,
      through: "2026-12-25",
      throughTime: "15:41:00",
      snapshot: "f".repeat(64),
      selection: [0],
    };
    const input = {
      action: "EXPORT",
      query,
      tenantId,
      language: "ru",
      format: "XLSX",
      commandKey: randomUUID(),
    };
    assert.ok(deliveryRequest.safeParse(input).success);
    for (const extra of [
      { format: "CSV" },
      { actorId: tenantId },
      { snapshot: [] },
    ]) {
      assert.equal(
        deliveryRequest.safeParse({ ...input, ...extra }).success,
        false,
      );
    }
    const result = projectSheet(
      {
        report,
        asOf,
        localTime: "12:00",
        director: true,
        locations: [],
        materials: [],
        rows: [
          {
            material: "=1+2 <tag> qa@example.test",
            unit: "шт",
            locationId: tenantId,
            materialId: tenantId,
            asset: tenantId,
            holder: "PRIVATE",
            status: "POSTED",
            description: null,
            date: report === "R06" ? "2026-12-20" : null,
            ...(report === "R06"
              ? { inspectionDue: "2026-12-27", returnOverdue: true }
              : {}),
            measures:
              report === "R04"
                ? [{ key: "deviationPercent", value: null }]
                : [],
            documents: [
              {
                id: tenantId,
                kind: "OPENING",
                at: asOf,
                quantity: "1",
                note: "PRIVATE",
                ref: "QA-483",
              },
            ],
          },
        ],
      },
      query,
      "ru",
    );
    const bytes = workbook(result);
    let offset = 0,
      xml = "";
    while (bytes.readUInt32LE(offset) === 0x04034b50) {
      const start = offset + 30 + bytes.readUInt16LE(offset + 26);
      offset = start + bytes.readUInt32LE(offset + 18);
      xml += inflateRawSync(bytes.subarray(start, offset)).toString();
    }
    assert.ok(
      xml.includes("QA-483") &&
        xml.includes('t="inlineStr"') &&
        xml.includes("=1+2 &lt;tag&gt;"),
    );
    assert.ok(!xml.includes(tenantId));
    assert.ok(xml.includes("15:41:00") && !xml.includes(query.snapshot));
    if (report === "R06") {
      assert.match(xml, /Срок осмотра 2026-12-27/);
      assert.match(xml, /Возврат просрочен/);
      assert.match(xml, /2026-12-20/);
    }
    if (report === "R04")
      assert.match(xml, /Отклонение, % \(до сотых\) Нет данных/);
    assert.doesNotMatch(xml, /PRIVATE|example.test|<f>/);
  }
});
