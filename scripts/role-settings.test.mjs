import test from "node:test";
import assert from "node:assert/strict";
import {
  directoryPeople,
  previewLimit,
  committedShare,
  periodState,
  sameScope,
  supports,
} from "../apps/web/src/app/access/access-model.ts";
test("DIR-15 groups roles by membership, keeps homonyms and responsibility after revocation", () => {
  const base = { id: "1", label: "A", role: "ENG", active: true };
  const a = {
    membershipId: "1",
    role: "ENG",
    kind: "project",
    resourceId: "p",
    active: false,
  };
  const b = { ...a, active: true, role: "WH", kind: "warehouse" };
  const [first, second] = directoryPeople({
    members: [base, { ...base, role: "WH" }, { ...base, id: "2" }],
    assignments: [a, b],
    resources: [{ kind: "project", id: "p" }],
    foremen: new Map([["p", "1"]]),
  });
  assert.deepEqual(first.roles, ["ENG", "WH"]);
  assert.deepEqual(first.grants, [b]);
  assert.equal(first.responsible.length, 1);
  assert.deepEqual(second.responsible, []);
  assert.equal(sameScope(a, b), false);
  assert.equal(sameScope(a, { ...a, role: "WH" }), false);
  assert.equal(sameScope(a, { ...a, membershipId: "2" }), false);
  assert.equal(sameScope(a, { ...a, active: true }), true);
  assert.equal(supports("BRG", "crew"), true);
  assert.equal(supports("WH", "crew"), false);
});
test("DIR-15 exact limit, outstanding commitments, quantities and zero", () => {
  const sample = {
    baseline: "50",
    absolute: "60",
    percent: "10",
    used: "20",
    quantity: "36",
  };
  const check = (patch) => previewLimit({ ...sample, ...patch });
  assert.deepEqual(check({}), { cap: "55", left: "35", outcome: "review" });
  assert.equal(check({ quantity: "35" }).outcome, "within");
  assert.equal(check({ quantity: "35,000001" }).outcome, "review");
  assert.equal(check({ absolute: "52" }).left, "32");
  assert.equal(check({ used: "56" }).left, "0");
  for (const k of ["baseline", "percent", "absolute"])
    assert.equal(check({ [k]: "0" }).outcome, "zero");
  assert.equal(check({ quantity: "0" }), undefined);
  assert.equal(check({ percent: "1.0000001" }), undefined);
  assert.equal(check({ used: "-1" }), undefined);
  assert.equal(
    check({ baseline: "0.000003", used: "0", quantity: "0.000004" }).outcome,
    "review",
  );
  assert.equal(
    check({
      baseline: "999999999999999999",
      absolute: "999999999999999999",
      used: "999999999999999998.999999",
      quantity: "0.000001",
    }).left,
    "0.000001",
  );
});
test("DIR-15 validity includes start, excludes end, intersects accounting period", () => {
  const rule = {
    subject: "material",
    from: "2026-01-01",
    until: "2026-02-01",
    periodStart: "2026-01-05",
    periodEnd: "2026-01-31",
  };
  assert.equal(periodState(rule, Date.parse("2026-01-04")), "later");
  assert.equal(periodState(rule, Date.parse("2026-01-05")), "live");
  assert.equal(periodState(rule, Date.parse("2026-01-31")), "expired");
  assert.equal(
    periodState({ ...rule, subject: "scope" }, Date.parse("2026-01-31")),
    "live",
  );
  assert.equal(
    periodState({ ...rule, until: rule.periodStart }, Date.now()),
    "noOverlap",
  );
});

test("ENG period utilization uses exact units including large amounts and zero", () => {
  assert.equal(committedShare("20", "55"), "36%");
  assert.equal(committedShare("0", "0"), undefined);
  assert.equal(committedShare("71", "55"), "100%");
  assert.equal(
    committedShare("999999999999999999.999998", "999999999999999999.999999"),
    "99%",
  );
});
