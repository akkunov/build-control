import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { storageCommand, storageQuery } from "@build-control/contracts/access";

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
