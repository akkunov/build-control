import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { normsCommand } from "@build-control/contracts/access";
const key = {
  tenantId: randomUUID(),
  projectId: randomUUID(),
  lineId: randomUUID(),
  materialId: randomUUID(),
  commandKey: randomUUID(),
  planRevision: 1,
};
test("OPS-09 requires explicit manual basis and never accepts client totals for calculated demand", () => {
  const manual = { ...key, kind: "MANUAL", quantity: "1.01", reason: "QA" };
  assert.ok(normsCommand.safeParse(manual).success);
  for (const override of [
    { reason: "  " },
    { quantity: 1 },
    { quantity: "0.00" },
    { actorId: randomUUID() },
    { planRevision: 0 },
    { kind: "CALCULATE", normId: randomUUID() },
  ])
    assert.ok(!normsCommand.safeParse({ ...manual, ...override }).success);
});
test("OPS-09 rate and allowance are exact plain decimals", () => {
  const base = {
    ...key,
    kind: "APPROVE",
    rate: "0.005",
    reserve: "0",
    includesLoss: false,
    expectedVersion: 0,
    level: "LINE",
  };
  assert.ok(normsCommand.safeParse(base).success);
  for (const override of [
    { rate: "0" },
    { rate: "1e3" },
    { reserve: "-1" },
    { expectedVersion: -1 },
    { level: "OTHER" },
  ])
    assert.ok(!normsCommand.safeParse({ ...base, ...override }).success);
});
