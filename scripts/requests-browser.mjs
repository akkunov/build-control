import { captureVariants } from "./director-variants.mjs";
import { captureDirector } from "./director-capture.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
export async function testRequests(page, origin, reserveDemo) {
  const main = page.getByRole("main");
  const decisions = process.env.DIRECTOR_CAPTURES ? 2 : 1;
  const historyRu = "История (" + decisions + ")",
    historyKy = "Таржымал (" + decisions + ")";
  await page.setViewportSize({ width: 1440, height: 960 });
  await page
    .getByRole("link", { name: "Согласования", exact: true })
    .first()
    .click();
  await main.locator('[data-queue-row="DEMAND"]').first().waitFor();
  await main.locator("[data-approvals] footer a").click();
  await main.getByRole("heading", { name: "Сверх лимита" }).waitFor();
  for (const language of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      const ru = language === "ru";
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.reload();
      await main
        .getByRole("heading", { name: ru ? "Сверх лимита" : "Чектен ашты" })
        .waitFor();
      for (const v of ["60 г", "66 г", "6 г"])
        await main.getByText(v, { exact: true }).first().waitFor();
      await page.addScriptTag({ path: axe });
      for (const width of [390, 768, 1440]) {
        const key = [language, theme, width].join("-");
        await page.setViewportSize({ width, height: 960 });
        await page.evaluate(() =>
          document.fonts.ready.then(() => window.scrollTo(0, 0)),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          key,
        );
        assert.deepEqual(
          await page.evaluate(async () =>
            (
              await window.axe.run({
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          ),
          [],
          key,
        );
        if (process.env.REQUEST_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.REQUEST_SCREENSHOTS, key + ".png"),
            fullPage: true,
          });
        await main
          .getByRole("button", {
            name: ru ? "Подтвердить" : "Ырастоо",
            exact: true,
          })
          .click({ trial: true });
        console.log("OPS-10 exception and axe PASS", key);
      }
    }
  if (process.env.DIRECTOR_CAPTURES) {
    await captureDirector(page, "request-detail", main.locator("#supply-need"));
    const find = main.getByRole("searchbox", { name: "Поиск заявки" });
    await find.fill("QA-no-such-request");
    await main.getByText("По этим фильтрам заявок нет").waitFor();
    await captureDirector(page, "no-results");
    await main.getByRole("button", { name: "Сбросить фильтры" }).click();
    await main
      .getByRole("button", { name: "Отклонить запрос", exact: true })
      .click();
    const refusal = main.getByLabel("Причина отказа", { exact: true });
    await captureDirector(page, "refusal", refusal);
    await refusal.fill("Нужна проверка объёма");
    await captureDirector(page, "reject-review", refusal);
    await main.getByRole("button", { name: "Отмена", exact: true }).click();
    assert.equal(await main.getByLabel("Основание решения").inputValue(), "");
    const endpoint = "**/api/v1/auth/projects/requests/query";
    const pending = Promise.withResolvers();
    await page.route(endpoint, (route) => pending.resolve(route), { times: 1 });
    await page.reload({ waitUntil: "domcontentloaded" });
    const route = await pending.promise;
    try {
      await main.getByRole("status").filter({ hasText: "Загрузка" }).waitFor();
      await captureDirector(page, "request-loading");
    } finally {
      await route.abort("failed");
    }
    const retry = main.getByRole("button", { name: "Повторить", exact: true });
    await retry.waitFor();
    await captureDirector(page, "request-network");
    await retry.click();
    await main.getByRole("heading", { name: "Сверх лимита" }).waitFor();
  }
  const confirm = main.getByRole("button", {
    name: "Подтвердить",
    exact: true,
  });
  await confirm.click();
  await main
    .getByRole("status")
    .filter({ hasText: "Укажите основание" })
    .waitFor();
  await captureDirector(
    page,
    "reason-required",
    main.getByLabel("Основание решения"),
  );
  await main.getByLabel("Основание решения").fill("Проверено по проекту");
  await captureDirector(page, "confirmation");
  await confirm.click();
  await main.getByRole("heading", { name: "Согласована" }).waitFor();
  await captureDirector(page, "approved");
  await main.getByText("Без резерва", { exact: true }).waitFor();
  await page.reload();
  await main.getByText("Нет заявок на рассмотрении", { exact: true }).waitFor();
  await captureDirector(page, "no-requests");
  await main.getByRole("button", { name: historyRu }).click();
  await main.getByText("Проверено по проекту", { exact: true }).waitFor();
  await captureDirector(page, "history");
  console.log("OPS-10 director decision, unreserved, history and reload PASS");
  await main.getByRole("link", { name: "Дефекты", exact: true }).click();
  const journalHeading = main.getByRole("heading", {
    name: "Журнал дефектов",
    exact: true,
  });
  await journalHeading.waitFor().catch(async (error) => {
    console.error(
      "Journal navigation",
      new URL(page.url()).pathname,
      new URL(page.url()).searchParams.get("view"),
      await main.locator("h1,h2,[role=status],[role=alert]").allTextContents(),
    );
    throw error;
  });
  assert.equal(
    await main
      .getByRole("button", { name: /^Журнал дефектов ·/ })
      .getAttribute("aria-pressed"),
    "true",
  );
  if (process.env.DIRECTOR_CAPTURES) {
    const scope = main.getByRole("combobox", { name: "Область работы" });
    const project = scope
      .locator("option")
      .filter({ hasText: "Ала-Тоо" })
      .first();
    await project.waitFor({ state: "attached" });
    await scope.selectOption(await project.getAttribute("value"));
    const critical = main
      .locator('[data-defect="OPEN"][data-critical="true"]')
      .first();
    const closed = main.locator('[data-defect="CLOSED"]').first();
    await critical.waitFor();
    await closed.waitFor();
    await captureDirector(page, "journal", journalHeading);
    await captureDirector(page, "critical", critical);
    await captureDirector(page, "closed", closed);
    await main.getByRole("button", { name: /^Дополнительный объём ·/ }).click();
    const extra = main.locator('[data-extra="pending"]').first();
    await extra.locator('input[name="reason"]').fill("Объём уже учтён в плане");
    await captureDirector(page, "extra-review", extra);
    await extra.locator('button[value="no"]').click();
    const decided = main
      .locator('[data-extra="decided"]')
      .filter({ hasText: "Объём уже учтён в плане" })
      .first();
    await decided.waitFor();
    await captureDirector(page, "extra-rejected", decided);
    const revised = scope
      .locator("option")
      .filter({ hasText: "Асман" })
      .first();
    await revised.waitFor({ state: "attached" });
    await scope.selectOption(await revised.getAttribute("value"));
    await main
      .getByRole("button", { name: /^Дополнительный объём · 1$/ })
      .click();
    await extra.getByText(/План изменён/).waitFor();
    assert.equal(await extra.locator('button[value="yes"]').isDisabled(), true);
    await captureDirector(page, "plan-changed", extra);
  }
  await page.goto(origin + "/requests");
  await main.locator("[data-approvals] footer a").click();
  await main.getByRole("button", { name: historyRu }).waitFor();
  const receive = await reserveDemo();
  for (const language of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      const ru = language === "ru";
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.reload();
      await main
        .getByRole("button", { name: ru ? historyRu : historyKy })
        .click();
      for (const name of [
        "40 г",
        "26 г",
        ru ? "Частичный резерв" : "Жарым-жартылай резерв",
      ])
        await main.getByText(name, { exact: true }).waitFor();
      await main.locator("p").filter({ hasText: "Основная зона" }).waitFor();
      await page.addScriptTag({ path: axe });
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(
          await page.evaluate(async () =>
            (
              await window.axe.run({
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => v.id),
          ),
          [],
        );
        const key = ["OPS-11", language, theme, width].join("-");
        if (process.env.REQUEST_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.REQUEST_SCREENSHOTS, key + ".png"),
            fullPage: true,
          });
        console.log(key, "PASS");
      }
    }
  const consume = await receive();
  for (const language of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.reload();
      await main
        .getByRole("button", {
          name: language === "ru" ? historyRu : historyKy,
        })
        .click();
      for (const [label, value] of language === "ru"
        ? [
            ["В пути", "12 г"],
            ["Получено", "28 г"],
            ["Осталось обеспечить", "26 г"],
          ]
        : [
            ["Жолдо", "12 г"],
            ["Алынды", "28 г"],
            ["Камсыздоо калды", "26 г"],
          ]) {
        const pair = main
          .locator("dl > div")
          .filter({ has: page.getByText(label, { exact: true }) });
        await pair.getByText(value, { exact: true }).waitFor();
      }
      await main.locator("summary").filter({ hasText: "Транзит" }).click();
      await main.getByText("QA-OUT", { exact: false }).waitFor();
      await page.addScriptTag({ path: axe });
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await main.getByText("28 г", { exact: true }).scrollIntoViewIfNeeded();
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(
          await page.evaluate(async () =>
            (
              await window.axe.run({
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => v.id),
          ),
          [],
        );
        if (language === "ru" && theme === "light" && width === 1440) {
          await captureDirector(
            page,
            "transit-request",
            main.locator("#supply-need"),
          );
          await captureDirector(
            page,
            "dispatch",
            main.getByText("QA-OUT", { exact: false }).first(),
          );
        }
        const key = ["OPS-12", language, theme, width].join("-");
        if (process.env.REQUEST_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.REQUEST_SCREENSHOTS, key + ".png"),
            fullPage: true,
          });
        await main.locator('a[href="#supply-need"]').click();
        assert.ok(page.url().endsWith("#supply-need"));
        console.log(key, "PASS");
      }
    }
  for (const language of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      const ru = language === "ru";
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.goto(origin + "/storage");
      await main.getByRole("button", { name: /QA площадка/ }).click();
      await main
        .getByRole("button", {
          name: ru ? "Места хранения" : "Сактоо жайлары",
          exact: true,
        })
        .click();
      await main
        .getByText(ru ? "Остатки и движения" : "Калдыктар жана кыймылдар", {
          exact: true,
        })
        .click();
      const panel = main
        .locator("details[open]")
        .filter({ hasText: ru ? "Запас бригады" : "Бригаданын запасы" });
      for (const [label, value] of ru
        ? [
            ["Остаток", "28 г"],
            ["Распределено", "18 г"],
            ["Свободно", "10 г"],
          ]
        : [
            ["Калдык", "28 г"],
            ["Бөлүштүрүлдү", "18 г"],
            ["Бош калдык", "10 г"],
          ]) {
        await panel
          .locator("dl > div")
          .filter({ has: page.getByText(label, { exact: true }) })
          .getByText(value, { exact: true })
          .waitFor();
      }
      await page.addScriptTag({ path: axe });
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await panel.locator("li").first().scrollIntoViewIfNeeded();
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(
          await page.evaluate(async () =>
            (
              await window.axe.run({
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => v.id),
          ),
          [],
        );
        const key = ["OPS-13", language, theme, width].join("-");
        if (process.env.REQUEST_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.REQUEST_SCREENSHOTS, key + ".png"),
            fullPage: true,
          });
        console.log(key, "PASS");
      }
    }
  if (process.env.DIRECTOR_CAPTURES) {
    const action = (name) =>
      main.getByRole("button", { name, exact: true }).click();
    await action("Назначить ответственного");
    await main
      .getByRole("heading", { name: "Передача ответственности", exact: true })
      .waitFor();
    await captureDirector(page, "crew-change");
    await action("Отмена");
    await action("Новое место");
    await main.locator('form [name="name"]').fill("Дубль");
    await main
      .getByRole("combobox", { name: "Тип места" })
      .selectOption("BRIGADE");
    const crew = main.locator("select[name=brigadeId]");
    const opt = crew.locator("option").filter({ hasText: /№01/ }).first();
    await opt.waitFor({ state: "attached" });
    await crew.selectOption(await opt.getAttribute("value"));
    await action("Создать место");
    await main.getByText("Место уже есть", { exact: true }).waitFor();
    await captureDirector(page, "duplicate");
    await action("Места хранения");
    await main.getByRole("button", { name: "Новое место" }).waitFor();
  }
  const seedVariants = await consume();
  for (const language of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      const ru = language === "ru";
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.goto(origin + "/requests");
      await main.locator("[data-approvals] footer a").click();
      const journal = main.locator("details").filter({
        has: page.locator("summary").filter({
          hasText: ru
            ? "Возвраты и прямые передачи"
            : "Кайтаруулар жана түз өткөрүүлөр",
        }),
      });
      await journal.locator("summary").first().click();
      await journal.getByRole("heading", { name: /QA-RETURN-302/ }).waitFor();
      await journal
        .getByText(ru ? "В карантине · 1 г" : "Карантинде · 1 г", {
          exact: true,
        })
        .waitFor();
      await journal
        .getByText(ru ? "История документа" : "Документтин таржымалы", {
          exact: true,
        })
        .click();
      await journal.getByText("Повреждена упаковка", { exact: true }).waitFor();
      if (ru && theme === "light")
        await captureDirector(
          page,
          "quarantine",
          journal.getByText("Повреждена упаковка", { exact: true }),
        );
      await page.addScriptTag({ path: axe });
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await journal.scrollIntoViewIfNeeded();
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(
          await journal.evaluate(async (node) =>
            (
              await window.axe.run(node, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => v.id),
          ),
          [],
        );
        const key = ["OPS-15", language, theme, width].join("-");
        if (process.env.REQUEST_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.REQUEST_SCREENSHOTS, key + ".png"),
          });
        console.log(key, "PASS");
      }
      const registry = main.locator("details").filter({
        has: page.locator("summary").filter({
          hasText: ru
            ? "Расхождения по материалам"
            : "Материалдар боюнча айырмачылыктар",
        }),
      });
      await registry.locator("summary").first().click();
      await registry.getByRole("heading", { name: /QA-CASE-401/ }).waitFor();
      if (process.env.DIRECTOR_CAPTURES && ru && theme === "light") {
        const reviewer = registry
          .locator("summary")
          .filter({ hasText: "Проверяющий" })
          .first();
        await reviewer.click();
        await captureDirector(page, "reviewer", reviewer);
        await reviewer.click();
      }
      await registry
        .getByText("Документы поставки сверены", { exact: false })
        .first()
        .waitFor();
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await registry.scrollIntoViewIfNeeded();
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(
          await registry.evaluate(async (node) =>
            (
              await window.axe.run(node, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => v.id),
          ),
          [],
        );
        const key = ["OPS-17", language, theme, width].join("-");
        if (process.env.REQUEST_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.REQUEST_SCREENSHOTS, key + ".png"),
          });
        console.log(key, "PASS");
      }
      if (ru && theme === "light") {
        for (const [action, state] of [
          ["Согласовать", "Согласовано, ожидает проведения"],
          ["Провести по учёту", "Урегулировано"],
          ["Закрыть дело", "Остальные дела · 1"],
        ]) {
          await registry.getByLabel("Номер акта").fill("QA " + action);
          await registry
            .getByLabel("Обоснование")
            .fill("Проверено по ведомости");
          await registry.getByRole("checkbox").check();
          await registry
            .getByRole("button", { name: action, exact: true })
            .click();
          await registry.getByText(state, { exact: true }).waitFor();
        }
        if (process.env.DIRECTOR_CAPTURES) {
          const chain = registry
            .locator("details")
            .filter({
              has: page
                .locator("summary")
                .filter({ hasText: "История проверки" }),
            })
            .first();
          if (await chain.count()) {
            if (!(await chain.evaluate((el) => el.open)))
              await chain.locator("summary").first().click();
            await captureDirector(page, "correction", chain);
          }
        }
        console.log(
          "OPS-17 director approval, separate posting and closure HTTPS PASS",
        );
      }
      await page.goto(origin + "/catalog");
      const equip = main.locator("details").filter({
        has: page.locator("summary").filter({
          hasText: ru
            ? "Оборудование и инструменты"
            : "Жабдуулар жана шаймандар",
        }),
      });
      await equip.locator("summary").first().click();
      await equip.getByText("№ INS-0101", { exact: true }).waitFor();
      await equip.getByText("Стойки опалубки", { exact: true }).waitFor();
      await equip.getByRole("searchbox").fill("INS-0101");
      assert.equal(
        await equip.getByText("Стойки опалубки", { exact: true }).count(),
        0,
      );
      await equip
        .getByText(ru ? "История движения" : "Кыймыл таржымалы", {
          exact: true,
        })
        .click();
      await equip.getByText(/QA-IN-101/).waitFor();
      await equip
        .getByText(ru ? /Эксплуатация запрещена/ : /Колдонууга тыюу салынат/)
        .waitFor();
      await equip
        .getByText(ru ? /Проверка просрочена/ : /Текшерүү мөөнөтү өттү/)
        .waitFor();
      const maintenance = equip.getByText(
        ru ? "История обслуживания" : "Тейлөө таржымалы",
        { exact: true },
      );
      await maintenance.click();
      await equip.getByText(/QA-FAULT-101/).waitFor();
      await equip.getByText(/QA-CHECK-101/).waitFor();
      if (ru && theme === "light")
        await captureDirector(
          page,
          "maintenance",
          equip.getByText(/QA-FAULT-101/).first(),
        );
      await maintenance.click();
      const chooseAction = equip.getByRole("combobox").first();
      await chooseAction.selectOption("schedule");
      await equip.locator("select[name=person]").waitFor();
      await chooseAction.selectOption("");
      await equip.getByText(/QA-OUT-101/).waitFor();
      if (ru && theme === "light")
        await captureDirector(
          page,
          "issue",
          equip.getByText(/QA-OUT-101/).first(),
        );
      await page.addScriptTag({ path: axe });
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await equip.scrollIntoViewIfNeeded();
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(
          await equip.evaluate(async (n) =>
            (
              await window.axe.run(n, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => v.id),
          ),
          [],
        );
        const key = ["OPS-18", language, theme, width].join("-");
        if (process.env.REQUEST_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.REQUEST_SCREENSHOTS, key + ".png"),
          });
        console.log(key, "PASS");
      }
      await equip
        .getByRole("button", { name: ru ? /Выдачи/ : /Берилгендер/ })
        .click();
      await equip
        .getByText(ru ? /Осталось вернуть/ : /Кайтарыла турганы/)
        .waitFor();
      await equip
        .getByText(ru ? "Продления срока" : "Мөөнөттү узартуу", { exact: true })
        .click();
      await equip.getByText(/QA-EXTEND-101/).waitFor();
      await equip.getByRole("checkbox").check();
      await equip
        .getByText(ru ? "Нет подходящих записей" : "Дал келген жазуу жок", {
          exact: true,
        })
        .waitFor();
      await page.goto(origin + "/brigades");
      const selector = main.getByRole("combobox", {
        name: ru ? "Область работы" : "Иш чөйрөсү",
      });
      const option = selector
        .locator("option")
        .filter({ hasText: "Ала-Тоо" })
        .first();
      await option.waitFor({ state: "attached" });
      await selector.selectOption(await option.getAttribute("value"));
      const panel = main
        .locator("details")
        .filter({
          has: page
            .locator("summary")
            .filter({ hasText: ru ? "Расход бригады" : "Бригаданын чыгымы" }),
        })
        .first();
      await panel.locator("summary").first().click();
      for (const text of ru
        ? ["Заявлено · 8 г", "Списано · 5 г", "На проверке · 3 г"]
        : ["Билдирилди · 8 г", "Эсептен чыгарылды · 5 г", "Текшерүүдө · 3 г"])
        await panel.getByText(text, { exact: true }).waitFor();
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await panel.scrollIntoViewIfNeeded();
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await page.addScriptTag({ path: axe });
        assert.deepEqual(
          await panel.evaluate(async (node) =>
            (
              await window.axe.run(node, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => v.id),
          ),
          [],
        );
        const key = ["OPS-14", language, theme, width].join("-");
        if (process.env.REQUEST_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.REQUEST_SCREENSHOTS, key + ".png"),
          });
        console.log(key, "PASS");
      }
    }
  if (!process.env.DIRECTOR_CAPTURES) return seedVariants;
  await seedVariants((investigate) =>
    captureVariants(page, origin, investigate),
  );
}
