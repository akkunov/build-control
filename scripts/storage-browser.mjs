import { captureDirector } from "./director-capture.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

export async function testStorage(page, origin) {
  const main = page.getByRole("main");
  const button = (name) => main.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const heading = (name) =>
    main.getByRole("heading", { name, exact: true }).waitFor();
  const field = (name) => main.locator('form [name="' + name + '"]');
  async function preferences(language, theme) {
    await page.context().addCookies([
      { name: "bc-language", value: language, url: origin },
      { name: "bc-theme", value: theme, url: origin },
    ]);
  }
  async function command(name, notice) {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === origin + "/api/v1/auth/projects/storage/command",
      ),
      click(name),
    ]);
    assert.equal(response.status(), 200);
    await main.getByRole("status").filter({ hasText: notice }).waitFor();
  }
  await preferences("ru", "light");
  await page.goto(origin + "/catalog");
  await main.getByRole("link", { name: "Склады", exact: true }).click();
  await heading("Склады");
  await click("Создать склад");
  await field("name").fill("Центральный склад");
  await field("holderId").selectOption({ index: 1 });
  await command("Создать склад", "Склад создан");
  await captureDirector(page, "warehouse-created");
  await click("Новое место");
  await captureDirector(page, "place-new");
  await field("name").fill("Зона приёмки");
  await main.getByRole("combobox", { name: "Тип места" }).selectOption("TEMP");
  await field("holderId").selectOption({ index: 1 });
  await command("Создать место", "Место создано");
  await heading("Зона приёмки");
  await captureDirector(page, "place-receiving");
  await click("Назначить ответственного");
  await heading("Передача ответственности");
  await captureDirector(page, "holder");
  await click("Отмена");
  await click("Проверить закрытие");
  await heading("Закрыть место?");
  await captureDirector(page, "place-close");
  await click("Отмена");
  await click("Все склады");
  await main.getByText("Полная инвентаризация", { exact: true }).click();
  await main
    .getByRole("combobox", { name: "Действие", exact: true })
    .selectOption("PLAN_COUNT");
  await main.locator("[data-date=due]").fill("15.01.2027");
  await field("interval").fill("30");
  await field("doc").fill("QA-COUNT-19");
  await field("reason").fill("Периодическая проверка");
  await main.locator('form input[type="checkbox"]').check();
  await command("Сохранить", "Инвентаризация обновлена");
  console.log("OPS-19 HTTPS schedule PASS");
  for (const language of ["ru", "ky"]) {
    const ru = language === "ru";
    for (const theme of ["light", "dark"]) {
      await preferences(language, theme);
      await page.reload();
      await heading("Центральный склад");
      assert.equal(
        await page.locator("html").getAttribute("lang"),
        language + "-KG",
      );
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      await page.addScriptTag({ path: axe });
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({
          width,
          height: width === 390 ? 900 : 960,
        });
        async function check(stage) {
          const key = [stage, language, theme, width].join("-");
          await page.evaluate(() => document.fonts.ready.then(() => true));
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            key,
          );
          const issues = await page.evaluate(async () =>
            (
              await window.axe.run({
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          );
          assert.deepEqual(issues, [], key);
          if (process.env.STORAGE_SCREENSHOTS) {
            if (stage === "stock" || stage === "OPS-19")
              await main
                .locator("details[open]")
                .first()
                .evaluate((el) => el.scrollIntoView({ block: "center" }));
            else await page.evaluate(() => window.scrollTo(0, 0));
            await page.screenshot({
              path: join(process.env.STORAGE_SCREENSHOTS, key + ".png"),
            });
          }
        }
        await check("list");
        const countTitle = main.getByText(
          ru ? "Полная инвентаризация" : "Толук инвентаризация",
          { exact: true },
        );
        await countTitle.click();
        await main.getByText(/15\.01\.2027/).waitFor();
        await main
          .getByText(ru ? "Журнал проверок" : "Текшерүү журналы", {
            exact: true,
          })
          .click();
        await main.getByText(/QA-COUNT-19/).waitFor();
        await check("OPS-19");
        await countTitle.click();
        await click(ru ? "Создать склад" : "Кампа түзүү");
        await main
          .getByRole("combobox", { name: ru ? "Тип склада" : "Кампанын түрү" })
          .selectOption("PROJECT");
        await field("projectId").selectOption({ index: 1 });
        await field("name").fill("Склад В");
        await field("holderId").selectOption({ index: 1 });
        await check("create");
        await click(ru ? "Отмена" : "Баш тартуу");
        await click(ru ? "Места хранения" : "Сактоо жайлары");
        await heading("Зона приёмки");
        await check("locations");
        await click(ru ? "Проверить закрытие" : "Жабууну текшерүү");
        await check("close");
        await click(ru ? "Отмена" : "Баш тартуу");
        await click(ru ? "Все склады" : "Бардык кампалар");
        await main.getByRole("button", { name: /Я · Тестовый склад/ }).click();
        await click(ru ? "Места хранения" : "Сактоо жайлары");
        await main.getByRole("button", { name: /Основная зона/ }).click();
        const title = main.getByText(
          ru ? "Остатки и движения" : "Калдыктар жана кыймылдар",
          { exact: true },
        );
        await title.click();
        for (const value of [
          "1 000 г",
          "300 г",
          "700 г",
          "Цемент М400 · QA-483",
        ])
          await main.getByText(value, { exact: true }).waitFor();
        assert.equal(await main.locator("details[open] li").count(), 1);
        await check("stock");
        if (ru && theme === "light" && width === 1440) {
          await main
            .getByRole("button", { name: "Развернуть", exact: true })
            .click();
          await captureDirector(
            page,
            "material-card",
            main.getByText("Карточка материала", { exact: true }).first(),
          );
          await main
            .getByRole("button", { name: "Свернуть карточку", exact: true })
            .click();
        }
        if (ru && theme === "light" && width === 1440)
          await captureDirector(
            page,
            "stock-item",
            main.locator("details[open] li").first(),
          );
        await title.click();
        if (
          process.env.DIRECTOR_CAPTURES &&
          ru &&
          theme === "light" &&
          width === 1440
        ) {
          await click("Проверить закрытие");
          await heading("Закрытие недоступно");
          await captureDirector(page, "place-blocked");
          await click("Отмена");
        }
        await click(ru ? "Все склады" : "Бардык кампалар");
        await main.getByRole("button", { name: /Центральный склад/ }).click();
        console.log("Storage layout and axe PASS", language, theme, width);
      }
    }
  }
  await preferences("ru", "light");
  await page.reload();
  await click("Места хранения");
  await click("Проверить закрытие");
  await command("Закрыть место", "Место закрыто");
  await page.reload();
  await click("Места хранения");
  await main.getByText("Закрыто", { exact: true }).waitFor();
  await captureDirector(page, "place-closed");
  assert.equal(await button("Проверить закрытие").count(), 0);
  await main.getByText("История ответственности", { exact: true }).click();
  await main.getByText("Место закрыто", { exact: true }).waitFor();
  console.log(
    "OPS-07 storage HTTPS: catalog, warehouse, temp location, close, reload and history PASS",
  );
}
