import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { planCommand } from "@build-control/contracts/access";
import { workUnit } from "../src/modules/catalog/library-units.js";
import {
  works,
  groups,
  filterWorks,
  byCode,
} from "../src/modules/projects/work-library/index.js";
import {
  checkAssignmentCapacity,
  checkHandover,
  reviseLine,
  checkAllocation,
  progressRatio,
} from "../src/modules/projects/plan.js";

const line = Object.freeze({
  tenantId: "t",
  projectId: "p",
  lineId: "l",
  zoneId: "z",
  workTypeId: "w",
  unitId: "m2",
  scale: 6,
  revision: 3,
  quantity: "100",
});
const amount = (quantity: string) => ({ ...line, quantity });

test("OPS-02 work templates have distinct durable codes, two names and valid unit bases", () => {
  assert.equal(groups.length, 42);
  assert.equal(new Set(groups.map((group) => group.code)).size, groups.length);
  assert.equal(works.length, 945);
  assert.equal(byCode.size, works.length);
  const names = new Set<string>();
  const bases = new Set<string>();
  for (const row of works) {
    const { label, labelKy, code, group } = row;
    assert.match(code, /^BC-W\d{2}-\d{3}$/);
    assert.equal(code.slice(3, 6), group.code);
    for (const name of [label, labelKy]) {
      const key = name
        .normalize("NFKC")
        .toLowerCase()
        .replaceAll("ё", "е")
        .replace(/\s+/gu, " ")
        .trim();
      assert.equal(names.has(key), false, code + " " + key);
      names.add(key);
    }
    for (const category of [group.ru, group.ky]) {
      planCommand.parse({
        tenantId: randomUUID(),
        projectId: randomUUID(),
        commandKey: randomUUID(),
        kind: "WORK",
        code,
        label,
        labelKy,
        category,
        unitId: randomUUID(),
      });
    }
    const basis = workUnit(row.unit, []);
    assert.equal(basis.conflict, false);
    bases.add(basis.symbol);
  }
  assert.deepEqual(bases, new Set(["шт", "м", "м²", "м³", "т", "га"]));
});

test("work search matches both languages, groups, code, multiple terms and spelling", () => {
  const code = "BC-W12-001";
  for (const search of [
    "   КОЛОНН  бетонир  ",
    "мамычаларды БЕТОНДОО",
    code.toLowerCase(),
  ]) {
    assert.deepEqual(
      filterWorks({ search, category: "W12" }).map((w) => w.code),
      [code],
    );
  }
  assert.equal(
    filterWorks({ search: "бетонирование", category: "W01" }).length,
    0,
  );
  assert.equal(
    filterWorks({ search: "съемка участка" })[0]?.code,
    "BC-W02-001",
  );
  for (const group of groups) {
    assert.deepEqual(
      filterWorks({ category: group.code }).map((w) => w.code),
      group.rows.map((row) => row[0]),
    );
  }
});

test("work units preserve a sole metric precision and refuse ambiguous or fractional pieces", () => {
  const m = { id: "area", symbol: "М2.", scale: 2 };
  const pc = { id: "piece", symbol: "шт.", scale: 0 };
  const f = { id: "old", symbol: "шт", scale: 2 };
  assert.deepEqual(workUnit("m2", [m]), {
    unitId: m.id,
    symbol: m.symbol,
    scale: 2,
    conflict: false,
  });
  assert.equal(
    workUnit("m2", [m, { ...m, id: "second", symbol: "м²" }]).conflict,
    true,
  );
  assert.equal(workUnit("pc", [f, pc]).unitId, pc.id);
  assert.equal(workUnit("pc", [f]).conflict, true);
  assert.equal(
    workUnit("pc", [pc, { ...pc, id: "other", symbol: "даана" }]).conflict,
    true,
  );
});

test("accepted floor is inclusive, stale revisions cannot overwrite it", () => {
  const accepted = amount("60.000001");
  assert.throws(
    () => reviseLine(line, 3, accepted, amount("60")),
    /BELOW_ACCEPTED/,
  );
  assert.throws(
    () => reviseLine(line, 3, accepted, amount("0")),
    /BELOW_ACCEPTED/,
  );
  assert.throws(() => reviseLine(line, 2, accepted, line), /VERSION_CONFLICT/);
  assert.deepEqual(reviseLine(line, 3, accepted, accepted), {
    ...accepted,
    revision: 4,
  });
  assert.equal(line.revision, 3);
});

test("AT-03 only the newly approved revision permits expansion", () => {
  const used = amount("80");
  checkAllocation(line, used, amount("20"));
  assert.throws(
    () => checkAllocation(line, used, amount("21")),
    /PLAN_EXCEEDED/,
  );
  checkAllocation(
    reviseLine(line, 3, amount("60"), amount("101")),
    used,
    amount("21"),
  );
  assert.throws(
    () => checkAllocation(line, used, amount("0")),
    /INVALID_QUANTITY/,
  );
});

test("AT-41 zero plan has no percentage and quantities cannot cross scopes or units", () => {
  assert.equal(progressRatio(amount("0"), amount("0")), null);
  assert.deepEqual(progressRatio(line, amount("25.5")), {
    numerator: 25500000n,
    denominator: 100000000n,
  });
  for (const key of [
    "tenantId",
    "projectId",
    "lineId",
    "zoneId",
    "workTypeId",
    "unitId",
  ]) {
    const other = { ...line, [key]: "other" };
    assert.throws(() => progressRatio(line, other), /PLAN_BASIS_MISMATCH/);
    assert.throws(
      () => reviseLine(line, 3, line, other),
      /PLAN_BASIS_MISMATCH/,
    );
    assert.throws(
      () => checkAllocation(line, other, amount("1")),
      /PLAN_BASIS_MISMATCH/,
    );
  }
});

test("no binary rounding, excess precision or malformed decimal input", () => {
  const large = amount("9007199254740993.000001");
  assert.throws(
    () => reviseLine(large, 3, large, amount("9007199254740993")),
    /BELOW_ACCEPTED/,
  );
  for (const bad of ["-1", "1e2", "1,2", "1.0000001", " 1", "", "NaN"])
    assert.throws(() => progressRatio(line, amount(bad)), /INVALID_/);
  assert.throws(
    () => progressRatio(line, { ...line, scale: 2 }),
    /PLAN_BASIS_MISMATCH/,
  );
});

const reservation = {
  assignmentId: "a",
  brigadeId: "crew-a",
  retained: amount("60"),
  accepted: amount("20"),
  pending: amount("5.000001"),
};

test("AT-03 counts accepted work once across closed and current assignments", () => {
  const second = {
    ...reservation,
    assignmentId: "b",
    retained: amount("15"),
    accepted: amount("5"),
    pending: amount("0"),
  };
  // 30 accepted (including 5 closed) + 40 + 10 outstanding = 80.
  const check = (q: string) =>
    checkAssignmentCapacity(
      line,
      amount("30"),
      [reservation, second],
      amount(q),
    );
  check("20");
  assert.throws(() => check("20.000001"), /PLAN_EXCEEDED/);
  assert.throws(() => check("0"), /INVALID_QUANTITY/);
  assert.throws(
    () =>
      checkAssignmentCapacity(
        line,
        amount("24"),
        [reservation, second],
        amount("1"),
      ),
    /INCONSISTENT_BALANCE/,
  );
  assert.throws(
    () =>
      checkAssignmentCapacity(
        line,
        amount("40"),
        [reservation, reservation],
        amount("1"),
      ),
    /DUPLICATE_ASSIGNMENT/,
  );
});

test("AT-30 retains accepted and pending work and requires material clearance", () => {
  checkHandover(line, reservation, "crew-b", amount("34.999999"), "CLEARED");
  assert.throws(
    () => checkHandover(line, reservation, "crew-b", amount("35"), "CLEARED"),
    /HANDOVER_EXCEEDED/,
  );
  for (const state of ["OPEN", "UNKNOWN"] as const)
    assert.throws(
      () => checkHandover(line, reservation, "crew-b", amount("1"), state),
      /MATERIAL_RECONCILIATION_REQUIRED/,
    );
  assert.throws(
    () => checkHandover(line, reservation, "crew-a", amount("1"), "CLEARED"),
    /INVALID_BRIGADE/,
  );
});

test("handover rejects mixed scopes and impossible submission balances", () => {
  for (const key of [
    "tenantId",
    "projectId",
    "zoneId",
    "lineId",
    "unitId",
    "workTypeId",
  ])
    assert.throws(
      () =>
        checkHandover(
          line,
          reservation,
          "crew-b",
          { ...amount("1"), [key]: "other" },
          "CLEARED",
        ),
      /PLAN_BASIS_MISMATCH/,
    );
  assert.throws(
    () =>
      checkHandover(
        line,
        { ...reservation, pending: amount("41") },
        "crew-b",
        amount("1"),
        "CLEARED",
      ),
    /INCONSISTENT_BALANCE/,
  );
});
