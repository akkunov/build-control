import assert from "node:assert/strict";
export async function exercise(send, read, uuid, page, origin, tenant, roles) {
  const dir = "dir",
    eng = "eng",
    brg = "brg",
    wh = "wh",
    central = "wh-central";
  const date = "2099-06-01",
    reason = "Сверка по акту";
  const { members } = await send(dir, "access/directory");
  const member = (label) => members.find((m) => m.label === "QA " + label).id;
  const leaderId = member("BRG"),
    foremanId = member("ENG"),
    keeper = member("WH"),
    receiver = member("Central");
  const route = (name) => "projects/" + name + "/command";
  const grant = (role, membershipId, kind, resourceId) =>
    send(dir, "access/assignment", {
      role,
      membershipId,
      kind,
      resourceId,
      active: true,
      reason,
      policies: [],
      expectedVersion: 0,
      generation: null,
    });
  const project = (body, role = dir, status = 200) =>
    send(role, "projects/command", body, status);
  const { projectId } = await project({
    kind: "CREATE",
    name: "ЖК «Ала-Тоо»",
    address: "Бишкек",
    foremanId: null,
    layout: { blocks: 1, floors: 3, numbering: { start: 1, skipZero: true } },
  });
  const view = () => send(dir, "projects/query", { projectId });
  const floor = (await view()).nodes.filter((n) => n.level === "FLOOR").at(-1);
  const { nodeId: zoneId } = await project({
    kind: "ADD_NODE",
    level: "ZONE",
    parentId: floor.id,
    projectId,
    expectedVersion: 1,
    label: "Секция А",
  });
  await project({ kind: "ACTIVATE", projectId, expectedVersion: 2 });
  const activated = await project({
    kind: "ASSIGN_FOREMAN",
    foremanId,
    projectId,
    expectedVersion: 3,
  });
  const close = {
    kind: "CLOSE_PROJECT",
    projectId,
    expectedVersion: activated.version,
    confirmed: true,
  };
  const team = (role, body, status) =>
    send(role, route("brigades"), body, status);
  const { id: brigadeId } = await team(dir, {
    kind: "CREATE_BRIGADE",
    leaderId,
    label: "Бригада отделки",
  });
  await grant("BRG", leaderId, "crew", brigadeId);
  const plan = (body) => send(dir, route("plans"), { projectId, ...body });
  const area = await plan({ kind: "UNIT", symbol: "м²", scale: 2 });
  const { id: workTypeId } = await plan({
    kind: "WORK",
    unitId: area.id,
    label: "Отделка",
    labelKy: "Жасалгалоо",
    category: "Отделка",
    code: "LC01",
  });
  const { id: lineId } = await plan({
    kind: "APPROVE",
    workTypeId,
    zoneId,
    quantity: "100",
    deadline: date,
    note: null,
  });
  const storage = (body, role = dir, status) =>
    send(role, route("storage"), body, status);
  async function warehouse(name, holderId, projectId) {
    const { id } = await storage({
      kind: "WAREHOUSE",
      name,
      holderId,
      projectId,
    });
    await grant("WH", holderId, "warehouse", id);
    return id;
  }
  const warehouseId = await warehouse("Склад объекта", keeper, projectId);
  const depot = await warehouse("Центральный склад", receiver, null);
  async function location(type, name, holderId = keeper, house = warehouseId) {
    return (
      await storage({
        kind: "LOCATION",
        name,
        type,
        holderId,
        warehouseId: house,
        brigadeId: type === "BRIGADE" ? brigadeId : null,
      })
    ).id;
  }
  const site = await location("ZONE", "Основная зона"),
    transitId = await location("TRANSIT", "Транзит"),
    bad = await location("QUARANTINE", "Карантин"),
    target = await location("ZONE", "Приёмка", receiver, depot);
  const catalog = (body) => send(dir, "catalog/command", body);
  const { id: categoryId } = await catalog({
    kind: "CATEGORY",
    name: "Материалы объекта",
  });
  async function material(name, symbol, individual) {
    const { id: unitId } = await catalog({ kind: "UNIT", symbol, scale: 0 });
    const { id: materialId } = await catalog({
      kind: "CREATE",
      name,
      categoryId,
      unitId,
      usageType: individual ? "RETURNABLE" : "CONSUMABLE",
      trackingMode: individual ? "INDIVIDUAL" : "QUANTITY",
    });
    return { materialId, unitId, assetId: individual ? uuid() : null };
  }
  const cement = await material("Цемент", "меш.", false),
    tool = await material("Перфоратор", "шт.", true);
  const norm = (m, body) =>
    send(dir, route("norms"), {
      projectId,
      lineId,
      materialId: m.materialId,
      planRevision: 1,
      ...body,
    });
  const approved = await norm(cement, {
    kind: "APPROVE",
    level: "LINE",
    rate: "2",
    reserve: "0",
    includesLoss: false,
    verified: true,
    basis: "QA",
    materialVersion: 1,
    workVersion: 1,
    expectedVersion: 0,
  });
  const need = await norm(cement, { kind: "CALCULATE", normId: approved.id });
  const drill = await norm(tool, { kind: "MANUAL", quantity: "1", reason });
  await project(close, dir, 409);
  console.log("LC-01 PASS");
  const transfer = (role, body, status) =>
    send(role, route("transfers"), body, status);

  let countVersion = 0;
  async function count(mode, stock) {
    const event = (kind, more = {}, actor = wh) =>
      storage(
        {
          kind,
          warehouseId,
          confirmed: true,
          document: "LC-count-" + countVersion,
          reason,
          expectedVersion: countVersion++,
          ...more,
        },
        actor,
      );
    await event("START_COUNT", { mode });
    for (const [locationId, quantities] of stock) {
      await event("LOCK_ZONE", { locationId });
      const lines = quantities.map(([m, actual]) => ({
        materialId: m.materialId,
        assetId: m.assetId,
        actual,
      }));
      await event("COUNT_ZONE", { locationId, lines });
    }
    await event("CONFIRM_COUNT", {}, dir);
  }
  await count("OPENING", [
    [
      site,
      [
        [cement, "1000"],
        [tool, "1"],
      ],
    ],
    [transitId, []],
    [bad, []],
  ]);
  await transfer(wh, {
    kind: "REGISTER_ASSET",
    assetId: tool.assetId,
    materialId: tool.materialId,
    inventoryNumber: "INV-00128",
    kit: "Бур и кейс",
    locationId: site,
    document: "И-0",
    reason,
    confirmed: true,
    expectedVersion: 1,
  });
  const balance = async (location, m) => {
    const [b] = await read(
      "select physical::text,held::text,version from inventory_balance where tenant_id=$1 and location_id=$2 and material_id=$3 and asset_id is not distinct from $4::uuid",
      [location, m.materialId, m.assetId],
    );
    return b ?? { physical: "0", held: "0", version: 0 };
  };
  let crew;
  async function checkpoint(name, expected) {
    const actual = [];
    for (const location of [site, crew, transitId, bad])
      actual.push(
        location ? BigInt((await balance(location, cement)).physical) : 0n,
      );
    for (const kind of ["CONSUMPTION", "DISPOSAL"]) {
      const [r] = await read(
        "select coalesce(sum(quantity),0)::text as q from inventory_fact where tenant_id=$1 and material_id=$2 and kind=$3",
        [cement.materialId, kind],
      );
      actual.push(BigInt(r.q));
    }
    actual.push(BigInt((await balance(target, cement)).physical));
    assert.equal(
      actual.reduce((a, b) => a + b),
      1000n,
    );
    const progress = (await view()).projects[0].progress;
    actual.push(BigInt(progress?.[0]?.accepted ?? "0"));
    assert.deepEqual(actual, expected.map(BigInt), name);
    console.log(name, actual.join("/"), "PASS");
  }
  await checkpoint("LC-02", [1000, 0, 0, 0, 0, 0, 0, 0]);
  const { id: assignmentId } = await team(eng, {
    projectId,
    brigadeId,
    kind: "ASSIGN",
    lineId,
    revision: 1,
    segment: "Секция А",
    quantity: "100",
    description: "Отделка стен",
    deadline: date,
  });
  crew = await location("BRIGADE", "Бригада", leaderId);
  const task = { projectId, brigadeId, assignmentId };
  await team(brg, { ...task, kind: "ACK", expectedVersion: 1 });
  await team(brg, { ...task, kind: "START", expectedVersion: 2 });
  console.log("LC-03 PASS");
  async function reserve(m, quantity, needId) {
    const demand = (body) => send(eng, route("requests"), body);
    const claim = await demand({
      kind: "SUBMIT",
      projectId,
      assignmentId,
      recipientId: brigadeId,
      warehouseId,
      lines: [{ needId, unitId: m.unitId, quantity }],
      priority: "Обычный",
      due: date,
      reason,
    });
    const checked = await demand({
      kind: "CHECK",
      id: claim.id,
      expectedVersion: claim.version,
      reason,
    });
    if (checked.state === "REVIEW")
      await send(dir, route("requests"), {
        kind: "CONFIRM",
        id: claim.id,
        expectedVersion: checked.version,
        reason,
      });
    const line = (await send(wh, "projects/reservations/query")).lines.find(
      (l) => l.requestId === claim.id,
    );
    assert.ok(line);
    const held = await send(wh, route("reservations"), {
      kind: "RESERVE",
      assetId: m.assetId,
      lineId: line.id,
      locationId: site,
      quantity,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      expectedVersion: line.version,
    });
    return {
      kind: "DISPATCH",
      lineId: line.id,
      holdId: held.holdId,
      transitId,
      quantity,
      carrier: null,
      confirmed: true,
      document: m.assetId ? "И-1" : "М-1",
      expectedVersion: held.version,
      ...(m.assetId ? { returnDue: date } : {}),
    };
  }
  const order = await reserve(cement, "300", need.id);
  assert.equal((await balance(site, cement)).held, "300");
  await checkpoint("LC-04", [1000, 0, 0, 0, 0, 0, 0, 0]);
  const { id: dispatchId } = await transfer(wh, order);
  const delivery = (kind, expectedVersion, body, role = brg, status = 200) =>
    transfer(
      role,
      {
        kind,
        dispatchId,
        expectedVersion,
        document: "М-" + (expectedVersion + 2),
        ...body,
      },
      status,
    );
  const receipt = {
    kind: "GOOD",
    commandKey: uuid(),
    dispatchId,
    expectedVersion: 0,
    locationId: crew,
    quantity: "280",
    document: "Акт-280",
  };
  const accepted = await transfer(brg, receipt);
  assert.deepEqual(await transfer(brg, receipt), accepted);
  await checkpoint("LC-05", [700, 280, 20, 0, 0, 0, 0, 0]);
  const issue = await transfer(wh, await reserve(tool, "1", drill.id));
  await transfer(brg, {
    kind: "GOOD",
    dispatchId: issue.id,
    expectedVersion: 0,
    locationId: crew,
    quantity: "1",
    document: "И-2",
  });
  assert.equal((await balance(crew, tool)).physical, "1");
  console.log("LC-06 PASS");
  async function submit(quantity, spent, expectedVersion, correctionOf) {
    const work = await team(brg, {
      ...task,
      kind: "SUBMIT",
      quantity,
      started: "2026-01-01",
      finished: "2026-01-02",
      comment: "По заданию",
      attachmentId: null,
      expectedVersion,
      ...(correctionOf ? { correctionOf } : {}),
      consumption: [
        {
          locationId: crew,
          materialId: cement.materialId,
          quantity: spent,
          sourceId: null,
          confirmed: true,
          reason: correctionOf ? "Исправление замечаний" : null,
        },
      ],
    });
    const expense = (
      await send(eng, "projects/consumption/query", { assignmentId })
    ).reports.find((r) => r.submissionId === work.id);
    assert.ok(expense);
    assert.equal(expense.allowance, correctionOf ? "0" : "200");
    const verify = {
      kind: "VERIFY",
      reportId: expense.id,
      expectedVersion: expense.version,
      quantity: spent,
      commandKey: uuid(),
    };
    async function check(role, item) {
      return (await send(role, route("consumption"), { items: [item] }))
        .results[0];
    }
    assert.equal((await check(brg, verify)).ok, false);
    const done = await check(eng, verify);
    assert.ok(done.ok);
    assert.deepEqual(await check(eng, verify), done);
    assert.equal(done.result.excess, correctionOf ? "20" : "0");
    const review = await team(eng, {
      ...task,
      kind: "REVIEW",
      submissionId: work.id,
      accepted: correctionOf ? "20" : "80",
      segment: correctionOf ? "Исправленные 20" : "Готовые 80",
      reason: correctionOf ? "" : "Дефект отделки",
      ...(!correctionOf
        ? { defect: { due: date, action: null, photo: null } }
        : {}),
      expectedVersion: work.version,
    });
    return {
      id: work.id,
      version: review.version,
      resolve: () =>
        check(dir, {
          kind: "RESOLVE",
          reportId: expense.id,
          commandKey: uuid(),
          expectedVersion: 2,
          reason: "Проверены дополнительные работы",
        }),
    };
  }
  const original = await submit("100", "200", 3);
  await checkpoint("LC-07", [700, 80, 20, 0, 200, 0, 0, 80]);
  const correction = await submit("20", "20", original.version, original.id);
  await checkpoint("LC-08", [700, 60, 20, 0, 220, 0, 0, 100]);
  async function move(
    m,
    quantity,
    fromId,
    targetId,
    sender,
    recipient,
    loanId,
  ) {
    const doc = uuid();
    const prepared = await transfer(sender, {
      kind: "PREPARE",
      fromId,
      targetId,
      transitId,
      lineId: null,
      expectedVersion: (await balance(fromId, m)).version,
      materialId: m.materialId,
      assetId: m.assetId,
      quantity,
      document: doc,
      reason,
      ...(loanId ? { loanId } : {}),
    });
    const step = { moveId: prepared.id, reason, confirmed: true };
    const sent = await transfer(sender, {
      ...step,
      kind: "SHIP",
      document: doc + "-S",
      expectedVersion: prepared.version,
    });
    const accept = {
      ...step,
      kind: "ACCEPT",
      quantity,
      document: doc + "-A",
      expectedVersion: sent.version,
    };
    await transfer(sender, accept, 403);
    if (loanId && m.assetId) {
      await transfer(recipient, accept, 422);
      await transfer(recipient, {
        ...accept,
        check: { observed: "INV-00128", kitComplete: true, revision: 0 },
      });
    } else await transfer(recipient, accept);
  }
  await move(cement, "30", crew, site, brg, wh);
  await checkpoint("LC-09", [730, 30, 20, 0, 220, 0, 0, 100]);
  await delivery("GOOD", 1, { quantity: "5", locationId: crew });
  await delivery("DAMAGED", 2, { quantity: "5", locationId: bad, reason });
  const refusal = await delivery("REFUSE", 3, { quantity: "10", reason });
  const loss = { refusalId: refusal.id, quantity: "10", reason };
  await delivery("LOSS", 4, loss, brg, 403);
  await delivery("LOSS", 4, loss, dir);
  await delivery(
    "CLOSE",
    5,
    { reason: "Работы завершены, повторная поставка не требуется" },
    eng,
  );
  assert.ok((await correction.resolve()).ok);
  console.log("LC-10/11 PASS");
  const [loan] = await read(
    "select id from equipment_loan where tenant_id=$1 and asset_id=$2 and remaining=1",
    [tool.assetId],
  );
  assert.ok(loan);
  await move(tool, "1", crew, site, brg, wh, loan.id);
  const tech = {
    assetId: tool.assetId,
    locationId: site,
    reason,
    confirmed: true,
  };
  await transfer(dir, {
    ...tech,
    kind: "SCHEDULE_INSPECTION",
    expectedVersion: 0,
    document: "И-3",
    inspectorId: keeper,
    qualification: "Осмотр инструмента",
    due: date,
  });
  await transfer(wh, {
    ...tech,
    kind: "INSPECT_ASSET",
    expectedVersion: 1,
    document: "И-4",
    passed: true,
    nextDue: date,
  });
  assert.equal((await balance(site, tool)).physical, "1");
  console.log("LC-12 PASS");
  const stock = (a, b, c, d) => [
    [
      site,
      [
        [cement, a],
        [tool, d],
      ],
    ],
    [
      crew,
      [
        [cement, b],
        [tool, "0"],
      ],
    ],
    [
      transitId,
      [
        [cement, "0"],
        [tool, "0"],
      ],
    ],
    [bad, [[cement, c]]],
  ];
  await count("PERIODIC", stock("730", "35", "5", "1"));
  await checkpoint("LC-10–13", [730, 35, 0, 5, 220, 10, 0, 100]);
  await move(cement, "35", crew, site, brg, wh);
  const opened = await transfer(wh, {
    kind: "REPORT_CASE",
    category: "DAMAGE",
    materialId: cement.materialId,
    assetId: null,
    quantity: "5",
    locationId: bad,
    expectedVersion: (await balance(bad, cement)).version,
    document: "К-1",
    reason,
    evidence: "Проверка упаковки",
  });
  const step = (kind, expectedVersion, role, body = {}, status) =>
    transfer(
      role,
      {
        kind,
        caseId: opened.id,
        expectedVersion,
        confirmed: true,
        reason,
        document: "К-" + (expectedVersion + 1),
        ...body,
      },
      status,
    );
  await step(
    "INVESTIGATE",
    1,
    eng,
    {
      resolution: "RELOCATE",
      targetId: target,
      originalId: null,
      evidence: "Проверка области",
    },
    422,
  );
  await step("INVESTIGATE", 1, eng, {
    resolution: "RELOCATE",
    targetId: site,
    originalId: null,
    evidence: "Подтверждена пригодность пяти мешков",
  });
  await step("DECIDE_CASE", 2, eng, { approve: true }, 403);
  await step("POST_CASE", 2, wh, {}, 409);
  await step("DECIDE_CASE", 2, dir, { approve: true });
  await step("POST_CASE", 3, wh);
  await step("CLOSE_CASE", 4, wh);
  assert.equal((await balance(site, cement)).physical, "770");
  await move(cement, "770", site, target, wh, central);
  await move(tool, "1", site, target, wh, central);
  await checkpoint("LC-14", [0, 0, 0, 0, 220, 10, 770, 100]);
  assert.equal((await balance(target, tool)).physical, "1");
  const blockers = (await view()).closure.blockers.map((x) => x.category);
  assert.deepEqual([...new Set(blockers)], ["COUNT"]);
  await project(close, dir, 409);
  const { closureFlow } = await import("./role-closure-browser.mjs");
  await closureFlow({
    page,
    origin,
    tenant,
    projectId,
    roles,
    finalCount: async () => {
      await count("CLOSURE", stock("0", "0", "0", "0"));
      const current = await view();
      assert.equal(current.closure.state, "READY_TO_CLOSE");
      await project(
        { ...close, expectedVersion: current.projects[0].version },
        eng,
        403,
      );
    },
  });
  const main = page.getByRole("main");
  assert.equal((await view()).projects[0].status, "CLOSED");
  await main.getByText("Объект закрыт", { exact: true }).first().waitFor();
  if (process.env.HOME_SHOTS)
    await page.screenshot({ path: process.env.HOME_SHOTS + "/LC-15.png" });
  const [totals] = await read(
    "select sum(physical)::text as total,sum(held)::text as held from inventory_balance where tenant_id=$1 and asset_id=$2",
    [tool.assetId],
  );
  assert.deepEqual(totals, { total: "1", held: "0" });
  const audit = await read(
    "select a.operation,o.event_id from command_audit a left join command_outbox o on o.event_id=a.id where a.tenant_id=$1",
  );
  assert.ok(
    audit.some((x) => x.operation === "projects.close") &&
      audit.every((x) => x.event_id),
  );
  const forbidden =
    /payroll|salary|wage|accrual|payment|payout|finance|money|tariff|invoice/i;
  for (const row of audit) {
    assert.doesNotMatch(row.operation, forbidden);
    assert.match(
      row.operation,
      /^(access|allocation|attachment|brigades|catalog|consumption|custody|delivery|equipment|inventory|norms|plans|projects|reservation|stock|storage|supply|transfer)\./,
    );
  }
  const schema = await read(
    "select distinct table_name,column_name from information_schema.columns where table_schema='public' and $1::uuid is not null",
  );
  assert.ok(schema.some((r) => r.table_name === "inventory_fact"));
  for (const row of schema)
    assert.doesNotMatch(row.table_name + "." + row.column_name, forbidden);
  console.log("LC-15 AT-43 AT-46 PASS", audit.length, "audit/outbox pairs");
  return projectId;
}
