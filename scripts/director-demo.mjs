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
export async function seedDirectorDemo(browser, page, password) {
  const origin = new URL(page.url()).origin;
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  const tenantId = await page.evaluate(
    async () =>
      (await (await fetch("/api/v1/auth/session")).json()).principal
        .memberships[0].tenantId,
  );
  async function post(route, body, actor = page) {
    const data = { tenantId, ...body };
    if (route.endsWith("/command") || route === "access/assignment")
      data.commandKey = randomUUID();
    for (let attempt = 0; ; attempt++) {
      const r = await actor.evaluate(
        async ({ route, data }) => {
          const response = await fetch("/api/v1/auth/" + route, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(data),
          });
          return { status: response.status, body: await response.json() };
        },
        { route, data },
      );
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
  try {
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
    ]);
    const leader = await context.newPage();
    await leader.goto(origin + "/login");
    await leader.getByLabel(ru.auth.email).fill("rbac-brg@example.invalid");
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
      await change({ kind: "ACTIVATE" });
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
          quantity: String(30 + j * 5),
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
          quantity: String(10 + j),
          description: works[k][0] + " по проекту, квартира " + (101 + j),
          materialNeed: works[k][4],
          deadline: day(7 + j),
        });
        const step = async (kind, extra = {}) => {
          task = await post(
            team,
            {
              ...scope,
              brigadeId,
              assignmentId: task.id,
              expectedVersion: task.version,
              kind,
              ...extra,
            },
            leader,
          );
        };
        if (j % 3 !== 0) await step("ACK");
        if (j % 3 === 2) await step("START");
        if (j === 2)
          await step("OBSTACLE", { reason: "Ожидаем поставку материалов" });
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
      assert.equal(new Set(board.tasks.map((t) => t.state)).size, 3);
      assert.ok(board.tasks.some((t) => t.obstacle));
      console.log("Демонстрационные объекты", i + 1, "/ 10");
    }
  } finally {
    await context.close();
  }
  assert.equal((await post("projects/query", {})).projects.length, 10);
  assert.equal((await post("projects/brigades/query", {})).crews.length, 10);
  console.log(
    "Director demo PASS: 10 projects, 10 crews, 10 work types, 100 zones, 100 assignments",
  );
  await page.goto(origin + "/projects");
  await page.getByLabel(ru.projects.search, { exact: true }).waitFor();
}
