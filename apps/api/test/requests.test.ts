import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { requestsCommand } from "@build-control/contracts/access";
const key = { tenantId: randomUUID(), commandKey: randomUUID(), reason: "QA" };
test("OPS-10 decisions do not accept client authority, amounts or fulfillment", () => {
  const valid = {
    ...key,
    kind: "CONFIRM",
    id: randomUUID(),
    expectedVersion: 2,
  };
  assert.ok(requestsCommand.safeParse(valid).success);
  for (const extra of [
    { role: "DIR" },
    { reason: "  " },
    { state: "APPROVED" },
    { expectedVersion: 0 },
    { fulfilled: true },
    { quantity: "1" },
    { available: "10" },
  ])
    assert.ok(!requestsCommand.safeParse({ ...valid, ...extra }).success);
});
test("OPS-10 submission requires exact material lines and a calendar deadline", () => {
  const line = { needId: randomUUID(), unitId: randomUUID(), quantity: "0.01" };
  const valid = {
    ...key,
    kind: "SUBMIT",
    projectId: randomUUID(),
    recipientId: randomUUID(),
    warehouseId: randomUUID(),
    assignmentId: null,
    priority: "QA",
    due: "2027-01-01",
    lines: [line],
  };
  assert.ok(requestsCommand.safeParse(valid).success);
  for (const extra of [
    { lines: [] },
    { due: "2027-02-30" },
    { lines: [{ ...line, quantity: 1 }] },
    { lines: [{ ...line, quantity: "0.0" }] },
    { lines: [{ ...line, quantity: "1e9" }] },
  ])
    assert.ok(!requestsCommand.safeParse({ ...valid, ...extra }).success);
});
