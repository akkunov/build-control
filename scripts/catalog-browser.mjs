import { captureDirector } from "./director-capture.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";

const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

async function checkCatalogViews(page, origin) {
  for (const language of ["ru", "ky"]) {
    for (const theme of ["light", "dark"]) {
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.reload();
      await page.getByRole("heading", { name: "Дрель 18 В" }).waitFor();
      assert.equal(
        await page.locator("html").getAttribute("lang"),
        language + "-KG",
      );
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      await page.addScriptTag({ path: axe });
      const action = (name) =>
        page.getByRole("main").getByRole("button", { name, exact: true });
      for (const width of [1440, 768, 390]) {
        await page.setViewportSize({
          width,
          height: width === 390 ? 844 : 960,
        });
        await action(
          language === "ru" ? "Новый материал" : "Жаңы материал",
        ).click();
        const cancel = action(language === "ru" ? "Отмена" : "Жокко чыгаруу");
        await cancel.waitFor();
        const id = [language, theme, width].join("-");
        await page.evaluate(() => document.fonts.ready.then(() => true));
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          id,
        );
        if (width === 768) {
          const role = page.getByRole("banner").locator(":scope > span");
          assert.ok(
            await role.evaluate(
              (node) => node.getBoundingClientRect().height <= 32,
            ),
            id,
          );
        }
        const folder = process.env.CATALOG_SCREENSHOTS;
        if (folder) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: join(folder, id + ".png") });
        }
        if (width === 390) {
          // Let the catalog focus its newly mounted panel before scrolling to the actions.
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => resolve()),
                ),
              ),
          );
          await cancel.evaluate((node) =>
            node.scrollIntoView({ block: "center" }),
          );
          for (const button of await page.locator("main form button").all()) {
            assert.ok(
              await button.evaluate((node) => {
                const box = node.getBoundingClientRect();
                return node.contains(
                  document.elementFromPoint(
                    box.x + box.width / 2,
                    box.y + box.height / 2,
                  ),
                );
              }),
              id,
            );
          }
          if (folder)
            await page.screenshot({ path: join(folder, id + "-actions.png") });
        }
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
        assert.deepEqual(violations, [], id);
        await cancel.click();
        await page.getByRole("heading", { name: "Дрель 18 В" }).waitFor();
        console.log("Catalog create/cancel, layout and axe PASS", id);
      }
    }
  }
}

// Only run against the disposable director session, after fixture verification.
export async function testCatalog(page, origin) {
  const main = page.getByRole("main");
  const button = (name) => main.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const input = (name) => main.locator('form [name="' + name + '"]');
  async function submit(label = "Сохранить") {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === origin + "/api/v1/auth/catalog/command",
      ),
      click(label),
    ]);
    assert.equal(response.status(), 200);
    await main.getByText("Сохранено", { exact: true }).waitFor();
    await main.locator("fieldset:enabled").waitFor();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("nav:visible summary").click();
  const activeTenant = await page
    .locator('main + nav > a[href^="/home?tenant="]')
    .evaluate((a) => new URL(a.href).searchParams.get("tenant"));
  assert.ok(activeTenant);
  await page
    .locator(
      'nav a[href^="/storage?"][href*="view=warehouse"][href*="tenant=' +
        activeTenant +
        '"]:visible',
    )
    .first()
    .click();
  await main
    .locator(
      '[data-supply="warehouse"][data-ready="true"] a[href="/catalog?tenant=' +
        activeTenant +
        '"]',
    )
    .click();
  await page.setViewportSize({ width: 1440, height: 960 });
  await click("Новая категория");
  await input("name").fill("Оснастка");
  await captureDirector(page, "category", main.locator("form").first());
  await submit();
  await click("Новая единица");
  await input("symbol").fill("шт.");
  await captureDirector(page, "unit", main.locator("form").first());
  await submit();
  await click("Новый материал");
  await input("name").fill("Дрель");
  await input("categoryId").selectOption({ label: "Оснастка" });
  await input("unitId").selectOption({ label: "шт." });
  await input("usage").selectOption("RETURNABLE");
  await input("tracking").selectOption("INDIVIDUAL");
  await captureDirector(page, "new-material", main.locator("form").first());
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Новая единица");
  await click("Отмена");
  assert.equal(await input("name").inputValue(), "Дрель");
  assert.equal(
    await input("categoryId").locator("option:checked").innerText(),
    "Оснастка",
  );
  await click("Новая категория");
  await input("name").fill("Электроинструмент");
  await submit();
  assert.equal(
    await input("categoryId").locator("option:checked").innerText(),
    "Электроинструмент",
  );
  assert.equal(
    await input("unitId").locator("option:checked").innerText(),
    "шт.",
  );
  assert.equal(await input("usage").inputValue(), "RETURNABLE");
  assert.equal(await input("tracking").inputValue(), "INDIVIDUAL");
  assert.equal(await input("name").inputValue(), "Дрель");
  await submit("Создать материал");
  const heading = (name) => main.getByRole("heading", { name, exact: true });
  await heading("Дрель").waitFor();
  await captureDirector(page, "catalog", undefined);
  await click("Единицы");
  await button("Новая единица").waitFor();
  await captureDirector(page, "units");
  await click("Каталог материалов");
  const category = main.getByRole("combobox", {
    name: "Категория",
    exact: true,
  });
  await category.selectOption({ label: "Оснастка" });
  await button("Сбросить фильтры").waitFor();
  await category.selectOption({ label: "Электроинструмент" });
  await heading("Дрель").waitFor();
  await page.setViewportSize({ width: 1440, height: 960 });
  await click("Изменить");
  assert.equal(await input("unitId").count(), 0);
  await input("name").fill("Дрель 18 В");
  await captureDirector(page, "edit-material", main.locator("form").first());
  await submit();
  await page.reload();
  await heading("Дрель 18 В").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  const search = main.getByRole("searchbox");
  await search.fill("Кабель");
  await click("Сбросить фильтры");
  await click("В архив");
  await submit("В архив");
  await captureDirector(page, "archive");
  await click("Восстановить");
  await captureDirector(page, "restore-material", main.locator("form").first());
  await submit("Восстановить");
  await heading("Дрель 18 В").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await main.getByText("Нормы и потребность", { exact: true }).click();
  const panel = main
    .locator("details")
    .filter({ has: page.getByText("Нормы и потребность", { exact: true }) });
  async function saveNorm(name) {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/projects/norms/command")),
      click(name),
    ]);
    assert.equal(response.status(), 200);
    await panel.getByText("Запись сохранена", { exact: true }).waitFor();
  }
  await panel.locator('[name="quantity"]').fill("4");
  await panel.locator('[name="reason"]').fill("Контрольное обоснование");
  await saveNorm("Сохранить вручную");
  await panel.getByText("Новая версия", { exact: true }).click();
  await panel.locator('[name="rate"]').fill("0,5");
  await panel.locator('[name="reserve"]').fill("10");
  await captureDirector(page, "norms", panel.locator('[name="rate"]'));
  assert.equal(await panel.locator('[name="verified"]').isChecked(), false);
  await panel
    .locator('[name="basis"]')
    .fill("Проверка специалиста, тестовый расчёт");
  await panel.locator('[name="verified"]').check();
  await saveNorm("Утвердить норму");
  await saveNorm("Рассчитать потребность");
  {
    await panel
      .getByRole("button", { name: "Развернуть", exact: true })
      .click();
    await captureDirector(
      page,
      "priority",
      panel
        .getByRole("heading", { name: "Приоритет нормы", exact: true })
        .first(),
    );
    await panel
      .getByRole("button", { name: "Свернуть карточку", exact: true })
      .click();
  }
  await captureDirector(page, "need", panel.first());
  for (const language of ["ru", "ky"])
    for (const theme of ["light", "dark"]) {
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.reload();
      await main
        .getByText(
          language === "ru" ? "Нормы и потребность" : "Ченемдер жана керектөө",
          { exact: true },
        )
        .click();
      await main
        .getByText(
          language === "ru" ? "История расчётов (2)" : "Эсептөө тарыхы (2)",
          { exact: true },
        )
        .click();
      await main
        .getByText("Контрольное обоснование", { exact: false })
        .waitFor();
      await page.addScriptTag({ path: axe });
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        const key = [language, theme, width].join("-");
        await main
          .getByText(
            language === "ru"
              ? "Нормы и потребность"
              : "Ченемдер жана керектөө",
            { exact: true },
          )
          .evaluate((el) => el.scrollIntoView({ block: "start" }));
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
        if (process.env.NORMS_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.NORMS_SCREENSHOTS, key + ".png"),
          });
        console.log(
          "OPS-09 manual, approval, calculation, history and axe PASS",
          key,
        );
      }
    }
  await page.evaluate(() => window.scrollTo(0, 0));
  await checkCatalogViews(page, origin);
  if (process.env.DIRECTOR_CAPTURES) {
    await page
      .context()
      .addCookies([{ name: "bc-language", value: "ru", url: origin }]);
    await page.goto(origin + "/catalog");
    await click("Новый материал");
    await input("name").fill("Гипс Г-5");
    if (
      await input("categoryId")
        .getByRole("option", { name: "Сухие смеси", exact: true })
        .count()
    )
      await input("categoryId").selectOption({ label: "Сухие смеси" });
    else {
      await click("Новая категория");
      await input("name").fill("Сухие смеси");
      await submit();
    }
    await input("unitId").waitFor();
    if (
      await input("unitId")
        .getByRole("option", { name: "кг", exact: true })
        .count()
    )
      await input("unitId").selectOption({ label: "кг" });
    else {
      await click("Новая единица");
      await input("symbol").fill("кг");
      await submit();
    }
    await submit("Создать материал");
    await heading("Гипс Г-5").waitFor();
    await captureDirector(page, "gypsum", heading("Гипс Г-5"));
    await main
      .getByRole("button", { name: /Цемент М400/ })
      .first()
      .click();
    await heading("Цемент М400").waitFor();
    await click("В архив");
    const [blocked] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === origin + "/api/v1/auth/catalog/command",
      ),
      click("В архив"),
    ]);
    assert.equal(blocked.status(), 409);
    await main
      .getByText("Материал используется. Архивирование недоступно.", {
        exact: true,
      })
      .waitFor();
    await captureDirector(page, "archive-blocked");
    await click("Отмена");
  }
  console.log(
    "OPS-08 catalog HTTPS: create, edit, reload, mobile search, archive and restore PASS",
  );
}
