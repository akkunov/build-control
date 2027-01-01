import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

// Only the disposable, authenticated director context from integration.mjs.
export async function testWorkLibrary(page, origin) {
  const main = page.getByRole("main");
  const button = (name) => main.getByRole("button", { name, exact: true });
  const folder = process.env.BC_WORK_SHOTS;
  if (folder) await mkdir(folder, { recursive: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("console", (message) => {
    if (["warning", "error"].includes(message.type()))
      errors.push(message.type());
  });
  const fixture = await page.evaluate(async () => {
    const session = await (await fetch("/api/v1/auth/session")).json();
    const tenantId = session.principal.memberships[0].tenantId;
    const response = await fetch("/api/v1/auth/projects/command", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tenantId,
        commandKey: crypto.randomUUID(),
        kind: "CREATE",
        name: "QA Library",
        address: "Ош, Учебная улица, 24",
        foremanId: null,
        layout: {
          blocks: 1,
          floors: 1,
          numbering: { start: 1, skipZero: true },
        },
      }),
    });
    return response.status;
  });
  assert.equal(fixture, 200);
  async function open(ky = false) {
    await button(
      ky ? "Маалымдамадан тандоо" : "Выбрать из справочника",
    ).click();
    await main
      .getByText(ky ? "Табылды 945 жалпы 945" : "Найдено 945 из 945", {
        exact: true,
      })
      .waitFor();
    assert.equal(await main.locator("#work-library").count(), 1);
  }
  async function view(ky) {
    await page.goto(origin + "/projects");
    await main
      .locator("[data-project-card] h2 button")
      .filter({ hasText: "QA Library" })
      .click();
    await button(ky ? "Иш планы" : "План работ").click();
    await open(ky);
  }
  async function search(value, ky = false) {
    await main
      .getByLabel(ky ? "Аталышы же коду" : "Название или код", { exact: true })
      .fill(value);
    await button(ky ? "Издөө" : "Найти").click();
  }
  for (const language of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      const ky = language === "ky";
      await view(ky);
      assert.equal(
        await main.locator('select[name="category"] option').count(),
        43,
      );
      const section = main.locator('section[aria-labelledby="work-library"]');
      assert.equal(await section.locator("article").count(), 20);
      await page.addScriptTag({ path: axe });
      for (const width of [320, 390, 768, 1440]) {
        const id = [language, theme, width].join("-");
        await page.setViewportSize({ width, height: width < 500 ? 844 : 960 });
        await section.evaluate(async (el) => {
          await document.fonts.ready;
          el.scrollIntoView({ block: "start" });
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          );
        });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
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
          id + " " + JSON.stringify(violations).slice(0, 450),
        );
        console.log("OPS-02 work library HTTPS layout + axe PASS", id);
      }
      if (ky) {
        await search("бетонирование колонн", true);
        await button("Тандоо · Мамычаларды бетондоо").click();
        await button("Компаниянын маалымдамасына кошуу").waitFor();
        await button("Жокко чыгаруу").click();
        await button("Иш планына кайтуу").click();
        await main.locator('[data-found="0"]').waitFor();
      }
    }
  await button("Следующая страница").click();
  await main.getByText("Страница 2", { exact: true }).waitFor();
  await button("Предыдущая страница").click();
  await main.getByText("Страница 1", { exact: true }).waitFor();
  await main.locator('select[name="category"]').selectOption("W12");
  await search("несуществующий код");
  await main.getByText("Найдено 0 из 945", { exact: true }).waitFor();
  await button("Сбросить").click();
  await main.getByText("Найдено 945 из 945", { exact: true }).waitFor();
  await main.locator('select[name="category"]').selectOption("W12");
  await search("мамычаларды бетондоо");
  await button("Выбрать · Бетонирование колонн").click();
  await main.getByText("м³", { exact: true }).waitFor();
  const add = button("Добавить в справочник компании");
  if (folder) await page.screenshot({ path: join(folder, "confirm.png") });
  await page.context().setOffline(true);
  try {
    await page.waitForFunction(() => !navigator.onLine);
    await add.click();
    await button("Повторить").waitFor();
  } finally {
    await page.context().setOffline(false);
  }
  await page.waitForFunction(() => navigator.onLine);
  const [response] = await Promise.all([
    page.waitForResponse(origin + "/api/v1/auth/projects/plans/command"),
    button("Повторить").click(),
  ]);
  assert.equal(response.status(), 200);
  await main.getByText("Сохранено", { exact: true }).waitFor();
  await main.locator('[data-found="1"]').waitFor();
  await main.getByText("Нет утверждённых работ", { exact: true }).waitFor();
  await main
    .locator("[data-work]")
    .getByText("Бетонирование колонн · м³", { exact: true })
    .waitFor();
  await view(false);
  await search("BC-W12-001");
  await main.getByText("Код уже есть", { exact: true }).waitFor();
  assert.equal(await button("Выбрать · Бетонирование колонн").count(), 0);
  await search("BC-W12-002");
  await button("Выбрать · Бетонирование пилонов").click();
  await main.getByText(/Единица компании/).waitFor();
  await button("Отмена").click();
  assert.deepEqual(errors, []);
  console.log(
    "OPS-02 work library HTTPS: search RU/KY, filter, cancel, pages, offline retry, persist, existing unit and no plan PASS",
  );
}
