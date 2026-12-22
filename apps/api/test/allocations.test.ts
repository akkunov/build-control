import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { allocationsCommand } from "@build-control/contracts/access";
test("custody commands require exact positions, assignment and version", () => {
  const pos = {
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    materialId: randomUUID(),
    assetId: null,
    locationId: randomUUID(),
    projectId: randomUUID(),
    expectedVersion: 2,
  };
  const base = {
    ...pos,
    quantity: "0.001",
    kind: "ALLOCATE",
    assignmentId: randomUUID(),
  };
  assert.deepEqual(allocationsCommand.parse(base), base);
  for (const patch of [
    { actorId: randomUUID() },
    { quantity: 0.1 },
    { quantity: "1e3" },
    { quantity: "0" },
    { quantity: "-1" },
    { expectedVersion: 0 },
    { assignmentId: undefined },
    { kind: "REASSIGN" },
    { kind: "EXPENSE" },
  ])
    assert.equal(
      allocationsCommand.safeParse({ ...base, ...patch }).success,
      false,
    );
  const move = { ...base, kind: "REASSIGN", sourceId: randomUUID() };
  assert.deepEqual(allocationsCommand.parse(move), move);
  const decision = {
    ...pos,
    kind: "APPROVE",
    requestId: randomUUID(),
    reason: "QA",
  };
  assert.deepEqual(allocationsCommand.parse(decision), decision);
  for (const patch of [
    { quantity: "500" },
    { reason: " " },
    { assignmentId: randomUUID() },
  ])
    assert.equal(
      allocationsCommand.safeParse({ ...decision, ...patch }).success,
      false,
    );
});
