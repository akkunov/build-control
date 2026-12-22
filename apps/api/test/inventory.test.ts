import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { inventoryDocument } from "../src/modules/inventory/ledger.js";

const opening = {
  kind: "OPENING",
  lineId: randomUUID(),
  materialId: randomUUID(),
  unitId: randomUUID(),
  assetId: null,
  from: null,
  to: randomUUID(),
  quantity: "1.25",
  fromVersion: 0,
  toVersion: 0,
};
const valid = (...lines: object[]) =>
  inventoryDocument.safeParse({
    tenantId: randomUUID(),
    sourceId: randomUUID(),
    commandKey: randomUUID(),
    reference: "QA",
    effectiveAt: "2026-12-01T00:00:00Z",
    lines,
  }).success;
test("only exact positive strings and unique opening lines", () => {
  assert.ok(valid(opening));
  for (const quantity of [1, "0.00", "-1", "1e5", "01", "1,2"])
    assert.ok(!valid({ ...opening, quantity }));
  assert.ok(!valid(opening, opening));
  assert.ok(
    !valid(opening, { ...opening, lineId: randomUUID(), kind: "RECEIPT" }),
  );
});
test("line endpoints, links and versions cannot bypass document checks", () => {
  for (const fields of [
    { role: "WH" },
    { fromVersion: 1 },
    { toVersion: 1 },
    { kind: "MOVE", from: opening.to },
    { kind: "CORRECTION", correctionOf: randomUUID() },
    { holdId: randomUUID() },
    { kind: "RELEASE", from: opening.to, to: null },
  ])
    assert.ok(!valid({ ...opening, ...fields }));
});
