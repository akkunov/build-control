import {
  checkAmount,
  inspection,
} from "../apps/web/src/app/storage/supply/quantities.ts";
import test from "node:test";
import {
  identities,
  measurements,
  readSheet,
} from "../apps/web/src/app/storage/inventory/sheet.ts";
import { inventoryLabels } from "../apps/web/src/app/storage/inventory/labels.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  shipmentFilter,
  shipmentStatus,
} from "../apps/web/src/app/storage/supply/shipment-balance.ts";
import { supplyDocumentHref } from "../apps/web/src/app/storage/supply-document.ts";
import {
  inspectionFor,
  reviewHref,
} from "../apps/web/src/app/work/review-links.ts";
import { shiftDocuments } from "../apps/web/src/app/profile/shift.ts";
import {
  onTab,
  receiptStatus,
  searchNotices,
  stamp,
} from "../apps/web/src/app/inbox/warehouse-events.ts";

test("Warehouse receipts require all the displayed versions, including the overdue flag", () => {
  const count = {
    kind: "COUNT",
    caseId: randomUUID(),
    version: 1,
    overdue: false,
    read: true,
  };
  const equipment = {
    ...count,
    kind: "SAFETY",
    caseId: randomUUID(),
    urgent: true,
  };
  const requested = [count, equipment].map(stamp);
  assert.equal(receiptStatus([equipment, count], requested), "saved");
  assert.equal(
    receiptStatus([count, { ...equipment, read: false }], requested),
    "pending",
  );
  assert.equal(receiptStatus([count], requested), "changed");
  for (const change of [
    { version: 2 },
    { overdue: true },
    { caseId: randomUUID() },
    { kind: "COUNT_ACTIVE" },
  ]) {
    assert.equal(
      receiptStatus(
        [
          { ...equipment, read: false },
          { ...count, ...change },
        ],
        requested,
      ),
      "changed",
    );
  }
});

test("Reading a safety warning keeps it actionable and does not turn transit into a task", () => {
  const read = { read: true, urgent: true, kind: "SAFETY" };
  assert.equal(onTab(read, "read"), true);
  assert.equal(onTab(read, "unread"), false);
  assert.equal(onTab(read, "action"), true);
  const outgoing = {
    read: false,
    urgent: false,
    overdue: false,
    kind: "OUTGOING",
  };
  assert.equal(onTab(outgoing, "action"), false);
  assert.equal(onTab(outgoing, "unread"), true);
  assert.equal(onTab({ ...outgoing, kind: "INCOMING" }, "action"), true);
  assert.equal(
    onTab({ ...outgoing, kind: "DISPATCH", overdue: true }, "action"),
    true,
  );
});

test("Warehouse search intersects location, project, kind, risk and localized document text", () => {
  const event = {
    warehouseId: randomUUID(),
    projectId: randomUUID(),
    kind: "CASE",
    urgent: false,
    context: { document: "АКТ-027" },
  };
  const items = [
    event,
    { ...event, warehouseId: randomUUID() },
    { ...event, projectId: randomUUID() },
    { ...event, kind: "COUNT" },
  ];
  const query = {
    warehouse: event.warehouseId,
    project: event.projectId,
    kind: event.kind,
    risks: false,
    search: "  акт-027 ",
  };
  const find = (patch) =>
    searchNotices(items, { ...query, ...patch }, () => "Карантин");
  assert.deepEqual(find({}), [event]);
  assert.deepEqual(find({ risks: true }), []);
  assert.deepEqual(find({ search: "карантин" }), [event]);
  assert.deepEqual(find({ search: "АКТ-999" }), []);
});

test("The warehouse shift resolves a document by assignment, register and ID, never the printed number", () => {
  const warehouseId = randomUUID(),
    id = randomUUID(),
    projectId = randomUUID();
  const item = {
    id,
    warehouseId,
    projectId,
    source: "REQUEST",
    kind: "ISSUE",
    document: "Акт 9",
  };
  const reservation = {
    warehouseId,
    projectId,
    kind: "RESERVE",
    caseId: id,
    subject: "Заявка № 3911",
  };
  const events = [
    reservation,
    { ...reservation, warehouseId: randomUUID() },
    { ...reservation, caseId: randomUUID() },
    { ...reservation, kind: "ESCALATED" },
  ];
  const { documents } = shiftDocuments([item], events, {});
  assert.deepEqual(documents, [{ item, event: reservation }]);
  assert.equal(
    shiftDocuments([item], events, { search: " 3911 " }).documents.length,
    1,
  );
  assert.equal(
    shiftDocuments([item], events, { warehouseId: randomUUID() }).documents
      .length,
    0,
  );
  assert.equal(
    shiftDocuments([item], events, { projectId: randomUUID() }).documents
      .length,
    0,
  );
  assert.equal(
    shiftDocuments([item], events.slice(1), {}).documents[0].event,
    undefined,
  );
});

test("The warehouse shift distinguishes outgoing custody from dispatch and inbound receipt", () => {
  const warehouseId = randomUUID();
  const events = ["INCOMING", "OUTGOING", "DISPATCH", "ESCALATED", "CASE"].map(
    (kind) => ({ warehouseId, kind, caseId: randomUUID() }),
  );
  events[2].caseId = events[1].caseId;
  const items = ["RECEIVE", "TRANSIT", "TRANSIT", "CASE", "CASE"].map(
    (kind, i) => ({
      warehouseId,
      id: events[i].caseId,
      kind,
      source: ["MOVEMENT", "MOVEMENT", "DISPATCH", "CASE", "CASE"][i],
    }),
  );
  const shift = shiftDocuments(items, [...events].reverse(), { warehouseId });
  assert.deepEqual(
    shift.documents.map((row) => row.event),
    events,
  );
  assert.deepEqual(shift.controls, []);
});

test("Inspection and count controls remain visible after reading and honor both location filters", () => {
  const warehouseId = randomUUID(),
    projectId = randomUUID();
  const inspection = {
    warehouseId,
    projectId,
    caseId: randomUUID(),
    kind: "SAFETY",
    read: true,
    subject: "Дрель ИНВ-14",
  };
  const count = {
    warehouseId,
    caseId: randomUUID(),
    kind: "COUNT_ACTIVE",
    context: { document: "СВ-042" },
  };
  const events = [
    inspection,
    count,
    { ...inspection, warehouseId: randomUUID() },
    { ...inspection, kind: "CLOSURE", warehouseId: null },
  ];
  const find = (query) =>
    shiftDocuments([], events, { warehouseId, ...query }).controls;
  assert.deepEqual(find({}), [inspection, count]);
  assert.deepEqual(find({ projectId }), [inspection]);
  assert.deepEqual(find({ search: "инв-14" }), [inspection]);
  assert.deepEqual(find({ search: "св-042" }), [count]);
  assert.deepEqual(find({ search: "св-042", projectId }), []);
});

function inventoryFixture(language = "ru") {
  const assetId = randomUUID(),
    materialId = randomUUID();
  const lines = [
    {
      materialId: randomUUID(),
      assetId: null,
      name: "Цемент",
      unit: "меш.",
      scale: 0,
      number: null,
    },
    {
      materialId,
      assetId,
      name: "Дрель",
      unit: "шт.",
      scale: 0,
      number: "КОМ-123",
    },
  ];
  return {
    l: inventoryLabels[language],
    active: { lines },
    key: randomUUID(),
    stamp: "count:zone:3",
    canWork: true,
    stock: {
      countMaterials: [
        {
          id: materialId,
          individual: true,
          name: "Дрель",
          scale: 0,
          unit: "шт.",
        },
        {
          id: randomUUID(),
          individual: false,
          name: "Грунтовка",
          unit: "л",
          scale: 3,
        },
      ],
    },
  };
}
test("WH sheets keep explicit zero and exact quantities and reject missing or fractional bags", () => {
  const m = inventoryFixture(),
    f = { values: ["0", "0"], extra: [] };
  assert.deepEqual(
    measurements(m, f).map((x) => x.actual),
    ["0", "0"],
  );
  for (const v of ["", "0.5", "-1", "2e2"])
    assert.equal(typeof measurements(m, { ...f, values: [v, "0"] }), "string");
  const extra = {
    material: m.stock.countMaterials[1].id,
    asset: "",
    actual: "92345678912345678,125",
    note: " У двери ",
  };
  const output = measurements(m, { ...f, extra: [extra] }).at(-1);
  assert.equal(output.actual, "92345678912345678.125");
  assert.equal(output.findingNote, "У двери");
  assert.equal(
    typeof measurements(m, { ...f, extra: [{ ...extra, actual: "0" }] }),
    "string",
  );
});
test("WH sheets check a tool number and kit, detecting duplicates in both languages", () => {
  for (const language of ["ru", "ky"]) {
    const m = inventoryFixture(language),
      f = {
        values: ["1", "1"],
        extra: [],
        serials: ["", "ком-123"],
        kits: [false, true],
      };
    assert.equal(measurements(m, f)[1].checkedNumber, "ком-123");
    assert.ok(measurements(m, { ...f, kits: [] }).includes(m.l.wrongNumber));
    assert.ok(
      measurements(m, { ...f, serials: ["", "ДРУГОЙ"] }).includes(
        m.l.wrongNumber,
      ),
    );
    const extra = {
      material: m.stock.countMaterials[0].id,
      actual: "1",
      asset: " КОМ-123 ",
    };
    assert.equal(measurements(m, { ...f, extra: [extra] }), m.l.duplicate);
    const found = measurements(m, {
      ...f,
      extra: [{ ...extra, asset: "КОМ-456" }],
    })[2];
    assert.equal(found.foundNumber, "КОМ-456");
    assert.equal(found.assetId, null);
  }
});
test("WH drafts never shift measurements after reordering, accepting stale versions or losing scope", () => {
  const m = inventoryFixture();
  const draft = {
    stamp: m.stamp,
    rows: identities(m),
    values: ["2", "0"],
    extra: [],
    doc: "QA",
    reason: "QA",
  };
  const stored = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: { getItem: (key) => (key === m.key ? JSON.stringify(draft) : null) },
  });
  try {
    assert.deepEqual(readSheet(m).values, ["2", "0"]);
    assert.equal(readSheet({ ...m, stamp: "count:zone:4" }), "stale");
    assert.equal(readSheet({ ...m, canWork: false }), "stale");
    assert.equal(
      readSheet({ ...m, active: { lines: m.active.lines.toReversed() } }),
      "stale",
    );
    assert.equal(readSheet({ ...m, key: randomUUID() }), null);
  } finally {
    if (stored) Object.defineProperty(globalThis, "sessionStorage", stored);
    else delete globalThis.sessionStorage;
  }
});
import {
  dispatchKey,
  equipmentKey,
  matchesDraft,
  movementKey,
} from "../apps/web/src/app/storage/transfers/draft-keys.ts";
import {
  splitStock,
  flagged,
  reportTime,
} from "../apps/web/src/app/reports/measures.ts";
test("WH report cutoffs use an explicit 24-hour local time with optional seconds", () => {
  assert.equal(reportTime(""), undefined);
  assert.equal(reportTime("00:00"), "00:00:00");
  assert.equal(reportTime(" 15:41 "), "15:41:00");
  assert.equal(reportTime("23:59:59"), "23:59:59");
  for (const raw of ["15", "12:60", "24:00", "00:00:60", "03:41 PM", "15:41Z"])
    assert.equal(reportTime(raw), null);
});
import {
  subtractVolume,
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
test("WH profile recognizes versioned equipment drafts only in their workspace", () => {
  const d = { role: "WH", draftKey: "scoped" };
  const loan = { id: randomUUID(), version: 2 };
  const tool = {
    assetId: randomUUID(),
    locationId: randomUUID(),
    technicalVersion: 0,
    version: 3,
  };
  const move = { ...loan, direction: "RETURN", number: "A-1", checks: [{}] };
  const suffix = (key) => key.slice(d.draftKey.length + 1);
  const request = { kind: "REQUEST_RETURN", loan };
  const early = suffix(equipmentKey(d, request));
  const service = suffix(equipmentKey(d, { kind: "REPORT_FAULT", tool }));
  const mismatch = suffix(movementKey(d, { kind: "REPORT_MISMATCH", move }));
  const dispatch = suffix(dispatchKey(d, loan, { holdId: randomUUID() }));
  for (const key of [early, service, mismatch]) {
    assert.ok(matchesDraft("equipment", key));
    assert.ok(!matchesDraft("equipment", key + ":untrusted"));
    assert.ok(!matchesDraft("tools", key));
  }
  assert.ok(matchesDraft("issue", dispatch));
  assert.ok(!matchesDraft("equipment", dispatch));
  assert.ok(
    matchesDraft(
      "quarantine",
      "REPORT_CASE:" + tool.locationId + "/" + randomUUID() + "/",
    ),
  );
  assert.ok(!matchesDraft("equipment", "REQUEST_RETURN:untrusted:2"));
  assert.equal(equipmentKey({ ...d, role: "BRG" }, request), undefined);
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

test("WH 016/037: partial issue keeps 4 held and 18 physically present", () => {
  const basis = { unit: "меш.", scale: 0, individual: false };
  assert.deepEqual(checkAmount("8", "12", basis), { value: "8", left: "4" });
  assert.equal(subtractVolume("26", "8"), "18");
  assert.equal(subtractVolume("26", "12"), "14");
  assert.equal(subtractVolume("26", "20"), "6");
  assert.equal(checkAmount("13", "12", basis).error, "excess");
  for (const raw of ["0", "-1", "+1", "1e1", "6.5", "6,5", "0.0", "00.1", " "])
    assert.equal(checkAmount(raw, "14", basis).error, "invalid");
});
test("WH 050/067: delivered, good, isolated and outstanding quantities do not overlap", () => {
  const move = { unit: "меш.", scale: 0, individual: false, remaining: "10" };
  assert.deepEqual(inspection("9", "1", move), {
    good: "8",
    damaged: "1",
    remaining: "1",
  });
  assert.deepEqual(inspection("8", "1", move), {
    good: "7",
    damaged: "1",
    remaining: "2",
  });
  assert.deepEqual(inspection("10", "", move), {
    good: "10",
    damaged: "0",
    remaining: "0",
  });
  assert.deepEqual(inspection("1", "1", move), {
    good: "0",
    damaged: "1",
    remaining: "9",
  });
  assert.equal(inspection("9", "10", move).error, "invalidDamage");
  assert.equal(inspection("11", "", move).error, "excess");
  assert.equal(
    inspection("2", "0", { ...move, remaining: "1" }).error,
    "excess",
  );
  assert.equal(subtractVolume("290", "5"), "285");
});
test("WH: quantities respect unit precision and retain all digits", () => {
  const unit = { unit: "л", scale: 3, individual: false };
  assert.deepEqual(inspection("5,6", "0,125", { ...unit, remaining: "6" }), {
    good: "5.475",
    damaged: "0.125",
    remaining: "0.4",
  });
  assert.equal(checkAmount("1.0001", "2", unit).error, "invalid");
  for (const symbol of ["шт", "шт.", "даана"])
    assert.equal(
      checkAmount("0.1", "2", { ...unit, unit: symbol }).error,
      "invalid",
    );
  assert.equal(
    checkAmount("0.5", "1", { ...unit, individual: true }).error,
    "invalid",
  );
  assert.equal(
    checkAmount("9007199254740993.875", "9007199254740994", unit).left,
    "0.125",
  );
});

test("FLOWS 1-4 and 8: partial acceptance, the correction, plan changes and retained work stay distinct", () => {
  const wall = { workTypeId: randomUUID(), unit: "м²", quantity: "240" };
  const progress = (values) =>
    measure([{ ...wall, accepted: sumVolume(values) }]);
  assert.equal(progress(["100", "60"]).accepted, "160");
  assert.equal(progress(["100", "60", "20"]).percent, "75%");
  assert.equal(progress(["100"]).percent, "41,6%");
  assert.equal(
    measure([{ ...wall, quantity: "264", accepted: "100" }]).percent,
    "37,8%",
  );
  assert.equal(
    measure([
      { ...wall, accepted: "100" },
      { ...wall, unit: "шт", accepted: "16" },
    ]),
    null,
  );
  assert.equal(subtractVolume("60", sumVolume(["10", "5"])), "45");
  assert.equal(
    measure([
      { ...wall, quantity: "15", accepted: "10" },
      { ...wall, quantity: "45", accepted: "0" },
    ]).accepted,
    "10",
  );
});
test("FLOWS 5: an isolated receipt is part of the received amount and incomplete deliveries remain in transit", () => {
  const row = { received: "8.000000", damaged: "1", remaining: "2", lost: "0" };
  assert.equal(subtractVolume(row.received, row.damaged), "7");
  assert.equal(shipmentStatus(row), "partial");
  assert.equal(shipmentFilter(row, "travel"), true);
  assert.equal(shipmentFilter(row, "accepted"), false);
  const closed = { ...row, remaining: "0", received: "10" };
  assert.equal(shipmentStatus(closed), "partialIsolation");
  assert.equal(shipmentFilter(closed, "accepted"), true);
  assert.equal(shipmentStatus({ ...closed, damaged: "10" }), "damaged");
  assert.equal(shipmentStatus({ ...closed, lost: "2" }), "shipmentLoss");
  assert.equal(shipmentFilter({ ...closed, lost: "2" }, "accepted"), false);
  assert.equal(
    shipmentStatus({ ...closed, received: "0.000002", damaged: "0.000001" }),
    "partialIsolation",
  );
});
test("FLOWS 6: a pending expense cannot send the crew to technical acceptance", () => {
  const tenant = randomUUID(),
    report = { kind: "EXPENSE", id: randomUUID() },
    work = { kind: "ACCEPT", id: randomUUID() };
  assert.equal(inspectionFor({ checks: [report] }), undefined);
  assert.equal(inspectionFor({ checks: [report, work] }), work);
  const link = reviewHref(tenant, report);
  assert.ok(link.includes("&view=expense&document=" + report.id + "#verify"));
  assert.ok(
    reviewHref(tenant, { ...report, kind: "CLARIFY" }).endsWith("#clarify"),
  );
  assert.ok(
    reviewHref(tenant, work).endsWith("&view=acceptance#inspect-" + work.id),
  );
  assert.equal(reviewHref(tenant, { ...work, kind: "EXTRA" }), undefined);
});
test("FLOWS 7 and 10: route returns and issues to the correct role register even for equal IDs", () => {
  const tenant = randomUUID(),
    id = randomUUID();
  for (const [role, source, view, tab] of [
    ["WH", "MOVEMENT", "transfers", "moves"],
    ["WH", "DISPATCH", "issue", "transit"],
    ["BRG", "MOVEMENT", "tools", "handover"],
    ["BRG", "DISPATCH", "supplies", "deliveries"],
    ["ENG", "DISPATCH", "materials", "dispatch"],
    ["ENG", "REQUEST", "materials", "requests"],
    ["BRG", "REQUEST", "supplies", "orders"],
    ["WH", "REQUEST", "reserve", "requests"],
  ]) {
    const url = new URL(
      supplyDocumentHref(tenant, role, { id, source }),
      "https://example.invalid",
    );
    assert.equal(url.searchParams.get("tenant"), tenant);
    assert.equal(url.searchParams.get("document"), id);
    assert.equal(url.searchParams.get("view"), view);
    assert.equal(url.hash, "#" + tab);
  }
});
