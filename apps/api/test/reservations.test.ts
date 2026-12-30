import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  reservationsCommand,
  transfersCommand,
} from "@build-control/contracts/access";
test("loan extension decisions use the requested date and require explicit confirmation", () => {
  const base = {
    tenantId: randomUUID(),
    loanId: randomUUID(),
    commandKey: randomUUID(),
    expectedVersion: 1,
    reason: "QA",
    document: "QA",
    confirmed: true,
  };
  const ask = { ...base, kind: "REQUEST_EXTENSION", returnDue: "2030-01-11" };
  assert.deepEqual(transfersCommand.parse(ask), ask);
  assert.equal(
    transfersCommand.safeParse({ ...ask, returnDue: "0000-01-01" }).success,
    false,
  );
  for (const kind of ["APPROVE_EXTENSION", "REJECT_EXTENSION"]) {
    const decision = { ...base, kind, requestId: randomUUID() };
    assert.deepEqual(transfersCommand.parse(decision), decision);
    for (const bad of [
      { returnDue: ask.returnDue },
      { confirmed: false },
      { requestId: undefined },
      { reason: " " },
      { actorId: randomUUID() },
    ])
      assert.equal(
        transfersCommand.safeParse({ ...decision, ...bad }).success,
        false,
      );
  }
});
test("reservation contracts reject invalid amounts, missing deadlines and public dispatch", () => {
  const command = {
    kind: "RESERVE",
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    lineId: randomUUID(),
    locationId: randomUUID(),
    assetId: null,
    quantity: "0.001",
    expectedVersion: 0,
    expiresAt: "2027-05-01T00:00:00.000Z",
  };
  assert.deepEqual(reservationsCommand.parse(command), command);
  for (const invalid of [
    { kind: "DISPATCH" },
    { expiresAt: undefined },
    { expiresAt: "yesterday" },
    { assetId: "unknown" },
    { expectedVersion: -1 },
    { actor: randomUUID() },
    ...["0", "-1", "0.00", "1e2", 1].map((quantity) => ({ quantity })),
  ])
    assert.equal(
      reservationsCommand.safeParse({ ...command, ...invalid }).success,
      false,
    );
});
test("transfer commands separate confirmation, observed condition and loss decisions", () => {
  const base = {
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    expectedVersion: 0,
    document: "QA",
  };
  const receipt = {
    ...base,
    kind: "GOOD",
    dispatchId: randomUUID(),
    locationId: randomUUID(),
    quantity: "0.001",
  };
  assert.deepEqual(transfersCommand.parse(receipt), receipt);
  for (const patch of [
    { quantity: 0.001 },
    { quantity: "0" },
    { kind: "DAMAGED" },
    { document: " " },
    { actorId: randomUUID() },
    { kind: "EXCESS" },
    { kind: "CANCEL" },
    { kind: "LOSS", reason: "QA" },
  ])
    assert.equal(
      transfersCommand.safeParse({ ...receipt, ...patch }).success,
      false,
    );
  const issue = {
    ...base,
    kind: "DISPATCH",
    lineId: randomUUID(),
    holdId: randomUUID(),
    transitId: randomUUID(),
    quantity: "300",
    carrier: null,
    confirmed: true,
  };
  assert.deepEqual(transfersCommand.parse(issue), issue);
  assert.equal(
    transfersCommand.safeParse({ ...issue, confirmed: false }).success,
    false,
  );
  assert.equal(reservationsCommand.safeParse(issue).success, false);
  for (const kind of ["CLOSE", "REORDER"]) {
    const decision = {
      ...base,
      dispatchId: receipt.dispatchId,
      kind,
      reason: "QA",
    };
    assert.deepEqual(transfersCommand.parse(decision), decision);
    assert.equal(
      transfersCommand.safeParse({ ...decision, quantity: "300" }).success,
      false,
    );
  }
});

test("stock discrepancies require evidence, server identity and independent posting", () => {
  const base = {
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    document: "QA",
    reason: "Count",
    expectedVersion: 1,
  };
  const report = {
    ...base,
    kind: "REPORT_CASE",
    category: "SHORTAGE",
    quantity: "0.125",
    materialId: randomUUID(),
    locationId: randomUUID(),
    assetId: null,
    evidence: "Sheet 1",
  };
  assert.deepEqual(transfersCommand.parse(report), report);
  for (const patch of [
    { quantity: 1 },
    { quantity: "0" },
    { quantity: "1e2" },
    { evidence: " " },
    { reporterId: randomUUID() },
    { holderId: randomUUID() },
    { category: "OVERSPEND" },
  ])
    assert.equal(
      transfersCommand.safeParse({ ...report, ...patch }).success,
      false,
    );
  const decision = {
    ...base,
    kind: "DECIDE_CASE",
    caseId: randomUUID(),
    approve: true,
    confirmed: true,
  };
  assert.deepEqual(transfersCommand.parse(decision), decision);
  for (const patch of [
    { confirmed: false },
    { actorId: randomUUID() },
    { resolution: "WRITE_OFF" },
    { quantity: "1" },
    { kind: "POST_CASE" },
    { kind: "CLOSE_CASE" },
  ])
    assert.equal(
      transfersCommand.safeParse({ ...decision, ...patch }).success,
      false,
    );
});

test("OPS-18 requires confirmed registration and a dated loan extension, no client-supplied custodian", () => {
  const base = {
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    expectedVersion: 1,
    document: "QA",
    reason: "QA",
    confirmed: true,
  };
  const registration = {
    ...base,
    kind: "REGISTER_ASSET",
    assetId: randomUUID(),
    locationId: randomUUID(),
    materialId: randomUUID(),
    inventoryNumber: "INS-101",
    kit: "Case",
  };
  assert.deepEqual(transfersCommand.parse(registration), registration);
  for (const patch of [
    { kit: " " },
    { inventoryNumber: " " },
    { assetId: null },
    { quantity: "2" },
    { holderId: randomUUID() },
    { confirmed: false },
  ])
    assert.equal(
      transfersCommand.safeParse({ ...registration, ...patch }).success,
      false,
    );
  const extension = {
    ...base,
    kind: "EXTEND_LOAN",
    loanId: randomUUID(),
    returnDue: "2028-02-29",
  };
  assert.deepEqual(transfersCommand.parse(extension), extension);
  for (const patch of [
    { returnDue: "2027-02-29" },
    { returnDue: "" },
    { expectedVersion: -1 },
    { actorId: randomUUID() },
    { confirmed: false },
  ])
    assert.equal(
      transfersCommand.safeParse({ ...extension, ...patch }).success,
      false,
    );
});

test("OPS-18 maintenance requires a named inspector, evidence and explicit confirmation", () => {
  const command = {
    kind: "SCHEDULE_INSPECTION",
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    assetId: randomUUID(),
    locationId: randomUUID(),
    expectedVersion: 0,
    confirmed: true,
    reason: "QA",
    document: "18",
    due: "2028-02-29",
    qualification: "Certificate",
    inspectorId: randomUUID(),
  };
  assert.deepEqual(transfersCommand.parse(command), command);
  for (const change of [
    { inspectorId: null },
    { qualification: " " },
    { confirmed: false },
    { due: "2027-02-29" },
    { passed: true },
    { actorId: randomUUID() },
    { expectedVersion: -1 },
  ])
    assert.equal(
      transfersCommand.safeParse({ ...command, ...change }).success,
      false,
    );
});
