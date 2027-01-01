import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

function excel(buffer) {
  return {
    name: "qa.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer,
  };
}
const common = ["Название на русском", "Кыргызча аталышы", "Ед. изм."];
const head = [
  ...common,
  "Категория",
  "Использование",
  "Способ учёта",
  "Код позиции",
];
async function fixture(work) {
  const path = work ? process.env.BC_WORK_BOOK : process.env.BC_MATERIAL_BOOK;
  if (path) return path;
  const { workbook } =
    await import("../apps/api/dist/modules/delivery/render.js");
  const { units } =
    await import("../apps/api/dist/modules/catalog/library/model.js");
  const { items } =
    await import("../apps/api/dist/modules/catalog/library/index.js");
  const { works } =
    await import("../apps/api/dist/modules/projects/work-library/index.js");
  return excel(
    workbook({
      title: "QA",
      subtitle: "25",
      head: work ? [...common, "Раздел", "Код работы"] : head,
      rows: work
        ? works.map((r) => [
            r.label,
            r.labelKy,
            units[r.unit].symbol,
            r.group.ru,
            r.code,
          ])
        : items.map((r) => [
            r.names.ru,
            r.names.ky,
            r.unit.symbol,
            r.section.ru,
            r.usageType,
            r.trackingMode,
            r.code,
          ]),
    }),
  );
}

export async function testCatalogImport(page, origin) {
  const folder = process.env.BC_IMPORT_SHOTS;
  if (folder) await mkdir(folder, { recursive: true });
  const main = page.getByRole("main");
  const button = (name) => main.getByRole("button", { name, exact: true });
  const text = (value) => main.getByText(value, { exact: true });
  const field = (name) => main.getByLabel(name, { exact: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      errors.push(m.type() + " " + m.text().slice(0, 100));
  });
  page.on("response", (r) => {
    if (r.status() >= 400)
      console.log("HTTP", r.status(), new URL(r.url()).pathname);
  });
  const ready = async (name) => {
    await button(name).waitFor({ timeout: 30000 });
    assert.equal(await button(name).count(), 1);
  };
  async function open(work, ky = false) {
    await page.goto(origin + (work ? "/projects" : "/catalog"));
    if (work) {
      await main
        .locator("[data-project-card] h2 button")
        .filter({ hasText: "QA Import" })
        .click();
      await button(ky ? "Иш планы" : "План работ").click();
    }
    await button(
      work
        ? ky
          ? "Иш түрлөрүн толтуруу"
          : "Заполнить виды работ"
        : ky
          ? "Каталогду толтуруу"
          : "Заполнить каталог",
    ).click();
    await ready(ky ? "Баарын тандоо" : "Выбрать все");
    assert.equal(await main.getByRole("checkbox").count(), work ? 42 : 100);
  }
  async function matrix(language, theme, prefix) {
    const section = main
      .locator("section")
      .filter({
        has: page.getByRole("button", {
          name: language === "ky" ? "Даяр бөлүмдөр" : "Готовые разделы",
          exact: true,
        }),
      })
      .last();
    const panel =
      prefix === "preview"
        ? main
            .locator("section")
            .filter({
              has: page.getByRole("heading", {
                name: "Проверка перед добавлением",
              }),
            })
            .last()
        : section;
    await page.addScriptTag({ path: axe });
    for (const width of [320, 390, 768, 1440]) {
      const id = [prefix, language, theme, width].join("-");
      await page.setViewportSize({ width, height: width < 500 ? 844 : 960 });
      await panel.evaluate(async (el) => {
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
      if (prefix !== "preview") {
        const counts = panel.locator(
          'label:has(input[type="checkbox"]) strong',
        );
        assert.equal(await counts.count(), prefix === "works" ? 42 : 100, id);
        assert.deepEqual(
          await counts.evaluateAll((elements) =>
            elements
              .filter((el) => {
                const range = document.createRange();
                range.selectNodeContents(el);
                return (
                  range.getClientRects().length !== 1 ||
                  el.scrollWidth > el.clientWidth + 1
                );
              })
              .map((el) => el.parentElement.innerText),
          ),
          [],
          id + " wrapped or clipped section counts",
        );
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
      assert.deepEqual(
        violations,
        [],
        id + " " + JSON.stringify(violations).slice(0, 450),
      );
      console.log("HTTPS layout + axe PASS", id);
    }
  }
  async function template(work) {
    const download = page.waitForEvent("download");
    await main.getByRole("link", { name: "Скачать шаблон Excel" }).click();
    const file = await download;
    assert.equal(
      file.suggestedFilename(),
      work ? "catalog-works.xlsx" : "catalog-materials.xlsx",
    );
    assert.equal(await file.failure(), null);
  }
  async function upload(file, rows) {
    const picker = page.waitForEvent("filechooser");
    await main
      .getByRole("button", { name: /^(Выберите файл \.xlsx|Заменить файл)$/ })
      .click();
    await (await picker).setFiles(file);
    if (rows) await main.getByText("Строк в файле " + rows).waitFor();
    else
      await main
        .getByRole("alert")
        .filter({ hasText: "Не удалось прочитать" })
        .waitFor();
  }
  async function inspect(count, skipped = 0) {
    const response = page.waitForResponse((r) =>
      r.url().endsWith("/catalog/import/preview"),
    );
    await button("Проверить список").click();
    const res = await response;
    assert.equal(res.status(), 200);
    const data = await res.json();
    assert.equal(
      data.added,
      count,
      JSON.stringify(data.rows.filter((r) => r.state !== "NEW").slice(0, 2)),
    );
    assert.equal(data.skipped, skipped);
    if (count) await ready("Добавить новые · " + count);
    else await main.getByText(/Новых записей нет/).waitFor();
  }
  const setup = await page.evaluate(async () => {
    const session = await (await fetch("/api/v1/auth/session")).json();
    const tenantId = session.principal.memberships[0].tenantId;
    const response = await fetch("/api/v1/auth/projects/command", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tenantId,
        commandKey: crypto.randomUUID(),
        kind: "CREATE",
        name: "QA Import",
        address: "Ош, Учебная улица, 25",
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
  assert.equal(setup, 200);
  try {
    for (const language of ["ky", "ru"])
      for (const theme of ["dark", "light"]) {
        await page.context().addCookies([
          { name: "bc-language", value: language, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        for (const work of [true, false]) {
          await open(work, language === "ky");
          await matrix(language, theme, work ? "works" : "materials");
        }
      }
    await field("Поиск по разделам").fill("арматура");
    await button("Выбрать найденные").click();
    assert.ok(await main.getByRole("checkbox", { checked: true }).count());
    await field("Поиск по разделам").fill("");
    await button("Снять выбор").click();
    await button("Импорт Excel").click();
    await upload(await fixture(false), 5614);
    await inspect(5614);
    console.log("OPS-08 complete Excel preview on an empty company PASS");
    await button("К выбору данных").click();
    await button("Готовые разделы").click();
    await button("Выбрать все").click();
    await inspect(5614);
    await matrix("ru", "light", "preview");
    await field("Название, код или раздел").fill("арматура A500C 6");
    await main.getByText("Арматура А500С Ø6 мм", { exact: true }).waitFor();
    await page.context().setOffline(true);
    await button("Добавить новые · 5614").click();
    await main
      .getByRole("alert")
      .filter({ hasText: "Нет подтверждения" })
      .waitFor();
    await page.context().setOffline(false);
    await button("Повторить").click();
    await text("Справочник обновлён").waitFor();
    await button("Вернуться").click();
    await field("Поиск материала").fill("reinforcement.a500.6");
    await main
      .getByText("Арматура А500С Ø6 мм", { exact: true })
      .first()
      .waitFor();
    await field("Поиск материала").fill("арматурасы 6 мм");
    await main
      .getByText("Арматура А500С Ø6 мм", { exact: true })
      .first()
      .waitFor();
    console.log(
      "OPS-08 sections, offline retry, 5614 committed + bilingual search PASS",
    );
    await button("Заполнить каталог").click();
    await button("Импорт Excel").click();
    await template(false);
    await upload(excel(Buffer.from("invalid")), 0);
    await upload(await fixture(false), 5614);
    await inspect(0, 5614);
    await button("К выбору данных").click();
    const { workbook } =
      await import("../apps/api/dist/modules/delivery/render.js");
    const row = [
      "Лента 25 QA",
      "",
      "м",
      "Проба",
      "Расходный",
      "По количеству",
      "",
    ];
    await upload(
      excel(
        workbook({
          title: "QA",
          subtitle: "25",
          head,
          rows: [
            row,
            row,
            [
              "Строка 25 QA",
              "",
              "?",
              "Проба",
              "Расходный",
              "По количеству",
              "",
            ],
          ],
        }),
      ),
      3,
    );
    await inspect(1, 2);
    await text("Повтор строки").waitFor();
    await button("Пропустить · Строка 4").click();
    await ready("Вернуть · Строка 4");
    await button("Исправить · Строка 6").click();
    await field("Единица").fill("м");
    await button("Проверить заново").click();
    await button("Добавить новые · 2").click();
    await text("Справочник обновлён").waitFor();
    console.log(
      "OPS-08 template, 5614 Excel matches, malformed file, duplicate selection and edited unit PASS",
    );
    await open(true);
    await button("Импорт Excel").click();
    await template(true);
    await upload(await fixture(true), 945);
    await inspect(945);
    await button("Добавить новые · 945").click();
    await text("Справочник обновлён").waitFor();
    await button("Вернуться").click();
    await button("Заполнить виды работ").click();
    await button("Выбрать все").click();
    await inspect(0, 945);
    assert.deepEqual(errors, []);
    console.log(
      "OPS-02 template + 945 Excel work types committed, 42 sections replay without writes PASS",
    );
  } catch (e) {
    if (folder) await page.screenshot({ path: join(folder, "failure.png") });
    console.log(
      "Browser context",
      errors.slice(0, 5),
      (await main.innerText()).slice(0, 660),
    );
    throw e;
  }
}
