import { checkWorkViews } from "./role-work-browser.mjs";
import { checkPopulatedHome } from "./role-homes-browser.mjs";
import { captureDirector } from "./director-capture.mjs";
import { request } from "node:https";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";

const projects = [
  "Ала-Тоо",
  "Асман",
  "Ак-Бура",
  "Кербен",
  "Жибек Жолу",
  "Тулпар",
  "Байтик",
  "Ордо",
  "Ынтымак",
  "Арча",
];
const works = [
  ["Штукатурка стен", "Дубалды шыбоо", "м²", "Отделка", "гипсовая смесь"],
  ["Бетонирование", "Бетон куюу", "м³", "Монолит", "бетон М300"],
  ["Прокладка кабеля", "Кабель төшөө", "м", "Электрика", "кабель"],
  ["Монтаж окон", "Терезе орнотуу", "шт", "Остекление", "оконные блоки"],
  ["Армирование", "Арматура байлоо", "кг", "Монолит", "арматура"],
  ["Монтаж радиаторов", "Радиатор орнотуу", "компл", "Отопление", "крепёж"],
  ["Разгрузка материалов", "Материалдарды түшүрүү", "т", "Логистика", "стропы"],
  ["Вывоз мусора", "Таштанды чыгаруу", "рейс", "Логистика", "мешки"],
  ["Сварка труб", "Түтүктөрдү ширетүү", "стык", "Водоснабжение", "электроды"],
  ["Уборка помещений", "Бөлмөлөрдү тазалоо", "ч", "Подготовка", "инвентарь"],
];
const day = (n) =>
  new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
// Keep API traffic independent of the lifetime of the renderer document.
export async function seedDirectorDemo(
  browser,
  director,
  password,
  { origin, cert },
  duringThirdProject,
) {
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  async function api(context, route, data) {
    const session = (await context.cookies(origin)).find(
      (c) => c.name === "__Secure-build-control.session_token",
    );
    assert.ok(session?.secure && session.httpOnly, "Missing demo session");
    const payload = data ? JSON.stringify(data) : undefined;
    return new Promise((resolve, reject) => {
      const req = request(
        origin + "/api/v1/auth/" + route,
        {
          method: payload ? "POST" : "GET",
          ca: cert,
          headers: {
            origin,
            cookie: session.name + "=" + session.value,
            ...(payload
              ? {
                  "content-type": "application/json",
                  "content-length": Buffer.byteLength(payload),
                }
              : {}),
          },
        },
        (response) => {
          let raw = "";
          response.setEncoding("utf8");
          response.on("data", (part) => {
            raw += part;
          });
          response.on("error", reject);
          response.on("end", () => {
            try {
              resolve({ status: response.statusCode, body: JSON.parse(raw) });
            } catch {
              reject(
                Error(
                  "Demo response " + route + " HTTP " + response.statusCode,
                ),
              );
            }
          });
        },
      );
      req.on("error", reject);
      req.setTimeout(15000, () => req.destroy(Error("Timeout on " + route)));
      req.end(payload);
    });
  }
  const session = await api(director, "session");
  assert.equal(session.status, 200);
  const tenantId = session.body.principal.memberships[0].tenantId;
  async function post(route, body, actor = director) {
    const data = { tenantId, ...body };
    if (
      (route.endsWith("/command") &&
        route !== "projects/consumption/command") ||
      route === "access/assignment"
    )
      data.commandKey = randomUUID();
    for (let attempt = 0; ; attempt++) {
      const r = await api(actor, route, data);
      if (r.status === 429 && attempt < 3) {
        await delay(11000);
        continue;
      }
      if (r.status !== 200)
        throw Error(
          "Director demo " +
            route +
            " " +
            (body.kind ?? "read") +
            " HTTP " +
            r.status +
            " " +
            String(r.body.error ?? "").slice(0, 50),
        );
      return r.body;
    }
  }
  let sourceProject;
  const directory = await post("access/directory", {});
  const leaderId = directory.members.find((m) => m.label === "QA BRG").id;
  const foremanId = directory.members.find((m) => m.label === "QA ENG").id;
  const cmd = "projects/command",
    plan = "projects/plans/command",
    team = "projects/brigades/command";
  const before = await post("projects/query", {});
  assert.equal(
    before.projects.length,
    0,
    "Demo requires a fresh disposable stand",
  );
  const types = [],
    crews = [];
  for (const [i, [, , , category]] of works.entries()) {
    const crew = await post(team, {
      kind: "CREATE_BRIGADE",
      leaderId,
      label: "Бригада №" + String(i + 1).padStart(2, "0") + " · " + category,
    });
    crews.push(crew.id);
    await post("access/assignment", {
      role: "BRG",
      membershipId: leaderId,
      kind: "crew",
      resourceId: crew.id,
      active: true,
      reason: "Учебный объект",
      policies: [],
      expectedVersion: 0,
      generation: null,
    });
  }
  const context = await browser.newContext({ locale: "ru-KG" });
  let reserveDemo;
  const engineer = await browser.newContext({ locale: "ru-KG" });
  try {
    async function signIn(context, email) {
      await context.addCookies([
        { name: "bc-language", value: "ru", url: origin },
      ]);
      const leader = await context.newPage();
      await leader.goto(origin + "/login");
      await leader.getByLabel(ru.auth.email).fill(email);
      for (let i = 0; i < 2; i++) {
        await leader
          .getByLabel(ru.auth.password)
          .and(leader.locator("input"))
          .fill(password);
        const [login] = await Promise.all([
          leader.waitForResponse(origin + "/api/v1/auth/login"),
          leader
            .getByRole("button", { name: ru.auth.submit, exact: true })
            .click(),
        ]);
        if (login.status() !== 429) {
          assert.equal(login.status(), 200);
          break;
        }
        await delay(11000);
      }
      await leader.getByText(ru.auth.signedIn, { exact: true }).waitFor();
    }
    await signIn(context, "rbac-brg@example.invalid");
    await signIn(engineer, "rbac-eng@example.invalid");
    for (const [i, name] of projects.entries()) {
      const project = await post(cmd, {
        kind: "CREATE",
        name: "ЖК «" + name + "»",
        address: "Ош, Учебная улица, " + (i + 1),
        foremanId: null,
        layout: {
          blocks: 2,
          floors: 5,
          numbering: { start: i % 2 ? -1 : 1, skipZero: true },
        },
      });
      if (i === 1) sourceProject = project.projectId;
      const scope = { projectId: project.projectId };
      let version = project.version;
      async function change(data) {
        const r = await post(cmd, {
          ...scope,
          ...data,
          expectedVersion: version,
        });
        version = r.version;
        return r;
      }
      await Promise.all([
        change({ kind: "ACTIVATE" }),
        i === 2 ? duringThirdProject?.() : undefined,
      ]);
      await change({ kind: "ASSIGN_FOREMAN", foremanId });
      if (!i) {
        for (const [i, [label, labelKy, symbol, category]] of works.entries()) {
          const unit = await post(plan, {
            ...scope,
            kind: "UNIT",
            symbol,
            scale: 2,
          });
          const type = await post(plan, {
            ...scope,
            kind: "WORK",
            unitId: unit.id,
            label,
            labelKy,
            category,
            code: "QA-" + (i + 1),
          });
          types.push(type.id);
        }
      }
      const { nodes } = await post("projects/query", scope);
      const floors = nodes.filter((n) => n.level === "FLOOR");
      assert.equal(floors.length, 10);
      for (const [j, f] of floors.entries()) {
        const zone = await change({
          kind: "ADD_NODE",
          level: "ZONE",
          parentId: f.id,
          label: "Квартира " + (101 + j),
        });
        const k = (i + j) % 10;
        const line = await post(plan, {
          ...scope,
          kind: "APPROVE",
          workTypeId: types[k],
          zoneId: zone.nodeId,
          quantity: j === 7 ? "100" : String(30 + j * 5),
          deadline: day(60 + j),
          note: null,
        });
        const brigadeId = crews[k];
        let task = await post(team, {
          ...scope,
          kind: "ASSIGN",
          lineId: line.id,
          revision: 1,
          brigadeId,
          segment: "Квартира " + (101 + j),
          quantity: j === 7 ? "100" : String(10 + j),
          description: works[k][0] + " по проекту, квартира " + (101 + j),
          materialNeed: works[k][4],
          deadline: day(j === 4 ? -2 : 7 + j),
        });
        const assignmentId = task.id;
        if (duringThirdProject && i === 0 && j === 0) {
          const allocationPlan = line.id;
          const m = (await post("catalog/query", {})).materials.find(
            (m) => m.name === "Цемент М400",
          );
          const warehouse = (
            await post("projects/storage/query", {})
          ).warehouses.find((w) => w.name === "Я · Тестовый склад");
          assert.ok(m && warehouse);
          const need = await post("projects/norms/command", {
            ...scope,
            lineId: line.id,
            materialId: m.id,
            kind: "MANUAL",
            quantity: "60",
            planRevision: 1,
            reason: "По проекту",
          });
          const route = "projects/requests/command";
          if (process.env.DIRECTOR_CAPTURES) {
            const declined = await post(
              route,
              {
                ...scope,
                assignmentId,
                kind: "SUBMIT",
                recipientId: brigadeId,
                warehouseId: warehouse.id,
                lines: [{ needId: need.id, unitId: m.unitId, quantity: "62" }],
                priority: "Обычный",
                due: day(6),
                reason: "Проверка основания",
              },
              engineer,
            );
            const checked = await post(
              route,
              {
                kind: "CHECK",
                id: declined.id,
                expectedVersion: declined.version,
                reason: "Дополнительный объём",
              },
              engineer,
            );
            assert.equal(checked.state, "REVIEW");
            const rejection = await director.newPage();
            try {
              await rejection.setViewportSize({ width: 1440, height: 960 });
              await rejection.goto(origin + "/requests");
              const main = rejection.getByRole("main");
              await main.locator('[data-queue-row="DEMAND"]').first().click();
              await main
                .getByRole("button", { name: "Отклонить запрос", exact: true })
                .click();
              await main
                .getByLabel("Причина отказа", { exact: true })
                .fill("Объём включён в план");
              await main
                .getByRole("button", { name: "Подтвердить отказ", exact: true })
                .click();
              await main
                .getByRole("heading", { name: "Отклонена", exact: true })
                .waitFor();
              await captureDirector(rejection, "refused");
            } finally {
              await rejection.close();
            }
          }
          const claim = await post(
            route,
            {
              ...scope,
              assignmentId,
              kind: "SUBMIT",
              recipientId: brigadeId,
              warehouseId: warehouse.id,
              lines: [{ needId: need.id, unitId: m.unitId, quantity: "66" }],
              priority: "Обычный",
              due: day(7),
              reason: "Дополнительный объём работ",
            },
            engineer,
          );
          await (
            await import("./role-powers-browser.mjs")
          ).checkDemandPreview(
            engineer,
            origin,
            tenantId,
            claim.id,
            "ЖК «" + name + "»",
            allocationPlan,
          );
          const decision = await post(
            route,
            {
              kind: "CHECK",
              id: claim.id,
              expectedVersion: claim.version,
              reason: "Дополнительно требуется 6 г",
            },
            engineer,
          );
          assert.equal(decision.state, "REVIEW");
          const { checkClarification } =
            await import("./role-alerts-browser.mjs");
          await checkClarification(
            director,
            engineer,
            origin,
            tenantId,
            claim.id,
            day(3),
          );
          reserveDemo = async () => {
            const wh = await browser.newContext({ locale: "ru-KG" });
            try {
              await signIn(wh, "rbac-wh@example.invalid");
              const line = (
                await post("projects/reservations/query", {}, wh)
              ).lines.find((l) => l.requestId === claim.id);
              const loc = (
                await post("projects/storage/query", {}, wh)
              ).locations.find((l) => l.name === "Основная зона");
              const held = await post(
                "projects/reservations/command",
                {
                  kind: "RESERVE",
                  lineId: line.id,
                  locationId: loc.id,
                  assetId: null,
                  quantity: "40",
                  expiresAt: new Date(Date.now() + 86400000).toISOString(),
                  expectedVersion: line.version,
                },
                wh,
              );
              return async () => {
                const sender = await browser.newContext({ locale: "ru-KG" }),
                  receiver = await browser.newContext({ locale: "ru-KG" });
                try {
                  await signIn(sender, "rbac-wh@example.invalid");
                  const transit = (
                    await post("projects/storage/query", {}, sender)
                  ).locations.find(
                    (l) =>
                      l.type === "TRANSIT" && l.warehouseId === warehouse.id,
                  );
                  const route = "projects/transfers/command";
                  const sent = duringThirdProject
                    ? await (
                        await import("./role-warehouse-browser.mjs")
                      ).dispatch(sender, origin, tenantId, line, held, transit)
                    : await post(
                        route,
                        {
                          kind: "DISPATCH",
                          document: "QA-OUT",
                          carrier: null,
                          confirmed: true,
                          lineId: line.id,
                          holdId: held.holdId,
                          quantity: "40",
                          transitId: transit.id,
                          expectedVersion: held.version,
                        },
                        sender,
                      );
                  const site = await post("projects/storage/command", {
                    kind: "WAREHOUSE",
                    name: "QA площадка",
                    projectId: project.projectId,
                    holderId: loc.holderId,
                  });
                  const place = await post("projects/storage/command", {
                    kind: "LOCATION",
                    name: "QA бригада",
                    warehouseId: site.id,
                    holderId: leaderId,
                    type: "BRIGADE",
                    brigadeId,
                  });
                  await signIn(receiver, "rbac-brg@example.invalid");
                  const shipment = (
                    await post("projects/transfers/query", {}, receiver)
                  ).transfers.find((v) => v.id === sent.id);
                  await post(
                    route,
                    {
                      kind: "GOOD",
                      document: "QA-IN",
                      dispatchId: sent.id,
                      quantity: "28",
                      locationId: place.id,
                      expectedVersion: shipment.version,
                    },
                    receiver,
                  );
                  const stock = (
                    await post("projects/allocations/query", {}, receiver)
                  ).positions.find((r) => r.locationId === place.id);
                  assert.ok(stock.works.some((w) => w.id === assignmentId));
                  const allocation = await post(
                    "projects/allocations/command",
                    {
                      projectId: stock.projectId,
                      materialId: stock.materialId,
                      assetId: null,
                      locationId: stock.locationId,
                      kind: "ALLOCATE",
                      assignmentId,
                      quantity: "18",
                      expectedVersion: stock.version,
                    },
                    receiver,
                  );
                  assert.equal(allocation.state, "ALLOCATED");
                  const second = await post(team, {
                    ...scope,
                    kind: "ASSIGN",
                    lineId: allocationPlan,
                    revision: 1,
                    brigadeId,
                    segment: "Другой участок",
                    quantity: "5",
                    description: "Распределение материалов",
                    materialNeed: works[k][4],
                    deadline: day(12),
                  });
                  const reassigned = await post(
                    "projects/allocations/command",
                    {
                      projectId: stock.projectId,
                      materialId: stock.materialId,
                      assetId: null,
                      locationId: stock.locationId,
                      kind: "REASSIGN",
                      sourceId: allocation.id,
                      assignmentId: second.id,
                      quantity: "6",
                      expectedVersion: allocation.version,
                    },
                    receiver,
                  );
                  assert.equal(reassigned.state, "ALLOCATED");
                  const updated = (
                    await post("projects/allocations/query", {}, receiver)
                  ).positions.find((r) => r.locationId === place.id);
                  assert.deepEqual(
                    [updated.physical, updated.available],
                    ["28", "10"],
                  );
                  assert.deepEqual(
                    updated.segments.map((x) => x.quantity).sort(),
                    ["12", "6"],
                  );
                  console.log("OPS-13 HTTPS reassign 18 -> 12 + 6 PASS");
                  return async () => {
                    const crew = await browser.newContext({ locale: "ru-KG" }),
                      reviewer = await browser.newContext({ locale: "ru-KG" });
                    try {
                      await signIn(crew, "rbac-brg@example.invalid");
                      const base = { ...scope, assignmentId, brigadeId };
                      const ack = await post(
                        team,
                        { ...base, kind: "ACK", expectedVersion: task.version },
                        crew,
                      );
                      const started = await post(
                        team,
                        {
                          ...base,
                          kind: "START",
                          expectedVersion: ack.version,
                        },
                        crew,
                      );
                      assert.equal(started.state, "IN_PROGRESS");
                      async function board(context, pattern) {
                        const page = context.pages()[0];
                        await page.goto(origin + "/brigades");
                        const selector = page.getByLabel("Область работы");
                        const option = selector
                          .locator("option")
                          .filter({ hasText: pattern })
                          .first();
                        await option.waitFor({ state: "attached" });
                        await selector.selectOption(
                          await option.getAttribute("value"),
                        );
                        return page;
                      }
                      const crewPage = await board(crew, /Бригада №01/);
                      const report = crewPage.locator(
                        '[data-submission="' + assignmentId + '"]',
                      );
                      await report.locator("summary").click();
                      await report.locator("[name=submissionQty]").fill("1");
                      await report
                        .locator("[name=submissionNote]")
                        .fill("Проверка расхода");
                      await report
                        .getByRole("button", { name: "Добавить расход" })
                        .click();
                      await report
                        .getByRole("button", {
                          name: /Цемент М400.*Распределено.*12 г/,
                        })
                        .click();
                      await report
                        .getByLabel("Фактический расход", { exact: true })
                        .fill("8");
                      await report
                        .getByLabel("Причина отклонения или расхода без нормы")
                        .fill("По замеру");
                      await report
                        .getByRole("checkbox", {
                          name: "Подтверждаю фактическое количество",
                        })
                        .check();
                      const [submitted] = await Promise.all([
                        crewPage.waitForResponse(
                          (r) => r.url() === origin + "/api/v1/auth/" + team,
                        ),
                        report
                          .getByRole("button", {
                            name: "Отправить на проверку",
                          })
                          .click(),
                      ]);
                      assert.equal(submitted.status(), 200);
                      await signIn(reviewer, "rbac-eng@example.invalid");
                      const reviewerPage = await board(reviewer, /Ала-Тоо/);
                      const panel = reviewerPage
                        .locator("details")
                        .filter({
                          has: reviewerPage
                            .locator("summary")
                            .filter({ hasText: "Расход бригады" }),
                        })
                        .first();
                      await panel.locator("summary").first().click();
                      await panel
                        .getByLabel("Проверенное количество")
                        .fill("5");
                      const [response] = await Promise.all([
                        reviewerPage.waitForResponse(
                          (r) =>
                            r.url() ===
                            origin +
                              "/api/v1/auth/projects/consumption/command",
                        ),
                        panel
                          .getByRole("button", {
                            name: "Подтвердить расход",
                            exact: true,
                          })
                          .click(),
                      ]);
                      assert.equal(response.status(), 200);
                      const reviewed = await response.json();
                      assert.equal(reviewed.results[0].ok, true);
                      assert.equal(reviewed.results[0].result.remaining, "3");
                      console.log(
                        "OPS-14 HTTPS actual 8, posted 5, pending 3 PASS",
                      );

                      if (duringThirdProject) {
                        await checkPopulatedHome(reviewer, origin, "ENG");
                        await checkPopulatedHome(crew, origin, "BRG");
                        await checkWorkViews(director, origin, "DIR", tenantId);
                        await checkWorkViews(reviewer, origin, "ENG", tenantId);
                        await checkWorkViews(crew, origin, "BRG", tenantId);
                        const { checkAcceptance } =
                          await import("./role-acceptance-browser.mjs");
                        await checkAcceptance(
                          { DIR: director, ENG: reviewer, BRG: crew },
                          origin,
                          tenantId,
                        );
                      }
                      const warehouseUser = await browser.newContext({
                        locale: "ru-KG",
                      });
                      try {
                        await signIn(warehouseUser, "rbac-wh@example.invalid");
                        if (duringThirdProject) {
                          const { checkSupply } =
                            await import("./role-materials-browser.mjs");
                          await checkSupply(
                            {
                              DIR: director,
                              ENG: reviewer,
                              BRG: crew,
                              WH: warehouseUser,
                            },
                            origin,
                            tenantId,
                          );
                        }
                        const available = (
                          await post("projects/allocations/query", {}, crew)
                        ).positions.find(
                          (p) =>
                            p.locationId === place.id &&
                            p.materialId === stock.materialId,
                        );
                        const move = await post(
                          route,
                          {
                            kind: "PREPARE",
                            fromId: place.id,
                            targetId: loc.id,
                            transitId: transit.id,
                            lineId: null,
                            expectedVersion: available.version,
                            materialId: stock.materialId,
                            assetId: null,
                            quantity: "2",
                            document: "QA-RETURN-302",
                            reason: "Остаток по работе",
                          },
                          crew,
                        );
                        const next = {
                          moveId: move.id,
                          confirmed: true,
                          reason: "Сверка по документу",
                        };
                        const shipped = await post(
                          route,
                          {
                            ...next,
                            kind: "SHIP",
                            document: "QA-SHIP-302",
                            expectedVersion: move.version,
                          },
                          crew,
                        );
                        if (duringThirdProject)
                          await checkPopulatedHome(warehouseUser, origin, "WH");
                        const quarantine = await post(
                          "projects/storage/command",
                          {
                            kind: "LOCATION",
                            warehouseId: warehouse.id,
                            holderId: loc.holderId,
                            name: "QA карантин возврата",
                            type: "QUARANTINE",
                            brigadeId: null,
                          },
                        );
                        if (duringThirdProject) {
                          const { receive } =
                            await import("./role-warehouse-browser.mjs");
                          await receive(
                            warehouseUser,
                            origin,
                            tenantId,
                            quarantine.id,
                            shipped.version,
                          );
                        } else {
                          const accepted = await post(
                            route,
                            {
                              ...next,
                              kind: "ACCEPT",
                              quantity: "1",
                              document: "QA-ACCEPT-302",
                              expectedVersion: shipped.version,
                            },
                            warehouseUser,
                          );
                          await post(
                            route,
                            {
                              ...next,
                              kind: "ISOLATE",
                              quarantineId: quarantine.id,
                              document: "QA-ISOLATE-302",
                              quantity: "1",
                              reason: "Повреждена упаковка",
                              expectedVersion: accepted.version,
                            },
                            warehouseUser,
                          );
                        }
                        const countZone = await post(
                          "projects/storage/command",
                          {
                            kind: "LOCATION",
                            warehouseId: warehouse.id,
                            holderId: loc.holderId,
                            name: "QA сверка",
                            type: "TEMP",
                            brigadeId: null,
                          },
                        );
                        const discrepancy = await post(
                          route,
                          {
                            kind: "REPORT_CASE",
                            category: "SURPLUS",
                            locationId: countZone.id,
                            materialId: stock.materialId,
                            assetId: null,
                            quantity: "3",
                            document: "QA-CASE-401",
                            expectedVersion: 0,
                            reason: "Расхождение при пересчёте",
                            evidence: "Ведомость 401",
                          },
                          warehouseUser,
                        );
                        await post(
                          route,
                          {
                            kind: "INVESTIGATE",
                            caseId: discrepancy.id,
                            expectedVersion: discrepancy.version,
                            document: "QA-CHECK-401",
                            reason: "Документы поставки сверены",
                            evidence: "Повторный пересчёт 401",
                            resolution: "ADJUST",
                            targetId: null,
                            originalId: null,
                            confirmed: true,
                          },
                          warehouseUser,
                        );
                        const inventory = await post("catalog/query", {});
                        const pieces =
                          inventory.units.find((u) => u.symbol === "шт.") ??
                          (await post("catalog/command", {
                            kind: "UNIT",
                            symbol: "шт.",
                            scale: 0,
                          }));
                        const equipmentCategory = await post(
                          "catalog/command",
                          {
                            kind: "CATEGORY",
                            name: "Возвратный инструмент QA",
                          },
                        );
                        const assetId = randomUUID();
                        const drill = await post("catalog/command", {
                          kind: "CREATE",
                          name: "Перфоратор",
                          usageType: "RETURNABLE",
                          trackingMode: "INDIVIDUAL",
                          unitId: pieces.id,
                          categoryId: equipmentCategory.id,
                        });
                        const props = await post("catalog/command", {
                          kind: "CREATE",
                          name: "Стойки опалубки",
                          usageType: "RETURNABLE",
                          trackingMode: "QUANTITY",
                          unitId: pieces.id,
                          categoryId: equipmentCategory.id,
                        });
                        const delivery = {
                          kind: "EXTERNAL",
                          locationId: loc.id,
                          unitId: pieces.id,
                          supplier: "QA",
                          confirmed: true,
                          expectedVersion: 0,
                          reason: "Комплект для объекта",
                        };
                        await post(
                          route,
                          {
                            ...delivery,
                            materialId: props.id,
                            assetId: null,
                            document: "QA-PROP-101",
                            quantity: "6",
                          },
                          warehouseUser,
                        );
                        await post(
                          route,
                          {
                            ...delivery,
                            materialId: drill.id,
                            assetId,
                            inventoryNumber: "INS-0101",
                            kit: "Кейс, бур и кабель",
                            document: "QA-TOOL-101",
                            quantity: "1",
                          },
                          warehouseUser,
                        );
                        if (duringThirdProject)
                          await (
                            await import("./role-profiles-browser.mjs")
                          ).checkPostedProfile(
                            warehouseUser,
                            origin,
                            tenantId,
                            "QA-PROP-101",
                          );
                        const needTool = await post("projects/norms/command", {
                          ...scope,
                          lineId: allocationPlan,
                          materialId: drill.id,
                          kind: "MANUAL",
                          quantity: "1",
                          planRevision: 1,
                          reason: "Монтаж",
                        });
                        const demandRoute = "projects/requests/command";
                        const request = await post(
                          demandRoute,
                          {
                            ...scope,
                            assignmentId: second.id,
                            kind: "SUBMIT",
                            recipientId: brigadeId,
                            warehouseId: warehouse.id,
                            lines: [
                              {
                                needId: needTool.id,
                                unitId: pieces.id,
                                quantity: "1",
                              },
                            ],
                            priority: "Обычный",
                            due: day(7),
                            reason: "Для монтажа",
                          },
                          reviewer,
                        );
                        const checked = await post(
                          demandRoute,
                          {
                            kind: "CHECK",
                            id: request.id,
                            expectedVersion: request.version,
                            reason: "По объёму работ",
                          },
                          reviewer,
                        );
                        if (checked.state === "REVIEW")
                          await post(demandRoute, {
                            kind: "CONFIRM",
                            id: request.id,
                            expectedVersion: checked.version,
                            reason: "Для монтажа",
                          });
                        const toolLine = (
                          await post(
                            "projects/reservations/query",
                            {},
                            warehouseUser,
                          )
                        ).lines.find((x) => x.requestId === request.id);
                        assert.ok(toolLine);
                        const reserved = await post(
                          "projects/reservations/command",
                          {
                            kind: "RESERVE",
                            assetId,
                            quantity: "1",
                            locationId: loc.id,
                            lineId: toolLine.id,
                            expectedVersion: toolLine.version,
                            expiresAt: new Date(
                              Date.now() + 86400000,
                            ).toISOString(),
                          },
                          warehouseUser,
                        );
                        const issued = await post(
                          route,
                          {
                            kind: "DISPATCH",
                            document: "QA-OUT-101",
                            carrier: null,
                            confirmed: true,
                            lineId: toolLine.id,
                            holdId: reserved.holdId,
                            quantity: "1",
                            transitId: transit.id,
                            returnDue: day(10),
                            expectedVersion: reserved.version,
                          },
                          warehouseUser,
                        );
                        await post(
                          route,
                          {
                            kind: "GOOD",
                            document: "QA-IN-101",
                            dispatchId: issued.id,
                            quantity: "1",
                            locationId: place.id,
                            expectedVersion: 0,
                          },
                          crew,
                        );
                        const taskKey = {
                          ...scope,
                          brigadeId,
                          assignmentId: second.id,
                        };
                        const acceptedTask = await post(
                          team,
                          {
                            ...taskKey,
                            kind: "ACK",
                            expectedVersion: second.version,
                          },
                          crew,
                        );
                        const activeTask = await post(
                          team,
                          {
                            ...taskKey,
                            kind: "START",
                            expectedVersion: acceptedTask.version,
                          },
                          crew,
                        );
                        const doneTask = await post(
                          team,
                          {
                            ...taskKey,
                            kind: "SUBMIT",
                            expectedVersion: activeTask.version,
                            quantity: "5",
                            started: day(-1),
                            finished: day(0),
                            comment: "Монтаж выполнен",
                            attachmentId: null,
                          },
                          crew,
                        );
                        await post(
                          team,
                          {
                            ...taskKey,
                            kind: "REVIEW",
                            submissionId: doneTask.id,
                            expectedVersion: doneTask.version,
                            accepted: "5",
                            segment: "Другой участок",
                            reason: "",
                          },
                          reviewer,
                        );
                        const afterWork = await post(
                          "projects/transfers/query",
                          {},
                        );
                        assert.equal(
                          afterWork.loans.find((r) => r.assetId === assetId)
                            ?.remaining,
                          "1",
                        );
                        assert.equal(
                          afterWork.equipment.find((r) => r.assetId === assetId)
                            ?.locationId,
                          place.id,
                        );
                        const assignedTool = afterWork.loans.find(
                          (r) => r.assetId === assetId,
                        );
                        await post(
                          route,
                          {
                            kind: "EXTEND_LOAN",
                            loanId: assignedTool.id,
                            expectedVersion: assignedTool.version,
                            confirmed: true,
                            returnDue: day(15),
                            reason: "Продолжение монтажа",
                            document: "QA-EXTEND-101",
                          },
                          reviewer,
                        );
                        console.log(
                          "OPS-18 AT-32 HTTPS full acceptance 5/5, tool remains with borrower PASS",
                        );
                        if (
                          duringThirdProject &&
                          !process.env.DIRECTOR_CAPTURES
                        ) {
                          const { checkExtension } =
                            await import("./role-transfers-browser.mjs");
                          await checkExtension({
                            crew,
                            reviewer,
                            origin,
                            tenantId,
                            due: day(22),
                            previous: day(15),
                            loanId: assignedTool.id,
                          });
                          const { checkEquipment } =
                            await import("./role-equipment-browser.mjs");
                          await checkEquipment({
                            keeper: warehouseUser,
                            worker: crew,
                            origin,
                            tenantId,
                            post,
                            assetId,
                            siteId: site.id,
                            holderId: loc.holderId,
                          });
                        }
                        const checkTool = {
                          assetId,
                          locationId: place.id,
                          confirmed: true,
                        };
                        await post(route, {
                          ...checkTool,
                          kind: "SCHEDULE_INSPECTION",
                          expectedVersion: 0,
                          inspectorId: foremanId,
                          due: day(-1),
                          qualification: "Удостоверение № 18",
                          reason: "Регламентная проверка",
                          document: "QA-CHECK-101",
                        });
                        await post(
                          route,
                          {
                            ...checkTool,
                            kind: "REPORT_FAULT",
                            expectedVersion: 1,
                            reason: "Повреждён кабель",
                            document: "QA-FAULT-101",
                          },
                          crew,
                        );
                        console.log(
                          "OPS-18 AT-33 HTTPS inspection and fault PASS",
                        );
                        if (duringThirdProject) {
                          const { checkTransfers, checkFaultReturn } =
                            await import("./role-transfers-browser.mjs");
                          const { checkWarehouse } =
                            await import("./role-warehouse-browser.mjs");
                          await checkWarehouse(warehouseUser, origin, tenantId);
                          await checkTransfers(
                            {
                              DIR: director,
                              ENG: reviewer,
                              BRG: crew,
                              WH: warehouseUser,
                            },
                            origin,
                            tenantId,
                          );
                          const { checkRoleAlerts } =
                            await import("./role-alerts-browser.mjs");
                          await checkRoleAlerts(
                            {
                              DIR: director,
                              WH: warehouseUser,
                              ENG: reviewer,
                              BRG: crew,
                            },
                            origin,
                            tenantId,
                          );
                          const { checkRoleFlows } =
                            await import("./role-flows-browser.mjs");
                          await checkRoleFlows(
                            {
                              DIR: director,
                              WH: warehouseUser,
                              ENG: reviewer,
                              BRG: crew,
                            },
                            origin,
                            tenantId,
                          );
                          const { checkRoleReports } =
                            await import("./role-reports-browser.mjs");
                          await checkRoleReports(
                            {
                              DIR: director,
                              WH: warehouseUser,
                              ENG: reviewer,
                              BRG: crew,
                            },
                            origin,
                            tenantId,
                          );
                          if (!process.env.DIRECTOR_CAPTURES)
                            return async () => {
                              const worker = await browser.newContext({
                                  locale: "ru-KG",
                                }),
                                store = await browser.newContext({
                                  locale: "ru-KG",
                                });
                              try {
                                await signIn(
                                  worker,
                                  "rbac-brg@example.invalid",
                                );
                                await signIn(store, "rbac-wh@example.invalid");
                                await checkFaultReturn({
                                  crew: worker,
                                  warehouseUser: store,
                                  origin,
                                  tenantId,
                                  assetId,
                                  location: loc.id,
                                  transit: transit.id,
                                  quarantine: quarantine.id,
                                });
                                const { checkInventory } =
                                  await import("./role-inventory-browser.mjs");
                                await checkInventory({
                                  director,
                                  keeper: store,
                                  post,
                                  origin,
                                  tenantId,
                                  holderId: loc.holderId,
                                  materialId: stock.materialId,
                                });
                                const { checkWarehouseFiles } =
                                  await import("./role-report-files.mjs");
                                await checkWarehouseFiles(
                                  store,
                                  origin,
                                  tenantId,
                                );
                                const { prepareMovement } =
                                  await import("./role-warehouse-browser.mjs");
                                await prepareMovement({
                                  keeper: store,
                                  origin,
                                  tenantId,
                                  post,
                                  recipient: directory.members.find(
                                    (x) =>
                                      x.label === "QA Central" &&
                                      x.role === "WH",
                                  ),
                                  location: loc.id,
                                  material: stock.materialId,
                                  transit: transit.id,
                                });
                                const { checkQuarantine } =
                                  await import("./role-quarantine-browser.mjs");
                                await checkQuarantine({
                                  keeper: store,
                                  worker,
                                  director,
                                  origin,
                                  tenantId,
                                  post,
                                  location: loc.id,
                                  material: stock.materialId,
                                  zone: quarantine.id,
                                });
                                const { checkIntake } =
                                  await import("./role-equipment-browser.mjs");
                                await checkIntake({
                                  keeper: store,
                                  origin,
                                  tenantId,
                                  location: loc.id,
                                  post,
                                });
                              } finally {
                                await worker.close();
                                await store.close();
                              }
                            };
                        }
                        if (process.env.DIRECTOR_CAPTURES)
                          return async (run) => {
                            const keeper = await browser.newContext({
                                locale: "ru-KG",
                              }),
                              engineerLogin = await browser.newContext({
                                locale: "ru-KG",
                              });
                            try {
                              await signIn(keeper, "rbac-wh@example.invalid");
                              await signIn(
                                engineerLogin,
                                "rbac-eng@example.invalid",
                              );
                              const store = (data) =>
                                post("projects/storage/command", data);
                              const who = directory.members.find(
                                (x) =>
                                  x.label === "QA Central" && x.role === "WH",
                              );
                              assert.ok(who && sourceProject);
                              const warehouse = await store({
                                kind: "WAREHOUSE",
                                projectId: sourceProject,
                                name: "QA Межобъектный",
                                holderId: loc.holderId,
                              });
                              for (const membershipId of [loc.holderId, who.id])
                                await post("access/assignment", {
                                  membershipId,
                                  role: "WH",
                                  kind: "warehouse",
                                  resourceId: warehouse.id,
                                  active: true,
                                  reason: "Учебная смена",
                                  policies: [],
                                  expectedVersion: 0,
                                  generation: null,
                                });
                              const spot = (type, name) =>
                                store({
                                  kind: "LOCATION",
                                  type,
                                  name,
                                  warehouseId: warehouse.id,
                                  holderId: loc.holderId,
                                  brigadeId: null,
                                });
                              const pending = await spot(
                                "TEMP",
                                "Смена ответственного",
                              );
                              await store({
                                kind: "PROPOSE",
                                id: pending.id,
                                expectedVersion: pending.version,
                                holderId: who.id,
                                document: "QA-46",
                                reason: "Плановая передача",
                                reconciled: true,
                              });
                              const zone = await spot("ZONE", "Отгрузка"),
                                road = await spot("TRANSIT", "В пути"),
                                count = await spot("TEMP", "Сверка");
                              const receive = (locationId, document) =>
                                post(
                                  route,
                                  {
                                    ...delivery,
                                    locationId,
                                    materialId: m.id,
                                    unitId: m.unitId,
                                    assetId: null,
                                    quantity: "48",
                                    document,
                                  },
                                  keeper,
                                );
                              async function seedPair(
                                departure,
                                audit,
                                transferNo,
                                caseNo,
                              ) {
                                await receive(departure.id, transferNo + "-IN");
                                await receive(audit.id, caseNo + "-IN");
                                const incident = await post(route, {
                                  kind: "REPORT_CASE",
                                  category: "SHORTAGE",
                                  locationId: audit.id,
                                  materialId: m.id,
                                  assetId: null,
                                  quantity: "3",
                                  document: caseNo,
                                  expectedVersion: 1,
                                  reason: "Недостача при пересчёте",
                                  evidence: "Ведомость 118",
                                });
                                await post(
                                  route,
                                  {
                                    kind: "PREPARE",
                                    fromId: departure.id,
                                    targetId: place.id,
                                    transitId: road.id,
                                    lineId: line.id,
                                    expectedVersion: 1,
                                    materialId: m.id,
                                    assetId: null,
                                    quantity: "1",
                                    document: transferNo,
                                    reason: "Пополнение по заявке",
                                  },
                                  keeper,
                                );
                                return incident;
                              }
                              const incident = await seedPair(
                                zone,
                                count,
                                "QA-32",
                                "QA-118",
                              );
                              const service = await spot("SERVICE", "Сервис"),
                                isolated = await spot("QUARANTINE", "Контроль");
                              const tool = randomUUID();
                              await post(
                                route,
                                {
                                  ...delivery,
                                  locationId: isolated.id,
                                  materialId: drill.id,
                                  assetId: tool,
                                  inventoryNumber: "INS-0027",
                                  kit: "Кейс и кабель",
                                  document: "QA-27-IN",
                                  quantity: "1",
                                },
                                keeper,
                              );
                              await post(
                                route,
                                {
                                  kind: "SEND_SERVICE",
                                  locationId: isolated.id,
                                  targetId: service.id,
                                  assetId: tool,
                                  document: "QA-27",
                                  reason: "Ремонт кабеля",
                                  confirmed: true,
                                  expectedVersion: 0,
                                },
                                keeper,
                              );
                              console.log(
                                "OPS-07/15/17/18 HTTPS seeded pending, route, shortage and repair",
                              );
                              await run(async () => {
                                await post(
                                  route,
                                  {
                                    kind: "INVESTIGATE",
                                    caseId: incident.id,
                                    expectedVersion: 2,
                                    document: "QA-CHECK-118",
                                    reason: "Недостача подтверждена",
                                    evidence: "Ведомость 118",
                                    resolution: "WRITE_OFF",
                                    targetId: null,
                                    originalId: null,
                                    confirmed: true,
                                  },
                                  engineerLogin,
                                );
                                const latest = await post(
                                  "projects/transfers/query",
                                  {},
                                );
                                const report = latest.cases.find(
                                  (x) => x.id === incident.id,
                                );
                                assert.equal(report.stage, "ESCALATED");
                                assert.equal(report.canApprove, false);
                                assert.equal(
                                  report.history[0].action,
                                  "ASSIGN_REVIEWER",
                                );
                                assert.ok(
                                  latest.movements.some(
                                    (x) =>
                                      x.document === "QA-32" &&
                                      x.approved &&
                                      !x.shipped,
                                  ),
                                );
                              });
                              if (process.argv.includes("--director-review")) {
                                await seedPair(
                                  await spot("ZONE", "Рабочий запас"),
                                  await spot("TEMP", "Проверка остатков"),
                                  "QA-33",
                                  "QA-119",
                                );
                              }
                            } finally {
                              await keeper.close();
                              await engineerLogin.close();
                            }
                          };
                      } finally {
                        await warehouseUser.close();
                      }
                    } finally {
                      await crew.close();
                      await reviewer.close();
                    }
                  };
                } finally {
                  await sender.close();
                  await receiver.close();
                }
              };
            } finally {
              await wh.close();
            }
          };
        }
        const step = async (kind, extra = {}) => {
          task = await post(
            team,
            {
              ...scope,
              brigadeId,
              assignmentId,
              expectedVersion: task.version,
              kind,
              ...extra,
            },
            kind === "REVIEW" ? engineer : context,
          );
        };
        if (j % 3 !== 0) await step("ACK");
        if (j % 3 === 2) await step("START");
        if (j === 2)
          await step("OBSTACLE", { reason: "Ожидаем поставку материалов" });
        if (j === 7) {
          await step("START");
          const baseReport = {
            started: day(-3),
            finished: day(-2),
            attachmentId: null,
            comment: works[k][0],
          };
          await step("SUBMIT", { ...baseReport, quantity: "100" });
          const correctionOf = task.id;
          await step("REVIEW", {
            submissionId: correctionOf,
            accepted: "80",
            defect: { due: day(4), action: null, photo: null },
            segment: "Основной участок",
            reason: "Устранить замечания у входа",
          });
          await step("SUBMIT", {
            ...baseReport,
            quantity: "20",
            correctionOf,
            started: day(-1),
            finished: day(-1),
            comment: "Замечания у входа устранены",
          });
          if (i === 0 && process.env.DIRECTOR_CAPTURES) {
            const inspection = await director.newPage();
            await inspection.setViewportSize({ width: 1440, height: 960 });
            try {
              await inspection.goto(
                origin + "/brigades?tenant=" + tenantId + "&view=journal",
              );
              const selector = inspection.getByRole("combobox", {
                name: "Область работы",
              });
              const option = selector
                .locator("option")
                .filter({ hasText: "Ала-Тоо" })
                .first();
              await option.waitFor({ state: "attached" });
              await selector.selectOption(await option.getAttribute("value"));
              const check = inspection.locator('[data-defect="CHECK"]').first();
              await check.waitFor();
              await captureDirector(inspection, "recheck", check);
              const card = check.locator("..");
              await captureDirector(
                inspection,
                "acceptance",
                card.locator("[data-pending]").first(),
              );
              await card
                .getByRole("button", { name: "История задания", exact: true })
                .click();
              await card.locator("ol li").first().waitFor();
              await captureDirector(
                inspection,
                "work-card",
                card.locator("ol").first(),
              );
            } finally {
              await inspection.close();
            }
          }
          await step("REVIEW", {
            submissionId: task.id,
            accepted: "20",
            segment: "Входная группа",
            reason: "",
          });
        }
        if (j === 8) {
          await step("SUBMIT", {
            quantity: "10",
            started: day(-2),
            finished: day(-1),
            comment: "Выполнен первый этап",
            attachmentId: null,
          });
          await post(
            team,
            {
              ...scope,
              brigadeId,
              assignmentId,
              kind: "REVIEW",
              submissionId: task.id,
              expectedVersion: task.version,
              accepted: "8",
              defect: {
                due: day(2 + i),
                action:
                  i === 0
                    ? "Работы приостановлены, ответственный уведомлён"
                    : null,
                photo: null,
              },
              segment: "Первая часть",
              reason: "Исправить замечания по второй части",
            },
            engineer,
          );
        }
        if (j === 4)
          await step("REQUEST_EXTRA", {
            as: "BRG",
            quantity: "3",
            reason: "Уточнение объёма после обмера",
          });
        if (
          duringThirdProject &&
          process.env.DIRECTOR_CAPTURES &&
          i === 1 &&
          j === 4
        ) {
          await post(plan, {
            ...scope,
            kind: "REVISE",
            lineId: line.id,
            expectedVersion: 1,
            quantity: "58",
            deadline: day(64),
            note: "Уточнение объёма после обмера",
          });
        }
        if (j === 5)
          await step("SUBMIT", {
            quantity: "5",
            started: day(-1),
            finished: day(-1),
            comment: "Промежуточная сдача участка",
            attachmentId: null,
          });
        if (j === 1)
          await post(plan, {
            ...scope,
            kind: "APPROVE",
            workTypeId: types[i],
            zoneId: zone.nodeId,
            quantity: "25",
            deadline: day(65),
            note: null,
          });
      }
      const board = await post("projects/brigades/query", scope);
      assert.equal(board.tasks.length, 10);
      assert.ok(board.tasks.some((t) => t.extras.length === 1));
      assert.ok(board.tasks.some((t) => t.defects[0]?.status === "CLOSED"));
      assert.ok(board.tasks.some((t) => t.defects[0]?.status === "OPEN"));
      assert.ok(
        board.tasks.some(
          (t) =>
            t.accepted === "100" &&
            t.available === "0" &&
            t.returned === "0" &&
            t.pending === "0",
        ),
      );
      assert.ok(
        board.tasks.some((t) => t.accepted === "8" && t.returned === "2"),
      );
      assert.equal(board.tasks.filter((t) => t.pending === "5").length, 1);
      assert.equal(new Set(board.tasks.map((t) => t.state)).size, 3);
      assert.ok(board.tasks.some((t) => t.obstacle));
      const card = (await post("projects/query", scope)).projects[0];
      assert.ok(
        card.progress.some((w) => w.accepted === "100" && w.quantity === "100"),
      );
      assert.ok(card.progress.some((w) => w.accepted === "8"));
      console.log("Демонстрационные объекты", i + 1, "/ 10");
    }
  } finally {
    await engineer.close();
    await context.close();
  }
  assert.equal((await post("projects/query", {})).projects.length, 10);
  assert.equal((await post("projects/brigades/query", {})).crews.length, 10);
  console.log(
    "Director demo PASS: 10 projects, 10 crews, 10 work types, 100 zones, 100 assignments, 40 submissions, 30 decisions, 20 defects, 10 extra requests",
  );
  return reserveDemo;
}
