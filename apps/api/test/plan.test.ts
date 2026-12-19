import { test } from "node:test";
import assert from "node:assert/strict";
import {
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
