import test from "node:test";
import assert from "node:assert/strict";
import {
  measure,
  phase,
  progressWidth,
  returnedVolume,
  sumVolume,
} from "../apps/web/src/app/projects/progress.ts";
const line = (quantity, accepted, workTypeId = "A") => ({
  id: "line",
  deadline: "2027-05-02",
  quantity,
  accepted,
  workTypeId,
});
test("AT-41: missing, zero and heterogeneous plans have no common percentage", () => {
  for (const rows of [
    [],
    [line("0", "0")],
    [line("1", null)],
    [line("1", "2")],
    [line("1", "1"), line("1", "1", "B")],
  ])
    assert.equal(measure(rows), null);
});
test("AT-41: exact volume ratio, no rounding up to completion", () => {
  assert.equal(
    measure([line("2.50", "1.25"), line("7.5", "1")]).percent,
    "22,5%",
  );
  assert.equal(
    measure([line("10000000000000000000", "9999999999999999999")]).percent,
    "99,9%",
  );
  assert.equal(measure([line("0.01", "0.010")]).percent, "100%");
});
test("AT-41: assignment and start never contribute to acceptance", () => {
  const open = [line("100", "0")],
    today = "2027-05-01";
  const job = { deadline: today, state: "ASSIGNED", obstacle: null };
  const jobs = new Map([["line", [job]]]);
  assert.equal(phase(open, jobs, today), 3);
  job.state = "IN_PROGRESS";
  assert.equal(phase(open, jobs, today), 4);
  assert.equal(measure(open).percent, "0%");
  assert.equal(phase(open, jobs, "2027-05-02"), 5);
  job.obstacle = "blocked";
  assert.equal(phase(open, jobs, today), 6);
  assert.equal(phase([line("1", "1")], jobs, today), 7);
});

test("Work rows retain decimal precision and floor incomplete bars", () => {
  assert.equal(
    progressWidth("9007199254740992.99", "9007199254740993"),
    "99.9%",
  );
  assert.equal(progressWidth("0.3", "1.20"), "25%");
  assert.equal(progressWidth("0", "0"), "0%");
  assert.equal(progressWidth("10", "9"), "0%");
  assert.equal(progressWidth("1.0", "1"), "100%");
});

test("ROLE-ACCEPTANCE-03: exact returned amounts and independent corrections", () => {
  assert.equal(returnedVolume("80", "60"), "20");
  assert.equal(
    returnedVolume("100000000000000000.05", "100000000000000000"),
    "0.05",
  );
  assert.equal(sumVolume(["60", "19.95", "0.05"]), "80");
  assert.equal(sumVolume([]), "0");
  assert.equal(sumVolume(["0.1", "0.2"]), "0.3");
  for (const invalid of ["", "-1", "80", "80.01", "0.0", "0", "1e3", "12."])
    assert.equal(returnedVolume("80", invalid), null);
});
