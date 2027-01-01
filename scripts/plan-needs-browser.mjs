import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

import { testConsolidation } from "./consolidated-browser.mjs";
import { testSupplier } from "./supplier-browser.mjs";
export async function testPlanNeeds(page, origin, browser, password) {
  const { sections, edition } =
    await import("../apps/api/dist/modules/catalog/library/index.js");
  const folder = process.env.BC_NEEDS_SHOTS;
  if (folder) await mkdir(folder, { recursive: true });
  const main = page.getByRole("main");
  const panel = main.locator('section[aria-labelledby="plan-needs"]');
  const button = (name, root = main) =>
    root.getByRole("button", { name, exact: true });
  const text = (name) => panel.getByText(name, { exact: true });
  const planned = (value) =>
    panel.locator("[data-planned]").filter({ hasText: value });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      errors.push(m.text().slice(0, 150));
  });
  page.on("response", (r) => {
    if (r.status() >= 400)
      console.log("HTTP", r.status(), new URL(r.url()).pathname);
  });
  page.setDefaultTimeout(16000);
  const populate = async ({ sections, edition, upgrade }) => {
    const session = await (await fetch("/api/v1/auth/session")).json();
    const tenantId = session.principal.memberships[0].tenantId;
    async function post(path, values, command = false) {
      const res = await fetch("/api/v1/auth/" + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tenantId,
          ...values,
          ...(command ? { commandKey: crypto.randomUUID() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(path + " " + res.status + " " + data.code);
      return data;
    }
    const input = {
      language: "ru",
      skip: [],
      target: { kind: "MATERIALS" },
      source: { kind: "SECTIONS", edition, sections },
    };
    const { digest } = await post("catalog/import/preview", input);
    const { added } = await post(
      "catalog/import/apply",
      { ...input, digest },
      true,
    );
    if (upgrade) return added;
    const { projectId } = await post(
      "projects/command",
      {
        kind: "CREATE",
        name: "QA Norms",
        address: "Ош",
        foremanId: null,
        layout: {
          blocks: 1,
          floors: 1,
          numbering: { start: 1, skipZero: true },
        },
      },
      true,
    );
    const { nodes } = await post("projects/query", { projectId });
    const { nodeId: zoneId } = await post(
      "projects/command",
      {
        projectId,
        kind: "ADD_NODE",
        level: "ZONE",
        label: "Зал",
        parentId: nodes.find((n) => n.level === "FLOOR").id,
        expectedVersion: 1,
      },
      true,
    );
    await post(
      "projects/command",
      { kind: "ACTIVATE", expectedVersion: 2, projectId },
      true,
    );
    for (const [code, volumes] of [
      ["BC-W23-010", ["12", "8"]],
      ["BC-W12-001", ["10"]],
      ["BC-W07-009", ["17"]],
      ["BC-W42-013", ["3"]],
    ]) {
      const { items, edition } = await post("projects/plans/library", {
        projectId,
        language: "ru",
        search: code,
      });
      const { id: workTypeId } = await post(
        "projects/plans/command",
        {
          projectId,
          kind: "ADOPT_WORK",
          code,
          edition,
          language: "ru",
          expectedUnitId: items[0].unitId,
        },
        true,
      );
      for (const quantity of volumes)
        await post(
          "projects/plans/command",
          {
            projectId,
            kind: "APPROVE",
            zoneId,
            workTypeId,
            quantity,
            deadline: "2099-01-01",
            note: null,
          },
          true,
        );
    }
    return added;
  };
  const codes = sections.map((s) => s.code);
  assert.equal(
    await page.evaluate(populate, {
      sections: codes.slice(0, 85),
      edition,
      upgrade: false,
    }),
    5280,
  );
  async function open(language, theme) {
    await page.context().addCookies([
      { name: "bc-language", value: language, url: origin },
      { name: "bc-theme", value: theme, url: origin },
    ]);
    await page.goto(origin + "/projects");
    assert.equal(new URL(page.url()).pathname, "/projects");
    assert.ok(await page.title());
    await main
      .locator("[data-project-card] h2 button")
      .filter({ hasText: "QA Norms" })
      .click();
    await button(language === "ru" ? "План работ" : "Иш планы").click();
    await button(
      language === "ru" ? "Материалы по плану" : "План боюнча материалдар",
    ).click();
    await panel.locator("article").first().waitFor();
    assert.equal(await panel.locator("article").count(), 5);
    await page.addScriptTag({ path: axe });
  }
  async function matrix(lang, theme, state, anchor = panel) {
    const page = anchor.page();
    for (const width of [320, 390, 768, 1440]) {
      const id = [state, lang, theme, width].join("-");
      await page.setViewportSize({ width, height: width < 500 ? 844 : 960 });
      await anchor.evaluate(async (el) => {
        await document.fonts.ready;
        el.scrollIntoView({ block: "start" });
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
      });
      if (folder)
        await page.screenshot({
          path: join(folder, id + ".png"),
          animations: "disabled",
        });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        id,
      );
      assert.equal(
        await page.locator("nextjs-portal [data-nextjs-dialog]").count(),
        0,
      );
      const checks = await page.evaluate(async () => {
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
        checks,
        [],
        id + " " + JSON.stringify(checks).slice(0, 300),
      );
      console.log("HTTPS layout + axe PASS", id);
    }
  }
  const work = panel.locator("article").filter({ hasText: "12 м²" });
  const drain = panel.locator("article").filter({ hasText: "17 м" });
  const optional = panel.locator("article").filter({ hasText: "3 шт" });
  try {
    for (const lang of ["ru", "ky"]) {
      await open(lang, lang === "ru" ? "light" : "dark");
      await drain.getByRole("button").click();
      await text(
        lang === "ru"
          ? "Подготовка участка и дренаж"
          : "Аянтты даярдоо жана дренаж",
      ).waitFor();
      assert.equal(await panel.getByRole("article").count(), 0);
      await matrix(lang, lang === "ru" ? "light" : "dark", "section");
    }
    assert.equal(
      await page.evaluate(populate, {
        sections: codes,
        edition,
        upgrade: true,
      }),
      334,
    );
    for (const lang of ["ky", "ru"])
      for (const theme of ["dark", "light"]) {
        await open(lang, theme);
        const back = lang === "ru" ? "Весь объект" : "Бүт объект";
        const none =
          lang === "ru"
            ? "Обычно без расходных материалов"
            : "Адатта сарпталма материал талап кылынбайт";
        await text(none).waitFor();
        assert.equal(
          await panel
            .getByText(lang === "ru" ? "Без расчёта" : "Эсепсиз")
            .locator("strong")
            .innerText(),
          "4",
        );
        await matrix(lang, theme, "overview");
        await optional.getByRole("button").click();
        await panel.getByRole("searchbox").waitFor();
        await text(none).waitFor();
        assert.equal(await panel.locator("article").count(), 0);
        await matrix(lang, theme, "optional");
        await button(back, panel).click();
        await drain.getByRole("button").click();
        await text(
          lang === "ru"
            ? "Труба дренажная перфорированная без фильтра"
            : "Чыпкасыз тешиктүү дренаж түтүгү",
        ).waitFor();
        assert.equal(await panel.getByRole("article").count(), 1);
        await matrix(lang, theme, "drain");
        await button(lang === "ru" ? "Проверить" : "Текшерүү", panel).click();
        assert.equal(await panel.locator('[name="rate"]').inputValue(), "");
        assert.equal(
          await panel.locator('[name="verified"]').isChecked(),
          false,
        );
        await matrix(lang, theme, "unverified");
        await button(back, panel).click();
        await work.getByRole("button").click();
        await text("8,5 кг/м²").waitFor();
        assert.equal(await panel.getByRole("article").count(), 1);
        await matrix(lang, theme, "choices");
        await button(lang === "ru" ? "Проверить" : "Текшерүү", panel).click();
        await panel.locator('[name="rate"]').waitFor();
        assert.equal(await panel.locator('[name="rate"]').inputValue(), "8,5");
        assert.equal(
          await panel.locator('[name="verified"]').isChecked(),
          false,
        );
        assert.match(
          await panel.getByRole("link").getAttribute("href"),
          /knauf.com.*#page=5/,
        );
        await matrix(lang, theme, "verification");
      }
    await button("Утвердить норму", panel).click();
    assert.equal(
      await panel
        .locator('[name="basis"]')
        .evaluate((el) => el.validity.valueMissing),
      true,
    );
    await panel.locator("select").selectOption("PROJECT");
    await panel.locator('[name="basis"]').fill("Проверка QA, слой 10 мм");
    await button("Утвердить норму", panel).click();
    assert.equal(
      await panel
        .locator('[name="verified"]')
        .evaluate((el) => el.validity.valueMissing),
      true,
    );
    await panel.locator('[name="verified"]').check();
    await panel.locator('[name="rate"]').fill("8,50");
    assert.equal(await panel.locator('[name="verified"]').isChecked(), false);
    await panel.locator('[name="verified"]').check();
    await button("Утвердить норму", panel).click();
    await text("102 кг").waitFor();
    await panel.getByRole("searchbox").fill("coating.contact");
    await button("Найти", panel).click();
    await button("Проверить", panel).click();
    await button("Ввести вручную без нормы").click();
    await panel.locator('[name="amount"]').fill("4,25");
    await panel.locator('[name="reason"]').fill("Проверка ручного обоснования");
    await button("Сохранить вручную", panel).click();
    await text("4,25 кг").waitFor();
    await button("Весь объект").click();
    await planned("170 кг").waitFor();
    await matrix("ru", "light", "totals");
    assert.equal(await button("Подготовить проект заявки").count(), 0);
    await button("Сохранить расчёт").click();
    // Use the browser's pinned HTTPS transport and lose only the first
    // response after the server committed. Replaying must reuse the key.
    const keys = [];
    const replies = [];
    page.on("request", (req) => {
      if (req.url().endsWith("/projects/norms/save-plan"))
        keys.push(req.postDataJSON().commandKey);
    });
    page.on("response", (r) => {
      if (r.url().endsWith("/projects/norms/save-plan"))
        replies.push(r.status());
    });
    await page.evaluate(() => {
      const send = window.fetch;
      window.fetch = async (...args) => {
        const res = await send(...args);
        if (res.url.endsWith("/projects/norms/save-plan") && res.ok) {
          window.fetch = send;
          await res.arrayBuffer();
          throw new TypeError("Failed to fetch");
        }
        return res;
      };
    });
    await button("Сохранить расчёт · 2").click();
    await button("Повторить", panel).click();
    await text("Расчёт сохранён").waitFor();
    assert.deepEqual(replies, [200, 200]);
    assert.equal(keys.length, 2);
    assert.equal(keys[0], keys[1]);
    await open("ru", "light");
    await planned("170 кг").waitFor();
    await planned("4,25 кг").waitFor();
    await text("Все расчёты сохранены").waitFor();
    const stock = panel.locator("[data-stock]").first();
    const selection = panel.locator("[data-selection]");
    const draft = panel.locator("[data-draft]");
    for (const lang of ["ru", "ky"])
      for (const theme of ["light", "dark"]) {
        await open(lang, theme);
        await stock.locator("summary").click();
        await stock.locator("dl").waitFor();
        await matrix(lang, theme, "stock", stock);
        await button(
          lang === "ru"
            ? "Подготовить проект заявки"
            : "Өтүнмөнүн долбоорун даярдоо",
        ).click();
        assert.equal(
          await selection.getByRole("checkbox", { checked: true }).count(),
          2,
        );
        await matrix(lang, theme, "prepare", selection);
      }
    await open("ru", "light");
    await button("Подготовить проект заявки").click();
    await button("Снять выбор").click();
    assert.ok(await button("Сохранить проект").isDisabled());
    await button("Выбрать все").click();
    await selection.getByRole("checkbox").first().uncheck();
    const chosen = await selection
      .locator("label")
      .filter({ has: page.locator("input:checked") })
      .locator("strong")
      .innerText();
    const attempts = [];
    page.on("request", (req) => {
      if (req.url().endsWith("/projects/norms/replenishment"))
        attempts.push(req.postDataJSON());
    });
    await page.evaluate(() => {
      const send = window.fetch;
      window.fetch = async (...args) => {
        const res = await send(...args);
        if (res.url.endsWith("/projects/norms/replenishment") && res.ok) {
          window.fetch = send;
          await res.arrayBuffer();
          throw new TypeError("Failed to fetch");
        }
        return res;
      };
    });
    await button("Сохранить проект").click();
    await button("Повторить", panel).click();
    await draft.waitFor();
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.equal(attempts[0].materialIds.length, 1);
    assert.equal(attempts[0].quantity, undefined);
    assert.deepEqual(await draft.locator("strong").allInnerTexts(), [chosen]);
    for (const lang of ["ru", "ky"])
      for (const theme of ["light", "dark"]) {
        await open(lang, theme);
        await draft.waitFor();
        assert.deepEqual(await draft.locator("strong").allInnerTexts(), [
          chosen,
        ]);
        await matrix(lang, theme, "draft", draft);
        await testSupplier({
          page,
          draft,
          lang,
          theme,
          matrix,
          combined: false,
        });
      }
    await open("ru", "light");
    await button("Изменить состав").click();
    assert.ok(await button("Обновить проект").isDisabled());
    await button("Выбрать все").click();
    await button("Обновить проект").click();
    await draft.locator("strong").nth(1).waitFor();
    assert.equal(await draft.locator("strong").count(), 2);
    await panel
      .locator("article")
      .filter({ hasText: "Бетонирование колонн" })
      .getByRole("button")
      .click();
    await text("Предложения из каталога · 14").waitFor();
    await button("Далее", panel).click();
    await text("13–14 / 14").waitFor();
    await button("Назад", panel).click();
    await text("1–12 / 14").waitFor();
    await panel.getByRole("searchbox").fill("М300 бетону");
    await button("Найти", panel).click();
    await text("Бетон М300").waitFor();
    await button("Весь объект", panel).click();
    await optional.getByRole("button").click();
    await panel.getByRole("searchbox").fill("protection.cloth");
    await button("Найти", panel).click();
    await button("Проверить", panel).click();
    await button("Ввести вручную без нормы").click();
    await panel.locator('[name="amount"]').fill("0,75");
    await button("Сохранить вручную", panel).click();
    assert.equal(
      await panel
        .locator('[name="reason"]')
        .evaluate((el) => el.validity.valueMissing),
      true,
    );
    await panel.locator('[name="reason"]').fill("QA 27");
    await button("Сохранить вручную", panel).click();
    await text("0,75 кг").waitFor();
    await open("ru", "light");
    await planned("0,75 кг").waitFor();
    await planned("170 кг").waitFor();
    assert.equal(await text("Обычно без расходных материалов").count(), 0);
    assert.equal(await panel.getByText("Без расходников").count(), 0);
    await matrix("ru", "light", "exception");
    await draft.getByRole("status").waitFor();
    await matrix("ru", "light", "stale", draft);
    assert.equal(await draft.locator("[data-supplier]").count(), 0);
    await button("Обновить проект").click();
    assert.equal(
      await selection.getByRole("checkbox", { checked: true }).count(),
      3,
    );
    await button("Обновить проект").click();
    await draft.locator("strong").nth(2).waitFor();
    assert.equal(await draft.getByRole("status").count(), 0);
    await button("Снять проект").click();
    await button("Подтвердить снятие").click();
    await button("Подготовить проект заявки").waitFor();
    await open("ru", "light");
    assert.equal(await draft.count(), 0);
    console.log(
      "Stage 28 HTTPS: shortage, partial selection, lost reply replay, reload, stale draft, revision and withdrawal RU/KY + axe PASS",
    );
    await testConsolidation({ page, origin, browser, password, axe, matrix });
    assert.deepEqual(errors, []);
    console.log(
      "Plan needs HTTPS: 5280 + 334 rows, 5 lines, 2 alternatives pages, reviewed PROJECT 8.5 × (12+8) = 170, manual 4.25, lost response and replay, reload PASS",
    );
    console.log(
      "Stage 27 HTTPS: missing section, optional search + manual exception 0.75, exact unfiltered pipe, blank rate, RU/KY light/dark + axe PASS",
    );
  } catch (e) {
    if (folder) await page.screenshot({ path: join(folder, "failure.png") });
    console.log(
      "Last view",
      (await main.innerText()).slice(0, 580),
      errors.slice(0, 3),
    );
    throw e;
  }
}
