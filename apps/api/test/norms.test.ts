import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { normsCommand } from "@build-control/contracts/access";
import {
  recommendations,
  libraryMaterial,
} from "../src/modules/norms/suggestions.js";
import { works } from "../src/modules/projects/work-library/index.js";
import { byCode } from "../src/modules/catalog/library/index.js";
import { units } from "../src/modules/catalog/library/model.js";
import { savePlanNeeds } from "@build-control/contracts/access";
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
    verified: true,
    basis: "QA",
    materialVersion: 1,
    workVersion: 1,
    expectedVersion: 0,
    level: "LINE",
  };
  assert.ok(normsCommand.safeParse(base).success);
  for (const override of [
    { verified: false },
    { verified: undefined },
    { basis: " " },
    { workVersion: 0 },
    { materialVersion: 0 },
    { rate: "0" },
    { rate: "1e3" },
    { reserve: "-1" },
    { expectedVersion: -1 },
    { level: "OTHER" },
  ])
    assert.ok(!normsCommand.safeParse({ ...base, ...override }).success);
});

test("stage 26 suggestions stay bound to published jobs, alternatives and consumable units", () => {
  const linked = new Set<string>(),
    materials = new Set<string>();
  const references: string[] = [];
  let pairs = 0,
    variable = 0;
  for (const w of works) {
    const row = {
      code: w.code,
      work: w.label,
      workKy: w.labelKy,
      workUnit: units[w.unit].symbol,
    };
    const links = recommendations(row);
    if (!links.size) continue;
    linked.add(w.code);
    assert.equal(recommendations({ ...row, work: "Custom name" }).size, 0);
    assert.equal(recommendations({ ...row, workUnit: "л" }).size, 0);
    for (const [code, hint] of links) {
      const item = byCode.get(code);
      assert.ok(item);
      assert.equal(item.usageType, "CONSUMABLE");
      assert.equal(item.trackingMode, "QUANTITY");
      assert.equal(
        libraryMaterial({ name: item.names.ky, symbol: item.unit.symbol, code })
          ?.code,
        code,
      );
      assert.equal(
        libraryMaterial({ name: "Custom", symbol: item.unit.symbol, code }),
        undefined,
      );
      if (hint.rate === null) {
        variable++;
        assert.ok(["DRAWING", "SHEET", "MASONRY"].includes(hint.rule));
      } else if (hint.rate === "1") {
        assert.equal(item.unit.symbol, row.workUnit);
        assert.ok(["AREA", "LENGTH", "VOLUME", "PIECE"].includes(hint.rule));
      } else {
        assert.equal(item.unit.symbol, "кг");
        assert.equal(row.workUnit, "м²");
        references.push([w.code, code, hint.rate, hint.rule].join("/"));
      }
      materials.add(code);
      pairs++;
    }
  }
  assert.deepEqual(references, [
    "BC-W23-006/coating.contact/0.35/BETOKONTAKT",
    "BC-W23-010/plaster.gypsum/8.5/ROTBAND",
    "BC-W23-015/plaster.finish/0.48/PASTA",
  ]);
  assert.deepEqual(
    [linked.size, materials.size, pairs, variable],
    [291, 2077, 5362, 2218],
  );
  assert.ok(!linked.has("BC-W04-001"));
});

test("stage 26 calculation accepts a version token, never user quantities or author overrides", () => {
  const { commandKey, tenantId, projectId } = key;
  const command = { commandKey, tenantId, projectId, snapshot: "a".repeat(64) };
  assert.ok(savePlanNeeds.safeParse(command).success);
  for (const override of [
    { actorId: randomUUID() },
    { quantity: "1" },
    { norms: [] },
    { snapshot: "" },
    { version: 1 },
  ]) {
    assert.equal(
      savePlanNeeds.safeParse({ ...command, ...override }).success,
      false,
    );
  }
});
