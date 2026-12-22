import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  consumptionLine,
  consumptionReview,
  consumptionCommand,
} from "@build-control/contracts/access";
test("consumption requires confirmation and exact positive decimal text", () => {
  const data = {
    materialId: randomUUID(),
    locationId: randomUUID(),
    sourceId: null,
    quantity: "0.003",
    reason: null,
    confirmed: true,
  };
  assert.deepEqual(consumptionLine.parse(data), data);
  for (const patch of [
    { confirmed: false },
    { quantity: "0" },
    { quantity: 0.003 },
    { quantity: "-1" },
    { quantity: "1e2" },
    { actor: randomUUID() },
    { sourceId: "" },
    { reason: " " },
  ])
    assert.equal(
      consumptionLine.safeParse({ ...data, ...patch }).success,
      false,
    );
});
test("a physical release requires confirmation, a deviation decision cannot change quantity", () => {
  const key = {
    commandKey: randomUUID(),
    reportId: randomUUID(),
    expectedVersion: 1,
  };
  const present = {
    ...key,
    kind: "PRESENT",
    quantity: "1",
    reason: "QA",
    confirmed: true,
  };
  assert.deepEqual(consumptionReview.parse(present), present);
  assert.equal(
    consumptionReview.safeParse({ ...present, confirmed: false }).success,
    false,
  );
  assert.equal(
    consumptionReview.safeParse({ ...present, kind: "RESOLVE" }).success,
    false,
  );
  assert.equal(
    consumptionReview.safeParse({ ...key, kind: "RESOLVE", reason: "QA" })
      .success,
    true,
  );
  assert.equal(
    consumptionCommand.safeParse({ tenantId: randomUUID(), items: [] }).success,
    false,
  );
});
