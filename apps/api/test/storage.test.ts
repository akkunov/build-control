import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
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
