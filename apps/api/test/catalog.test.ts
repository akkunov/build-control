import assert from "node:assert/strict";
import { test } from "node:test";
import {
  validQuantity,
  isPiece,
  type Basis,
} from "../src/modules/catalog/quantity.js";
import { catalogCommand } from "@build-control/contracts/access";
import { randomUUID } from "node:crypto";
const kg: Basis = { symbol: "кг", scale: 3, trackingMode: "QUANTITY" };
test("OPS-08: decimal quantities keep unit precision without binary conversion", () => {
  for (const n of ["0", "0.125", "1234567890123456789.999"])
    assert.ok(validQuantity(n, kg));
  for (const n of ["-1", "0.0001", "3,25", "1e3", "NaN", " 1", "01", "1.", ""])
    assert.equal(validQuantity(n, kg), false);
});
test("OPS-08: pieces and individual items require whole quantities even with legacy fractional scale", () => {
  for (const symbol of ["шт", "ШТ.", "штука", "штук", "даана"]) {
    assert.ok(isPiece(symbol));
    assert.equal(validQuantity("0.1", { ...kg, symbol }), false);
  }
  assert.ok(validQuantity("2", { ...kg, trackingMode: "INDIVIDUAL" }));
  assert.equal(
    validQuantity("2.001", { ...kg, trackingMode: "INDIVIDUAL" }),
    false,
  );
});
test("OPS-08: catalog rejects client stock, actor and unit changes", () => {
  const edit = {
    kind: "EDIT",
    id: randomUUID(),
    categoryId: randomUUID(),
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    expectedVersion: 1,
    name: "Дрель",
  };
  assert.ok(catalogCommand.safeParse(edit).success);
  for (const extra of [
    { unitId: randomUUID() },
    { quantity: "2" },
    { actorId: randomUUID() },
    { trackingMode: "QUANTITY" },
    { sku: "A" },
    { usageType: "CONSUMABLE" },
  ])
    assert.equal(
      catalogCommand.safeParse({ ...edit, ...extra }).success,
      false,
    );
});
