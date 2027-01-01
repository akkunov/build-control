import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

// Only the disposable HTTPS tenant created by integration.mjs.
export async function testLibrary(page, origin) {
  const main = page.getByRole("main");
  const button = (name) =>
    main.getByRole("button", { name, exact: typeof name === "string" });
  const heading = (name) => main.getByRole("heading", { name, exact: true });
  const folder = process.env.BC_LIBRARY_SHOTS;
  if (folder) await mkdir(folder, { recursive: true });
  const issues = [];
  const log = (message) => {
    if (["warning", "error"].includes(message.type()))
      issues.push(message.type());
  };
  const onError = (error) => issues.push(error.name);
  page.on("pageerror", onError);
  page.on("console", log);
  async function open(ky = false) {
    const title = ky ? "Даяр маалымдама" : "Готовый справочник";
    await button(title).click();
    await heading(title).waitFor();
    await heading((ky ? "Табылды" : "Найдено") + " · 5614").waitFor();
  }
  async function search(text) {
    await main.getByLabel("Название или размер", { exact: true }).fill(text);
    await button("Найти").click();
  }
  async function save(name) {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === origin + "/api/v1/auth/catalog/command",
      ),
      button("Добавить · " + name).click(),
    ]);
    assert.equal(response.status(), 200);
    await main.getByText("Сохранено", { exact: true }).waitFor();
    await main.locator("fieldset:enabled").waitFor();
  }
  for (const language of ["ky", "ru"]) {
    for (const theme of ["dark", "light"]) {
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.goto(origin + "/catalog");
      const ky = language === "ky";
      await open(ky);
      assert.ok((await page.title()).trim());
      assert.equal(
        await page.locator("html").getAttribute("lang"),
        language + "-KG",
      );
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      assert.equal(await main.locator("form select option").count(), 101);
      assert.equal(await main.locator("section ul > li").count(), 20);
      await page.addScriptTag({ path: axe });
      for (const width of [320, 390, 768, 1440]) {
        const id = [language, theme, width].join("-");
        await page.setViewportSize({ width, height: width < 500 ? 844 : 960 });
        await page.evaluate(async () => {
          await document.fonts.ready;
          window.scrollTo(0, 0);
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          );
        });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          id,
        );
        if (folder) await page.screenshot({ path: join(folder, id + ".png") });
        const violations = await page.evaluate(async () => {
          const result = await window.axe.run({
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            },
          });
          return result.violations.map((v) => [
            v.id,
            v.nodes.map((n) => n.target),
          ]);
        });
        assert.deepEqual(
          violations,
          [],
          id + " " + JSON.stringify(violations).slice(0, 360),
        );
        console.log("OPS-08 library HTTPS: layout + axe PASS", id);
      }
      if (ky) {
        await main
          .getByLabel("Аталышы же өлчөмү", { exact: true })
          .fill("Шуруповерт 18 В");
        await button("Табуу").click();
        await button("Кошуу · Аккумуляторлуу бурама бурагыч 18 В").waitFor();
      }
    }
  }
  const first = await main.locator("section li strong").first().innerText();
  await button("Далее").click();
  await main.getByText(first, { exact: true }).waitFor({ state: "detached" });
  await button("Назад").click();
  await main.getByText(first, { exact: true }).waitFor();
  await button(/^Расходники/).click();
  await heading("Найдено · 1323").waitFor();
  await button(/^Инструмент и оборудование/).click();
  await heading("Найдено · 764").waitFor();
  await main.locator("form select").selectOption("drilling");
  await button("Добавить · Перфоратор SDS-plus 800 Вт").waitFor();
  await button("Сбросить фильтры").click();
  await heading("Найдено · 5614").waitFor();
  await search("___absent___");
  await main.getByText("Ничего не найдено", { exact: true }).waitFor();
  await search("600 x 300 х 200 газоблок");
  await heading("Найдено · 1").waitFor();
  await button(/^Единицы/).click();
  await heading("Единицы · 32").waitFor();
  await save("Гектар");
  await open();
  await button(/^Единицы/).click();
  await main
    .locator("section li")
    .filter({ hasText: "Гектар" })
    .getByText("Уже в каталоге")
    .waitFor();
  await button(/^Инструмент и оборудование/).click();
  await heading("Найдено · 764").waitFor();
  const tool = "Шуруповёрт аккумуляторный 18 В";
  await search("Аккумуляторлуу 18 бурагыч");
  await page.setViewportSize({ width: 390, height: 844 });
  await save(tool);
  await heading(tool).waitFor();
  await page.reload();
  await open();
  await search(tool);
  await main
    .locator("section li")
    .filter({ hasText: tool })
    .getByText("Уже в каталоге")
    .waitFor();
  assert.equal(await button("Добавить · " + tool).count(), 0);
  if (folder) await page.screenshot({ path: join(folder, "added.png") });
  await button("К своему каталогу").click();
  await page.setViewportSize({ width: 1440, height: 960 });
  page.off("pageerror", onError);
  page.off("console", log);
  assert.deepEqual(issues, []);
  console.log(
    "OPS-08 library HTTPS: pagination, category, bilingual and dimension search, unit and card adoption, reload and console PASS",
  );
}
