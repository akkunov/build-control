import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { normsCommand } from "@build-control/contracts/access";
import {
  recommendations,
  materialSelection,
  libraryMaterial,
} from "../src/modules/norms/suggestions.js";
import { works } from "../src/modules/projects/work-library/index.js";
import { byCode, items } from "../src/modules/catalog/library/index.js";
import { workSelections } from "../src/modules/norms/work-materials.js";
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

test("all 945 work codes have an explicit policy, preserving the stage 26 suggestions and rates", () => {
  const linked = new Set<string>(),
    materials = new Set<string>();
  const references: string[] = [];
  const original: unknown[] = [];
  const noSupplies = new Set<string>();
  assert.equal(workSelections.size, 654);
  assert.equal(works.length, 945);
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
    const selection = workSelections.get(w.code);
    if (!selection) original.push([w.code, [...links]]);
    assert.equal(
      materialSelection(row),
      selection?.kind ?? "MATERIALS",
      w.code,
    );
    assert.equal(materialSelection({ ...row, work: "Custom" }), "UNLISTED");
    assert.equal(materialSelection({ ...row, workKy: "Custom" }), "UNLISTED");
    assert.equal(materialSelection({ ...row, workUnit: "л" }), "UNLISTED");
    assert.equal(recommendations({ ...row, work: "Custom name" }).size, 0);
    assert.equal(recommendations({ ...row, workUnit: "л" }).size, 0);
    if (selection?.kind === "NO_CONSUMABLES") {
      assert.equal(links.size, 0, w.code);
      noSupplies.add(w.code);
      continue;
    }
    assert.ok(links.size, w.code);
    linked.add(w.code);
    if (selection) {
      assert.deepEqual(
        new Set(
          [...links.keys()].map((x) => x.split(".").slice(0, 2).join(".")),
        ),
        new Set(selection.families),
        w.code,
      );
    }
    for (const [code, hint] of links) {
      const item = byCode.get(code);
      assert.ok(item);
      assert.equal(item.usageType, "CONSUMABLE");
      assert.equal(item.trackingMode, "QUANTITY");
      if (selection) assert.equal(hint.rate, null, w.code);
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
    [795, 3269, 11039, 7895],
  );
  assert.equal(original.length, 291);
  assert.equal(
    createHash("sha256").update(JSON.stringify(original)).digest("hex"),
    "54cc16c7b8282fdf8be3728f912ba44c9202992ca5d84cf15b47232e1553e448",
  );
  assert.equal(noSupplies.size, 150);
  for (const code of ["BC-W04-001", "BC-W02-001", "BC-W42-013"])
    assert(noSupplies.has(code));
  for (const item of items.slice(5280))
    assert.ok(materials.has(item.code), item.code);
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
