import test from "node:test";
import assert from "node:assert/strict";
import { splitStock, flagged } from "../apps/web/src/app/reports/measures.ts";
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
const position = (fields) => ({
  measures: Object.entries(fields).map(([key, value]) => ({ key, value })),
});
test("OPS-20: free and reserved do not count a hold twice, including at high precision", () => {
  const row = position({
    physical: "9007199254740993.004",
    free: "9007199254740993",
    held: "0.004",
    reserved: "0.003",
  });
  const parts = splitStock(row);
  assert.deepEqual(
    parts.map((x) => x.value),
    ["9007199254740993,000", "0,003", "0,001"],
  );
  assert.deepEqual(
    splitStock(position({ physical: "2", free: "1.5", reserved: "0.5" })).map(
      (x) => x.width,
    ),
    ["7500", "2500"],
  );
  for (const input of [
    { physical: "0", free: "0", reserved: "0" },
    { physical: "8", free: "7", reserved: "2" },
    { physical: "8", free: null, reserved: "2" },
  ])
    assert.deepEqual(splitStock(position(input)), []);
});
test("OPS-20: distinguish extra consumption, count shortages and outstanding tools", () => {
  for (const [value, over, diff] of [
    [null, false, false],
    ["0.000", false, false],
    ["-0.001", false, true],
    ["0.001", true, true],
  ]) {
    const row = position({ deviation: value, loan: value });
    assert.equal(flagged(row, "R04"), over);
    assert.equal(flagged(row, "R05"), diff);
    assert.equal(flagged(row, "R06"), over);
  }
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

import {
  blank as emptySelection,
  dateText,
  makeBoard,
  matches,
  timing,
  todayAt,
} from "../apps/web/src/app/requests/queue-model.ts";
import { queueLabels } from "../apps/web/src/app/requests/queue-labels.ts";

test("OPS-21: Bishkek has a single day boundary for deadline and overdue filters", () => {
  const last = todayAt("2026-12-31T17:59:59Z"),
    first = todayAt("2026-12-31T18:00:00Z");
  assert.equal(last, "2026-12-31");
  assert.equal(first, "2027-01-01");
  assert.equal(timing(first, last), "tomorrow");
  assert.equal(timing(last, first), "late");
  assert.equal(timing(first, first), "today");
  assert.equal(timing(null, first), "without");
  assert.equal(dateText(first), "01.01.2027");
});
test("OPS-21: notification replay never duplicates an approval or promotes a safety alert", () => {
  const line = {
    name: "Цемент",
    quantity: "9007199254740993.001",
    unit: "г",
    extra: "0.001",
  };
  const order = {
    id: "request",
    state: "REVIEW",
    canDecide: true,
    lines: [line],
    recipient: "Мастер",
    project: "Ак-Бура",
    due: "2026-12-31",
  };
  const input = {
    tenant: "T",
    orders: [order],
    home: { tasks: [] },
    transfers: { cases: [], movements: [] },
    notices: [
      { caseId: "request", kind: "DEMAND" },
      { caseId: "instrument", kind: "SAFETY", urgent: true, read: false },
      { caseId: "instrument", kind: "SAFETY", urgent: true, read: true },
    ],
  };
  for (const labels of Object.values(queueLabels)) {
    const b = makeBoard(input, labels);
    assert.equal(b.pending.length, 1);
    assert.equal(b.watching.length, 1);
    assert.ok(b.pending[0].title.includes("9007199254740993,001"));
    assert.ok(
      matches(
        b.pending[0],
        {
          ...emptySelection,
          search: "цЕМЕНТ",
          crew: "Мастер",
          site: "Ак-Бура",
          when: "late",
        },
        "2027-01-01",
      ),
    );
    assert.ok(
      !matches(
        b.pending[0],
        { ...emptySelection, site: "Другой" },
        "2027-01-01",
      ),
    );
    const asked = makeBoard(
      {
        ...input,
        orders: [{ ...order, replyBy: "2027-01-01", canDecide: false }],
      },
      labels,
    );
    assert.equal(asked.pending.length, 0);
    assert.equal(asked.waiting[0].date, "2027-01-01");
    assert.equal(asked.waiting[0].href, b.pending[0].href);
  }
});
test("OPS-21: local resolution stays separate from independent review and a director decision", () => {
  const closed = {
    id: "local",
    stage: "CLOSED",
    reviewers: [],
    history: [{ action: "CLOSE_CASE", at: "22.01.2027 07:00" }],
  };
  const reviewed = {
    id: "independent",
    stage: "RESOLUTION_APPROVED",
    canPost: true,
    reviewers: [],
    history: [{ action: "APPROVE", at: "31.12.2026 21:45" }],
  };
  const input = {
    tenant: "A",
    orders: [],
    home: { tasks: [] },
    transfers: { cases: [closed, reviewed], movements: [] },
    notices: [{ kind: "RESOLVED", caseId: "local" }],
  };
  const result = makeBoard(input, queueLabels.ru);
  assert.deepEqual(
    result.pending.map((n) => n.id),
    ["independent"],
  );
  assert.deepEqual(
    result.local.map((n) => n.date),
    ["2027-01-22"],
  );
  assert.equal(result.history[0].date, "2026-12-31");
  assert.match(result.history[0].href, /source=independent&group=EXCEPTION/);
});
