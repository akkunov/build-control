import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { freeLoopbackPort, startServer } from "./process.mjs";

const text = ru.dataDisplay;

const stories = fileURLToPath(new URL("../apps/storybook/", import.meta.url));
const require = createRequire(resolve(stories, "package.json"));
const vite = resolve(
  dirname(require.resolve("vite/package.json")),
  "bin/vite.js",
);
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const artifacts = resolve(
  process.env.BC_DATA_DISPLAY_ARTIFACTS ??
    ".foundation-cache/dev-02-3-screenshots",
);
let browser;
let stop;
let origin;

before(async () => {
  const port = await freeLoopbackPort();
  origin = "http://127.0.0.1:" + port;
  stop = await startServer(
    [
      vite,
      "preview",
      "--outDir",
      "dist",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--strictPort",
    ],
    process.env,
    origin,
    stories,
  );
  browser = await chromium.launch({ channel: process.env.BC_BROWSER_CHANNEL });
  await mkdir(artifacts, { recursive: true });
});

after(async () => {
  try {
    await browser?.close();
  } finally {
    await stop?.();
  }
});

async function open(
  page,
  story = "interactive",
  language = "ru",
  theme = "light",
) {
  const url =
    origin +
    "/iframe.html?id=build-control-data-display--" +
    story +
    "&viewMode=story&globals=language:" +
    language +
    ";theme:" +
    theme;
  const result = await page.goto(url);
  assert.ok(result.ok());
  await page.getByTestId("data-display-page").waitFor();
  const actual = new URL(page.url());
  const expected = new URL(url);
  assert.equal(
    actual.origin + actual.pathname,
    expected.origin + expected.pathname,
  );
  assert.deepEqual([...actual.searchParams], [...expected.searchParams]);
  await page.evaluate(() => document.fonts.ready);
}

function errorsOn(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (event) => {
    if (["error", "warning"].includes(event.type())) errors.push(event.text());
  });
  return errors;
}

async function audit(page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const result = await window.axe.run("main", {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      },
    });
    return result.violations.map(({ id, nodes }) => ({
      id,
      failures: nodes.map(({ target, failureSummary }) => ({
        target,
        failureSummary,
      })),
    }));
  });
}

test(
  "twenty locale, theme and viewport combinations render without overflow or axe violations",
  { timeout: 180000 },
  async () => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = errorsOn(page);
    const results = [];
    try {
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({
          width,
          height: width === 1440 ? 960 : 900,
        });
        for (const language of ["ru", "ky"]) {
          for (const theme of ["light", "dark"]) {
            await open(page, "interactive", language, theme);
            const name = [width, language, theme].join("-");
            assert.equal(
              await page.locator("html").getAttribute("lang"),
              language + "-KG",
              name,
            );
            assert.equal(
              await page.locator("html").getAttribute("data-theme"),
              theme,
              name,
            );
            assert.equal(
              await page.getByRole("table").count(),
              width >= 768 ? 1 : 0,
              name,
            );
            if (width >= 768) {
              const labelFits = await page
                .getByRole("table")
                .getByRole("checkbox")
                .first()
                .evaluate((input) => {
                  const text = input.labels[0].lastElementChild;
                  return (
                    text.getBoundingClientRect().height <=
                    Number.parseFloat(getComputedStyle(text).lineHeight)
                  );
                });
              assert.ok(labelFits, name + " selection label");
              const rows = page
                .getByRole("table")
                .locator("tbody tr[data-row-id]");
              assert.equal(await rows.count(), 2, name + " table rows");
              const heights = await rows.evaluateAll((items) =>
                items
                  .filter((node) => node.getClientRects().length > 0)
                  .map((node) => node.getBoundingClientRect().height),
              );
              assert.equal(heights.length, 2, name + " visible rows");
              assert.ok(
                heights.every((height) => height >= 89),
                name + " row height " + JSON.stringify(heights),
              );
              const header = page
                .getByRole("table")
                .locator("thead th")
                .first();
              assert.equal(await header.count(), 1, name + " header cell");
              assert.equal(
                await header.evaluate(
                  (node) => getComputedStyle(node).paddingTop,
                ),
                "8px",
                name + " header padding top",
              );
              assert.equal(
                await header.evaluate(
                  (node) => getComputedStyle(node).paddingBottom,
                ),
                "8px",
                name + " header padding bottom",
              );
              const firstCell = page
                .getByRole("table")
                .locator("tbody tr[data-row-id] td")
                .first();
              assert.equal(await firstCell.count(), 1, name + " first cell");
              assert.equal(
                await firstCell.evaluate(
                  (node) => getComputedStyle(node).paddingInlineStart,
                ),
                "12px",
                name + " first cell inline start",
              );
            }
            assert.equal(
              await page
                .locator('[data-family="mobile-record"]:visible')
                .count(),
              width < 768 ? 2 : 0,
              name,
            );
            const pagination = page.locator(
              '[data-family="data-table"] nav[data-family="pagination"]',
            );
            assert.equal(await pagination.count(), 1, name + " pagination");
            const currentPage = pagination.locator('span[aria-current="page"]');
            assert.equal(await currentPage.count(), 1, name + " current page");
            assert.deepEqual(
              await currentPage.evaluate((node) => {
                const style = getComputedStyle(node);
                return {
                  fontSize: style.fontSize,
                  lineHeight: style.lineHeight,
                  fontWeight: style.fontWeight,
                };
              }),
              { fontSize: "14px", lineHeight: "20px", fontWeight: "600" },
              name + " current page type",
            );
            const pageButtons = pagination.locator("button");
            assert.equal(await pageButtons.count(), 2, name + " page buttons");
            assert.ok(
              await pageButtons.first().isDisabled(),
              name + " previous page disabled",
            );
            assert.ok(
              await pageButtons.nth(1).isEnabled(),
              name + " next page enabled",
            );
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
              name,
            );
            const violation = await audit(page);
            assert.deepEqual(violation, [], name);
            assert.deepEqual(errors, [], name);
            const contrast = await page
              .locator('[data-family="badge"]')
              .evaluateAll((badges) => {
                const canvas = document.createElement("canvas");
                canvas.width = canvas.height = 1;
                const context = canvas.getContext("2d", {
                  willReadFrequently: true,
                });
                function luminance(color) {
                  context.clearRect(0, 0, 1, 1);
                  context.fillStyle = color;
                  context.fillRect(0, 0, 1, 1);
                  return [...context.getImageData(0, 0, 1, 1).data]
                    .slice(0, 3)
                    .map((channel) => channel / 255)
                    .map((channel) =>
                      channel <= 0.04045
                        ? channel / 12.92
                        : ((channel + 0.055) / 1.055) ** 2.4,
                    )
                    .reduce(
                      (sum, channel, index) =>
                        sum + channel * [0.2126, 0.7152, 0.0722][index],
                      0,
                    );
                }
                function ratio(first, second) {
                  const a = luminance(first);
                  const b = luminance(second);
                  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
                }
                const badgeRatios = badges.map((badge) => {
                  const style = getComputedStyle(badge);
                  return {
                    variant: badge.dataset.variant,
                    ratio: ratio(style.color, style.backgroundColor),
                  };
                });
                const track = document.querySelector("[role=progressbar]");
                const trackStyle = getComputedStyle(track);
                const fillStyle = getComputedStyle(track.firstElementChild);
                const indicator =
                  fillStyle.outlineStyle === "solid"
                    ? fillStyle.outlineColor
                    : fillStyle.backgroundColor;
                return {
                  badgeRatios,
                  progressRatio: ratio(indicator, trackStyle.backgroundColor),
                };
              });
            assert.ok(
              contrast.badgeRatios.length >= 5 &&
                contrast.badgeRatios.every(({ ratio }) => ratio >= 4.5),
              JSON.stringify({ name, contrast }),
            );
            assert.ok(
              contrast.progressRatio >= 3,
              JSON.stringify({ name, contrast }),
            );
            results.push({
              width,
              language,
              theme,
              axeViolations: violation.length,
              worstBadgeContrast: Math.min(
                ...contrast.badgeRatios.map(({ ratio }) => ratio),
              ),
              progressContrast: contrast.progressRatio,
            });
            if (width === 390 || width === 1440)
              await page.screenshot({
                path: resolve(artifacts, `${name}.png`),
                fullPage: true,
                animations: "disabled",
              });
          }
        }
      }
      await page.emulateMedia({ colorScheme: "dark" });
      await open(page, "interactive", "ky", "system");
      await page
        .locator('html[data-theme="dark"]')
        .waitFor({ state: "attached" });
      await page.emulateMedia({ colorScheme: "light" });
      await page
        .locator('html[data-theme="light"]')
        .waitFor({ state: "attached" });
      assert.equal(await page.locator("html").getAttribute("lang"), "ky-KG");
      await writeFile(
        resolve(artifacts, "matrix.json"),
        JSON.stringify(results, null, 2) + "\n",
      );
    } finally {
      await page.close();
    }
  },
);

test(
  "keyboard sorting, applied filters, page-size changes and selection respect stable row identity",
  { timeout: 60000 },
  async () => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    const errors = errorsOn(page);
    try {
      await open(page);
      const rows = page.getByRole("table").locator("tbody tr");
      const ids = () =>
        rows.evaluateAll((items) => items.map(({ dataset }) => dataset.rowId));
      const prev = page.getByRole("button", { name: "Предыдущая страница" });
      const next = page.getByRole("button", { name: "Следующая страница" });
      const sort = page.getByRole("button", {
        name: "Количество",
        exact: true,
      });
      const direction = page.getByRole("columnheader", { name: "Количество" });
      const choose = rows.first().getByRole("checkbox");
      assert.deepEqual(await ids(), ["work-01", "work-02"]);
      assert.ok(await prev.isDisabled());
      await choose.focus();
      assert.ok(
        await choose.evaluate((node) => node.matches(":focus-visible")),
      );
      await choose.press("Space");
      assert.ok(await choose.isChecked());
      await next.focus();
      await next.press("Enter");
      assert.deepEqual(await ids(), ["work-03", "work-04"]);
      await next.click();
      assert.ok(await next.isDisabled());
      await prev.click();
      await prev.click();
      assert.ok(await choose.isChecked());
      await sort.focus();
      await sort.press("Enter");
      assert.equal(await direction.getAttribute("aria-sort"), "ascending");
      assert.deepEqual(await ids(), ["work-06", "work-03"]);
      await sort.press("Space");
      assert.equal(await direction.getAttribute("aria-sort"), "descending");
      assert.deepEqual(await ids(), ["work-01", "work-04"]);
      assert.ok(await choose.isChecked());
      await page
        .getByRole("combobox", { name: "Записей на странице" })
        .selectOption("3");
      assert.equal(await rows.count(), 3);
      assert.equal(
        await page.locator("[aria-current=page]").textContent(),
        "1 / 2",
      );
      const search = page.getByRole("searchbox");
      await search.fill("zzzz");
      assert.equal(await rows.count(), 3);
      await search.press("Enter");
      await page
        .locator('[data-family="data-table"]')
        .getByRole("heading", { name: "Ничего не найдено" })
        .waitFor();
      assert.ok((await prev.isDisabled()) && (await next.isDisabled()));
      await page
        .getByRole("form", { name: "Фильтры работ" })
        .getByRole("button", { name: "Сбросить" })
        .click();
      await page
        .getByRole("combobox", { name: "Статус" })
        .selectOption("approved");
      assert.equal(await rows.count(), 3);
      await page.getByRole("button", { name: "Применить" }).click();
      assert.deepEqual(await ids(), ["work-03"]);
      assert.ok(await next.isDisabled());
      assert.deepEqual(errors, []);

      await page.setViewportSize({ width: 390, height: 900 });
      await open(page);
      const mobileSort = page
        .getByRole("group", { name: "Сортировка" })
        .getByRole("button", { name: "Количество" });
      await mobileSort.press("Enter");
      assert.equal(
        await mobileSort.getAttribute("aria-description"),
        "По возрастанию",
      );
      assert.equal(
        await page
          .locator("[data-row-id]:visible")
          .first()
          .getAttribute("data-row-id"),
        "work-06",
      );
      await page
        .locator("[data-row-id]:visible")
        .first()
        .getByRole("checkbox")
        .press("Space");
      assert.ok(
        await page
          .locator("[data-row-id]:visible")
          .first()
          .getByRole("checkbox")
          .isChecked(),
      );
    } finally {
      await page.close();
    }
  },
);

test(
  "component matrices render boundary, error, disabled and long localized states",
  { timeout: 90000 },
  async () => {
    const page = await browser.newPage({
      viewport: { width: 320, height: 900 },
      reducedMotion: "reduce",
    });
    const errors = errorsOn(page);
    try {
      for (const story of [
        "cards",
        "progress-variants",
        "cells-and-rows",
        "row-compositions",
        "mobile-records",
        "pagination-states",
        "table-states",
        "feedback-states",
        "filters",
        "long-localized-content",
        "badges",
      ]) {
        await open(page, story, "ky", "dark");
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          story,
        );
        assert.deepEqual(await audit(page), [], story);
      }
      await open(page, "progress-variants");
      const values = await page
        .getByRole("progressbar")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("aria-valuenow")),
        );
      assert.deepEqual(values, [
        "0",
        "25",
        "50",
        "62.5",
        "75",
        "100",
        "0",
        "25",
        "50",
        "62.5",
        "75",
        "100",
      ]);
      assert.equal(
        await page.getByRole("progressbar", { name: "Выполнено" }).count(),
        12,
      );
      await open(page, "pagination-states");
      const pagination = page.getByRole("navigation", { name: "Страницы" });
      assert.ok(
        await pagination
          .nth(0)
          .getByRole("button", { name: "Предыдущая страница" })
          .isDisabled(),
      );
      assert.ok(
        await pagination
          .nth(2)
          .getByRole("button", { name: "Следующая страница" })
          .isDisabled(),
      );
      assert.equal(await pagination.nth(3).locator(":disabled").count(), 2);
      await open(page, "filters");
      const disabled = page.getByRole("form", { name: "Фильтры недоступны" });
      assert.ok(await disabled.getByRole("searchbox").isDisabled());
      assert.ok(
        await disabled.getByRole("button", { name: "Применить" }).isDisabled(),
      );
      await open(page, "table-states");
      await page.getByRole("button", { name: "Повторить" }).press("Enter");
      assert.equal(await page.getByRole("status").count(), 2);
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

const FIXTURE_PATH = "/src/data-display-ssr.fixture.tsx";
const SSR_ROUTE = "/data-display-ssr";
const SSR_KY_ROUTE = "/data-display-ssr-ky";

async function startSsrFixtures() {
  const { createServer } = await import(
    pathToFileURL(require.resolve("vite")).href
  );
  const { createElement } = require("react");
  const { renderToString } = require("react-dom/server");
  const port = await freeLoopbackPort();
  const server = await createServer({
    root: stories,
    configFile: false,
    server: { host: "127.0.0.1", port, strictPort: true },
    plugins: [
      {
        name: "data-display-ssr",
        configureServer(instance) {
          function register(route, { name, language, title }) {
            instance.middlewares.use(
              route,
              async (_request, response, next) => {
                try {
                  const loaded = await instance.ssrLoadModule(FIXTURE_PATH);
                  const Fixture = name ? loaded[name] : loaded.default;
                  if (typeof Fixture !== "function")
                    throw new Error(
                      `Missing fixture export: ${name ?? "default"}`,
                    );
                  const initial = renderToString(createElement(Fixture));
                  const hydrationImport = name
                    ? `import { ${name} as Fixture } from "${FIXTURE_PATH}";`
                    : `import Fixture from "${FIXTURE_PATH}";`;
                  const html =
                    '<!doctype html><html lang="' +
                    language +
                    '"><head><title>' +
                    title +
                    '</title><link rel="icon" href="data:,"></head><body><div id="root">' +
                    initial +
                    '</div><script type="module">import {createElement} from "react"; import {hydrateRoot} from "react-dom/client"; ' +
                    hydrationImport +
                    ' hydrateRoot(document.getElementById("root"), createElement(Fixture));</script></body></html>';
                  response.setHeader(
                    "Content-Type",
                    "text/html; charset=utf-8",
                  );
                  response.end(await instance.transformIndexHtml(route, html));
                } catch (error) {
                  next(error);
                }
              },
            );
          }
          register(SSR_ROUTE, {
            language: "ru",
            title: "Data Display SSR",
          });
          register(SSR_KY_ROUTE, {
            name: "KyFixture",
            language: "ky-KG",
            title: "Data Display SSR KY",
          });
        },
      },
    ],
  });
  return { server, port, createElement, renderToString };
}

test(
  "SSR markup hydrates with the same names and exact decimal text",
  { timeout: 45000 },
  async () => {
    const { server, port } = await startSsrFixtures();
    const page = await browser.newPage();
    const errors = errorsOn(page);
    try {
      await server.listen();
      const response = await page.goto("http://127.0.0.1:" + port + SSR_ROUTE);
      assert.ok(response.ok());
      const ssr = await response.text();
      const names = [...ssr.matchAll(/aria-labelledby="([^"]+)"/g)].map(
        (match) => match[1],
      );
      assert.equal(new Set(names).size, 2);
      assert.match(ssr, /9007199254740993\.17/);
      const checkbox = page.getByRole("checkbox", { name: "Количество" });
      await checkbox.press("Space");
      await page.locator('tr[data-selected="true"]').waitFor();
      assert.ok(await checkbox.isChecked());
      assert.deepEqual(
        await page
          .locator("[aria-labelledby]")
          .evaluateAll((items) =>
            items.map((item) => item.getAttribute("aria-labelledby")),
          ),
        names,
      );
      assert.equal(
        await page
          .getByRole("progressbar", { name: "Количество" })
          .getAttribute("aria-valuenow"),
        "25",
      );
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
      await server.close();
    }
  },
);

test(
  "KY fixture hydrates at 390px with localized mobile records and exact callbacks",
  { timeout: 60000 },
  async () => {
    const { server, port } = await startSsrFixtures();
    const page = await browser.newPage({
      viewport: { width: 390, height: 900 },
      reducedMotion: "reduce",
    });
    const errors = errorsOn(page);
    try {
      await server.listen();
      const response = await page.goto(
        "http://127.0.0.1:" + port + SSR_KY_ROUTE,
      );
      assert.ok(response.ok());
      const ssr = await response.text();
      assert.match(ssr, /lang="ky-KG"/);
      assert.match(ssr, /9007199254740993\.17/);
      assert.ok(ssr.includes(ky.dataDisplay.table), "localized SSR title");
      assert.equal(await page.locator("html").getAttribute("lang"), "ky-KG");

      const list = page.getByRole("list").first();
      assert.ok(await list.isVisible());
      const labelId = await list.getAttribute("aria-labelledby");
      assert.ok(labelId);
      const listLabel = (
        await page.locator(`[id="${labelId}"]`).textContent()
      ).trim();
      assert.ok(
        [ky.dataDisplay.table, ky.dataDisplay.title].includes(listLabel),
        listLabel,
      );
      const records = page.locator('[data-family="mobile-record"]:visible');
      assert.ok((await records.count()) >= 1);
      assert.ok(
        (await records.first().textContent()).includes("9007199254740993.17"),
      );

      const pagesCalled = page.getByTestId("pages-called");
      const sizesCalled = page.getByTestId("sizes-called");
      assert.equal((await pagesCalled.textContent()).trim(), "[]");
      assert.equal((await sizesCalled.textContent()).trim(), "[]");
      await page
        .getByRole("button", { name: ky.dataDisplay.previous })
        .evaluate((button) => button.click());
      assert.equal((await pagesCalled.textContent()).trim(), "[]");

      const size = page.getByRole("combobox", {
        name: ky.dataDisplay.perPage,
      });
      await size.selectOption("2");
      assert.equal((await sizesCalled.textContent()).trim(), "[]");

      await page.getByRole("button", { name: ky.dataDisplay.next }).click();
      assert.equal((await pagesCalled.textContent()).trim(), "[2]");

      await size.selectOption("3");
      assert.equal((await sizesCalled.textContent()).trim(), "[3]");

      const source = page.getByTestId("source-ids");
      const selected = page.getByTestId("selected-ids");
      assert.equal((await source.textContent()).trim(), "other-page");
      await list
        .locator('[data-row-id="foundation"]')
        .getByRole("checkbox")
        .press("Space");
      assert.equal(
        (await selected.textContent()).trim(),
        "other-page,foundation",
      );
      assert.equal((await source.textContent()).trim(), "other-page");
      assert.equal(
        await list
          .locator(
            '[data-row-id="foundation"] [data-family="mobile-record"][data-selected="true"]',
          )
          .count(),
        1,
      );
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
      await server.close();
    }
  },
);

test(
  "duplicate and empty row IDs throw the documented DataTable error",
  { timeout: 45000 },
  async () => {
    const { server, createElement, renderToString } = await startSsrFixtures();
    try {
      await server.listen();
      const { InvalidRowsFixture } = await server.ssrLoadModule(FIXTURE_PATH);
      for (const [ids, message] of [
        [
          ["foundation", "foundation"],
          'DataTable requires unique nonempty row IDs: "foundation"',
        ],
        [[""], 'DataTable requires unique nonempty row IDs: ""'],
      ]) {
        assert.throws(
          () => renderToString(createElement(InvalidRowsFixture, { ids })),
          (error) => error instanceof Error && error.message === message,
        );
      }
    } finally {
      await server.close();
    }
  },
);

async function rowIds(page) {
  return page
    .getByRole("table")
    .locator("tbody tr")
    .evaluateAll((rows) => rows.map((row) => row.dataset.rowId));
}

async function checkedRowIds(page) {
  return page
    .getByRole("table")
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows
        .filter((row) => row.querySelector('input[type="checkbox"]')?.checked)
        .map((row) => row.dataset.rowId),
    );
}

test(
  "selection keeps the same row IDs when the page size changes",
  { timeout: 60000 },
  async () => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    const errors = errorsOn(page);
    try {
      await open(page);
      const id = "work-01";
      const checkbox = page
        .getByRole("table")
        .locator(`tbody tr[data-row-id="${id}"]`)
        .getByRole("checkbox");
      await checkbox.press("Space");
      assert.ok(await checkbox.isChecked());
      assert.deepEqual(await checkedRowIds(page), [id]);
      const size = page.getByRole("combobox", { name: text.perPage });
      await size.selectOption("6");
      assert.deepEqual(await rowIds(page), [
        "work-01",
        "work-02",
        "work-03",
        "work-04",
        "work-05",
        "work-06",
      ]);
      assert.ok(
        await page
          .getByRole("table")
          .locator(`tbody tr[data-row-id="${id}"]`)
          .getByRole("checkbox")
          .isChecked(),
      );
      assert.deepEqual(await checkedRowIds(page), [id]);
      await size.selectOption("2");
      assert.deepEqual(await checkedRowIds(page), [id]);
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

test(
  "applied search and status must both match to keep a row",
  { timeout: 60000 },
  async () => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    const errors = errorsOn(page);
    const form = () => page.getByRole("form", { name: text.filters });
    const search = () => form().getByRole("searchbox", { name: text.search });
    const status = () => form().getByRole("combobox", { name: text.status });
    const apply = () => form().getByRole("button", { name: text.apply });
    const reset = () => form().getByRole("button", { name: text.reset });
    const empty = () =>
      page
        .locator('[data-family="data-table"]')
        .getByRole("heading", { name: text.noResults });
    try {
      await open(page);
      await status().selectOption("approved");
      await apply().click();
      assert.deepEqual(await rowIds(page), ["work-03"]);

      await search().fill(text.workFive);
      await apply().click();
      assert.deepEqual(await rowIds(page), []);
      await empty().waitFor();

      await reset().click();
      await search().fill(text.workSix);
      await status().selectOption("approved");
      await apply().click();
      assert.deepEqual(await rowIds(page), []);
      await empty().waitFor();

      await reset().click();
      await search().fill(text.workThree);
      await status().selectOption("approved");
      await apply().click();
      assert.deepEqual(await rowIds(page), ["work-03"]);
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

test(
  "table scroll region is named, tabbable and scrolls locally without page overflow",
  { timeout: 60000 },
  async () => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
      reducedMotion: "reduce",
    });
    const errors = errorsOn(page);
    const name = text.scroll;
    try {
      await open(page);
      const region = page.getByRole("region", { name });
      assert.equal(await region.count(), 1);
      assert.equal(await region.getAttribute("aria-label"), name);
      assert.equal(await region.getAttribute("tabindex"), "0");
      await page
        .getByRole("form", { name: text.filters })
        .getByRole("button", { name: text.apply })
        .focus();
      await page.keyboard.press("Tab");
      assert.ok(
        await page.evaluate((expected) => {
          const active = document.activeElement;
          return (
            active?.getAttribute("role") === "region" &&
            active?.getAttribute("aria-label") === expected
          );
        }, name),
      );
      await region.evaluate((node) => {
        node.querySelector("table").style.minWidth = "2400px";
      });
      const geometry = await region.evaluate((node) => ({
        local: node.scrollWidth - node.clientWidth,
        page: document.documentElement.scrollWidth - innerWidth,
      }));
      assert.ok(geometry.local > 0, JSON.stringify(geometry));
      assert.ok(geometry.page <= 0, JSON.stringify(geometry));

      await page.setViewportSize({ width: 390, height: 900 });
      await open(page);
      assert.equal(await page.getByRole("region", { name }).count(), 0);
      const hidden = page.locator(`[role="region"][aria-label="${name}"]`);
      assert.equal(await hidden.count(), 1);
      assert.equal(
        await hidden.evaluate((node) => node.getClientRects().length),
        0,
      );
      await page
        .getByRole("form", { name: text.filters })
        .getByRole("button", { name: text.apply })
        .focus();
      await page.keyboard.press("Tab");
      assert.ok(
        await page.evaluate((expected) => {
          const active = document.activeElement;
          return !(
            active?.getAttribute("role") === "region" &&
            active?.getAttribute("aria-label") === expected
          );
        }, name),
      );
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

test(
  "standalone empty states are h2 while table states are h3 with labelled headings and no margin",
  { timeout: 60000 },
  async () => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    const errors = errorsOn(page);
    try {
      await open(page, "feedback-states");
      const standalone = await page
        .locator('[data-family="empty-state"]')
        .evaluateAll((sections) =>
          sections.map((section) => {
            const heading = section.querySelector("h1,h2,h3,h4,h5,h6");
            const style = heading && getComputedStyle(heading);
            return {
              level: heading?.tagName ?? null,
              id: heading?.id ?? null,
              label: section.getAttribute("aria-labelledby"),
              title: heading?.textContent?.trim() ?? "",
              margins: style ? [style.marginTop, style.marginBottom] : null,
            };
          }),
        );
      assert.ok(standalone.length >= 6, String(standalone.length));
      for (const info of standalone) {
        assert.equal(info.level, "H2", JSON.stringify(info));
        assert.ok(info.id, JSON.stringify(info));
        assert.equal(info.label, info.id, JSON.stringify(info));
        assert.deepEqual(info.margins, ["0px", "0px"], JSON.stringify(info));
      }
      assert.ok(standalone.some(({ title }) => title === text.empty));

      await open(page, "table-states");
      const embedded = await page
        .locator('[data-family="data-table"] [data-family="empty-state"]')
        .first()
        .evaluate((section) => {
          const heading = section.querySelector("h1,h2,h3,h4,h5,h6");
          const style = heading && getComputedStyle(heading);
          return {
            level: heading?.tagName ?? null,
            id: heading?.id ?? null,
            label: section.getAttribute("aria-labelledby"),
            title: heading?.textContent?.trim() ?? "",
            margins: style ? [style.marginTop, style.marginBottom] : null,
          };
        });
      assert.equal(embedded.level, "H3", JSON.stringify(embedded));
      assert.equal(embedded.title, text.empty);
      assert.ok(embedded.id);
      assert.equal(embedded.label, embedded.id);
      assert.deepEqual(embedded.margins, ["0px", "0px"]);
      const states = page.locator(
        '[data-family="data-table"] [data-family="empty-state"]',
      );
      assert.equal(await states.count(), 2);
      for (const state of await states.all()) {
        assert.equal(await state.getAttribute("data-layout"), "embedded");
        assert.equal(
          await state.evaluate(
            (element) => getComputedStyle(element).borderTopWidth,
          ),
          "0px",
        );
      }
      assert.equal(
        await states
          .first()
          .locator("p")
          .evaluate((element) => getComputedStyle(element).fontWeight),
        "400",
      );
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

test(
  "loading states expose the localized message through a status role",
  { timeout: 60000 },
  async () => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 900 },
    });
    const errors = errorsOn(page);
    try {
      await open(page, "feedback-states");
      const statuses = page.getByRole("status");
      assert.ok((await statuses.count()) >= 2);
      for (const status of await statuses.all()) {
        assert.ok((await status.textContent()).includes(text.loading));
      }
      const pageLoading = page.locator(
        '[data-family="loading-state"][data-variant="page"]',
      );
      assert.equal(await pageLoading.getAttribute("role"), "status");
      assert.ok((await pageLoading.textContent()).includes(text.loadingDetail));
      const typography = (element) => {
        const style = getComputedStyle(element);
        return [style.fontSize, style.lineHeight, style.fontWeight];
      };
      assert.deepEqual(await pageLoading.locator("p").evaluate(typography), [
        "12px",
        "16px",
        "400",
      ]);

      await open(page, "table-states");
      const tableLoading = page
        .locator('[data-family="data-table"]')
        .getByRole("status");
      assert.equal(await tableLoading.count(), 1);
      assert.equal(await tableLoading.getAttribute("role"), "status");
      assert.ok((await tableLoading.textContent()).includes(text.loading));
      assert.ok(
        (await tableLoading.textContent()).includes(text.loadingDetail),
      );
      assert.equal(await tableLoading.getAttribute("data-variant"), "embedded");
      assert.deepEqual(await tableLoading.locator("p").evaluate(typography), [
        "14px",
        "20px",
        "400",
      ]);
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

test(
  "error states expose the localized message and a working retry action",
  { timeout: 60000 },
  async () => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    const errors = errorsOn(page);
    try {
      await open(page, "table-states");
      const error = page.locator(
        '[data-family="data-table"] [data-family="empty-state"][data-variant="error"]',
      );
      assert.equal(await error.count(), 1);
      assert.ok((await error.textContent()).includes(text.error));
      const retry = error.getByRole("button", { name: text.retry });
      assert.equal(await retry.count(), 1);
      await retry.press("Enter");
      const loading = page.locator(
        '[data-family="data-table"] [data-family="loading-state"][data-variant="inline"]',
      );
      await loading.waitFor();
      assert.equal(await loading.getAttribute("role"), "status");
      assert.ok((await loading.textContent()).includes(text.loading));

      await open(page, "feedback-states");
      const feedback = page
        .locator('[data-family="empty-state"][data-variant="error"]')
        .first();
      assert.ok((await feedback.textContent()).includes(text.error));
      assert.equal(
        await feedback.getByRole("button", { name: text.retry }).count(),
        1,
      );
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

test(
  "feedback actions keep density, accessible labels and standalone error color",
  { timeout: 90000 },
  async () => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = errorsOn(page);
    try {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        for (const theme of ["light", "dark"]) {
          await open(page, "feedback-states", "ru", theme);
          const empty = page.locator('[data-family="empty-state"]').first();
          assert.equal(await empty.getAttribute("data-layout"), "standalone");
          const description = empty.locator("p");
          assert.equal(
            await description.evaluate((el) => getComputedStyle(el).fontWeight),
            "400",
          );
          const error = page
            .locator('[data-family="empty-state"][data-variant="error"]')
            .first();
          const colorMatches = await error.evaluate((section) => {
            const probe = document.createElement("span");
            probe.style.color = "var(--bc-feedback-error-text)";
            section.append(probe);
            const expected = getComputedStyle(probe).color;
            probe.remove();
            return (
              getComputedStyle(section.querySelector("svg")).color === expected
            );
          });
          assert.ok(colorMatches);
          const retry = error.getByRole("button", { name: text.retry });
          assert.equal(
            await retry.getAttribute("data-size"),
            width === 390 ? "l" : "m",
          );
          assert.equal(await retry.locator("svg").count(), 0);
          assert.ok(
            (await retry.boundingBox()).height >= (width === 390 ? 48 : 40),
          );
        }
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

test(
  "card compositions preserve caption typography, avatar density and semantic icon colors",
  { timeout: 90000 },
  async () => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = errorsOn(page);
    try {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        for (const language of ["ru", "ky"]) {
          for (const theme of ["light", "dark"]) {
            await open(page, "cards", language, theme);
            const observed = await page
              .locator(
                '[data-family="kpi-card"], [data-family="project-card"], [data-family="brigade-card"], [data-family="material-card"]',
              )
              .evaluateAll((cards) => {
                const typography = (node) => {
                  const style = getComputedStyle(node);
                  return [style.fontSize, style.lineHeight, style.fontWeight];
                };
                const colorMatches = (node, token) => {
                  const probe = document.createElement("span");
                  probe.style.color = "var(" + token + ")";
                  node.parentElement.append(probe);
                  const color = getComputedStyle(probe).color;
                  probe.remove();
                  return getComputedStyle(node).color === color;
                };
                return cards.map((card) => {
                  const family = card.dataset.family;
                  const header = card.querySelector("header");
                  const description = header.querySelector("p");
                  const avatar = header.querySelector('[aria-hidden="true"]');
                  const contact = card.querySelector(":scope > p");
                  const icon = header.querySelector("svg");
                  return {
                    family,
                    description: description && typography(description),
                    avatar:
                      family === "brigade-card" && avatar
                        ? {
                            type: typography(avatar),
                            size: avatar.getBoundingClientRect().width,
                            color: colorMatches(avatar, "--bc-action-link"),
                          }
                        : null,
                    contact:
                      family === "brigade-card" && contact
                        ? typography(contact)
                        : null,
                    icon:
                      icon &&
                      colorMatches(
                        icon,
                        family === "project-card"
                          ? "--bc-action-link"
                          : "--bc-text-secondary",
                      ),
                    progress: card
                      .querySelector('[role="progressbar"]')
                      ?.getAttribute("aria-valuenow"),
                  };
                });
              });
            assert.equal(observed.length, 11);
            for (const card of observed) {
              if (
                card.family === "project-card" ||
                card.family === "brigade-card"
              )
                assert.deepEqual(card.description, ["12px", "16px", "400"]);
              if (card.family === "brigade-card") {
                assert.deepEqual(card.avatar, {
                  type: ["14px", "20px", "600"],
                  size: width === 390 ? 48 : 32,
                  color: true,
                });
                assert.deepEqual(card.contact, ["14px", "20px", "400"]);
              } else {
                assert.equal(card.icon, true);
              }
            }
            assert.deepEqual(
              observed
                .filter((card) => card.family === "project-card")
                .map((card) => card.progress),
              ["75", "100", "0"],
            );
            assert.deepEqual(await audit(page), []);
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            );
          }
        }
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

test(
  "table record compositions preserve native cells, density, semantic tones and selected hover",
  { timeout: 90000 },
  async () => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = errorsOn(page);
    try {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        for (const language of ["ru", "ky"]) {
          for (const theme of ["light", "dark"]) {
            await open(page, "row-compositions", language, theme);
            const table = page.getByRole("table");
            const rows = table.locator("tbody tr");
            assert.equal(await rows.count(), 3);
            const desktop = width === 1440;
            const observed = await table.evaluate((element) => {
              const token = (name) => {
                const probe = document.createElement("span");
                probe.style.color = "var(" + name + ")";
                element.parentElement.append(probe);
                const color = getComputedStyle(probe).color;
                probe.remove();
                return color;
              };
              const type = (node) => {
                const style = getComputedStyle(node);
                return [style.fontSize, style.lineHeight, style.fontWeight];
              };
              const summary = element.querySelector(
                '[data-family="table-row-summary"]',
              );
              const numeric = element.querySelector("td[data-variant=number]");
              const stock = element.querySelector("td[data-tone=success]");
              const location = element.querySelector("td[data-tone=secondary]");
              const secondary = token("--bc-text-secondary");
              const success = token("--bc-feedback-success-text");
              return {
                columns: element.querySelectorAll("th[scope=col]").length,
                headers: [...element.querySelectorAll("th")].every(
                  (node) => getComputedStyle(node).color === secondary,
                ),
                heights: [...element.querySelectorAll("tbody tr")].map(
                  (row) => row.getBoundingClientRect().height,
                ),
                summary: summary && [...summary.children].map(type),
                summaryTone:
                  summary &&
                  getComputedStyle(summary.children[1]).color === secondary,
                numeric: numeric && getComputedStyle(numeric).textAlign,
                stock: type(stock),
                stockTone: getComputedStyle(stock).color === success,
                locationTone:
                  location && getComputedStyle(location).color === secondary,
              };
            });
            assert.equal(observed.columns, desktop ? 4 : 2);
            assert.ok(observed.headers);
            assert.ok(observed.heights.every((h) => h >= (desktop ? 64 : 80)));
            assert.deepEqual(observed.stock, ["12px", "16px", "400"]);
            assert.ok(observed.stockTone);
            if (desktop) {
              assert.equal(observed.numeric, "end");
              assert.ok(observed.locationTone);
              assert.equal(observed.summary, null);
            } else {
              assert.deepEqual(observed.summary, [
                ["14px", "20px", "600"],
                ["12px", "16px", "400"],
                ["14px", "20px", "500"],
              ]);
              assert.ok(observed.summaryTone);
            }
            const selected = rows.nth(1);
            const background = (row) =>
              row.evaluate((node) => getComputedStyle(node).backgroundColor);
            await page.mouse.move(0, 0);
            const defaultColor = await background(rows.first());
            const selectedColor = await background(selected);
            assert.notEqual(defaultColor, selectedColor);
            await rows.first().hover();
            assert.notEqual(await background(rows.first()), defaultColor);
            await selected.hover();
            assert.equal(await background(selected), selectedColor);
            assert.deepEqual(await audit(page), []);
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            );
          }
        }
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

test(
  "mobile records preserve semantic status, exact values and responsive layout",
  { timeout: 90000 },
  async () => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = errorsOn(page);
    try {
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        for (const language of ["ru", "ky"]) {
          for (const theme of ["light", "dark"]) {
            await open(page, "mobile-records", language, theme);
            const records = page.locator('[data-family="mobile-record"]');
            assert.equal(await records.count(), 5);
            const values = records.locator('[data-record-part="value"]');
            assert.equal(await values.count(), 2);
            const expected = (language === "ru" ? ru : ky).dataDisplay;
            assert.deepEqual(await values.allTextContents(), [
              "120",
              "120 " + expected.bags,
            ]);
            assert.equal(await records.locator("dl").count(), 3);
            const selected = page.locator(
              '[data-family="mobile-record"][data-selected="true"]',
            );
            assert.equal(await selected.count(), 1);
            const observed = await records.evaluateAll((nodes) => {
              const type = (node) => {
                const style = getComputedStyle(node);
                return [style.fontSize, style.lineHeight, style.fontWeight];
              };
              const secondaryProbe = document.createElement("span");
              secondaryProbe.style.color = "var(--bc-text-secondary)";
              nodes[0].append(secondaryProbe);
              const secondary = getComputedStyle(secondaryProbe).color;
              secondaryProbe.remove();
              return nodes.map((node) => {
                const value = node.querySelector('[data-record-part="value"]');
                const status = node.querySelector(
                  '[data-record-part="status"]',
                );
                const stock = status?.dataset.tone === "success";
                const icon = node.querySelector("header svg");
                const probe = document.createElement("span");
                probe.style.color = "var(--bc-feedback-success-text)";
                node.append(probe);
                const success = getComputedStyle(probe).color;
                probe.remove();
                return {
                  heading: type(node.querySelector("header h3")),
                  description: type(node.querySelector("header p")),
                  value: value && type(value),
                  status: status && type(status),
                  stockColor:
                    !stock || getComputedStyle(status).color === success,
                  icon: icon && [
                    icon.getBoundingClientRect().width,
                    icon.getBoundingClientRect().height,
                    icon.getAttribute("aria-hidden"),
                  ],
                  chevronColor:
                    !icon || getComputedStyle(icon).color === secondary,
                  overflow: node.scrollWidth > node.clientWidth,
                };
              });
            });
            assert.ok(
              observed.some((record) => record.icon),
              "декоративный Chevron не найден ни в одной записи",
            );
            for (const record of observed) {
              assert.deepEqual(record.heading, ["16px", "24px", "600"]);
              assert.deepEqual(record.description, ["12px", "16px", "400"]);
              assert.deepEqual(record.status, ["12px", "16px", "400"]);
              if (record.value)
                assert.deepEqual(record.value, ["14px", "20px", "600"]);
              if (record.icon) {
                assert.deepEqual(record.icon, [20, 20, "true"]);
                assert.ok(
                  record.chevronColor,
                  "декоративный Chevron должен использовать --bc-text-secondary",
                );
              }
              assert.ok(record.stockColor);
              assert.equal(record.overflow, false);
            }
            const material = records.last();
            assert.equal(
              await material
                .locator('[data-record-part="status"]')
                .textContent(),
              expected.available,
            );
            assert.equal(await material.getByRole("button").count(), 0);
            assert.deepEqual(await audit(page), []);
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            );
          }
        }
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  },
);

// Standalone semantic regression: the reference is not a source of UI labels.
test(
  "work badge and progress semantics remain consistent across locales and themes",
  { timeout: 180000 },
  async () => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = errorsOn(page);
    const results = [];
    try {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const [language, dictionary] of [
          ["ru", ru.dataDisplay],
          ["ky", ky.dataDisplay],
        ]) {
          for (const theme of ["light", "dark"]) {
            const name = `${language}-${theme}-${width}`;
            await open(page, "badges", language, theme);
            const badges = await page
              .locator('[data-family="badge"]')
              .evaluateAll((nodes) =>
                nodes.map((badge) => {
                  const icon = badge.querySelector("svg");
                  return {
                    variant: badge.dataset.variant,
                    label: badge.lastElementChild?.textContent?.trim(),
                    iconHidden: icon?.getAttribute("aria-hidden"),
                    overflow: badge.scrollWidth > badge.clientWidth + 1,
                  };
                }),
              );
            assert.deepEqual(
              badges,
              [
                ["neutral", dictionary.notStarted],
                ["info", dictionary.inProgress],
                ["review", dictionary.inReview],
                ["success", dictionary.approved],
                ["danger", dictionary.rejected],
              ].map(([variant, label]) => ({
                variant,
                label,
                iconHidden: "true",
                overflow: false,
              })),
              name,
            );
            await open(page, "progress-variants", language, theme);
            const progress = await page
              .locator('[data-family="progress"]')
              .evaluateAll((nodes) => {
                const canvas = document.createElement("canvas");
                canvas.width = canvas.height = 1;
                const ctx = canvas.getContext("2d", {
                  willReadFrequently: true,
                });
                function luminance(color) {
                  ctx.clearRect(0, 0, 1, 1);
                  ctx.fillStyle = color;
                  ctx.fillRect(0, 0, 1, 1);
                  const rgba = ctx.getImageData(0, 0, 1, 1).data;
                  if (rgba[3] !== 255) throw new Error("Non-opaque color");
                  return [...rgba]
                    .slice(0, 3)
                    .map((channel) => channel / 255)
                    .map((channel) =>
                      channel <= 0.04045
                        ? channel / 12.92
                        : ((channel + 0.055) / 1.055) ** 2.4,
                    )
                    .reduce(
                      (sum, channel, index) =>
                        sum + channel * [0.2126, 0.7152, 0.0722][index],
                      0,
                    );
                }
                function ratio(first, second) {
                  const a = luminance(first);
                  const b = luminance(second);
                  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
                }
                return nodes.map((root) => {
                  const track = root.querySelector('[role="progressbar"]');
                  const fill = track.firstElementChild;
                  const trackStyle = getComputedStyle(track);
                  const fillStyle = getComputedStyle(fill);
                  const value = Number(track.getAttribute("aria-valuenow"));
                  const trackWidth = track.getBoundingClientRect().width;
                  const fillWidth = fill.getBoundingClientRect().width;
                  const outlineVisible =
                    fillStyle.outlineStyle === "solid" &&
                    parseFloat(fillStyle.outlineWidth) >= 1 &&
                    parseFloat(fillStyle.outlineOffset) <=
                      -parseFloat(fillStyle.outlineWidth) &&
                    fillWidth > 0 &&
                    fill.getBoundingClientRect().height > 0;
                  return {
                    density: root.dataset.density,
                    value,
                    min: track.getAttribute("aria-valuemin"),
                    max: track.getAttribute("aria-valuemax"),
                    label: root
                      .querySelector('[aria-hidden="true"]')
                      ?.textContent?.trim(),
                    empty: fill.hasAttribute("data-empty"),
                    trackWidth,
                    fillWidth,
                    fillContrast: ratio(
                      fillStyle.backgroundColor,
                      trackStyle.backgroundColor,
                    ),
                    outlineContrast: outlineVisible
                      ? ratio(
                          fillStyle.outlineColor,
                          trackStyle.backgroundColor,
                        )
                      : null,
                    outlineVisible,
                  };
                });
              });
            const values = [0, 25, 50, 62.5, 75, 100];
            assert.deepEqual(
              progress.map(({ density, value }) => [density, value]),
              ["desktop", "mobile"].flatMap((density) =>
                values.map((value) => [density, value]),
              ),
              name,
            );
            assert.equal(
              await page
                .getByRole("progressbar", {
                  name: dictionary.done,
                  exact: true,
                })
                .count(),
              12,
              name,
            );
            for (const row of progress) {
              assert.equal(row.min, "0", name);
              assert.equal(row.max, "100", name);
              assert.equal(row.label, `${row.value}%`, name);
              assert.equal(row.empty, row.value === 0, name);
              assert.ok(row.trackWidth > 0, name);
              assert.ok(
                Math.abs(row.fillWidth - (row.trackWidth * row.value) / 100) <=
                  1,
                JSON.stringify({ name, row }),
              );
              if (row.value > 0) {
                assert.ok(
                  row.fillContrast >= 3 ||
                    (row.outlineVisible && row.outlineContrast >= 3),
                  JSON.stringify({ name, row }),
                );
              }
            }
            assert.deepEqual(await audit(page), [], name);
            results.push({ language, theme, width, badges, progress });
          }
        }
      }
      assert.equal(results.length, 8);
      assert.deepEqual(errors, []);
      await writeFile(
        resolve(artifacts, "badge-progress-semantics.json"),
        JSON.stringify(results, null, 2),
      );
    } finally {
      await page.close();
    }
  },
);

// Permanent regression for standalone pagination, independently of the Figma labels.
test(
  "pagination preserves typography, bounds and keyboard navigation across viewports",
  { timeout: 180000 },
  async () => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = errorsOn(page);
    const results = [];

    try {
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });

        for (const [language, dictionary] of [
          ["ru", ru.dataDisplay],
          ["ky", ky.dataDisplay],
        ]) {
          for (const theme of ["light", "dark"]) {
            const name = `${language}-${theme}-${width}`;

            await open(page, "pagination-states", language, theme);

            const pagers = page.getByRole("navigation", {
              name: dictionary.pages,
              exact: true,
            });

            assert.equal(await pagers.count(), 8, name);

            const observed = await pagers.evaluateAll((nodes) =>
              nodes.map((nav) => {
                const label = nav.querySelector("[aria-live]");
                const style = getComputedStyle(label);
                const buttons = [...nav.querySelectorAll("button")];

                return {
                  text: label.textContent.trim(),
                  current: label.getAttribute("aria-current"),
                  live: label.getAttribute("aria-live"),
                  typography: [
                    style.fontSize,
                    style.lineHeight,
                    style.fontWeight,
                  ],
                  disabled: buttons.map((button) => button.disabled),
                  sizes: buttons.map((button) => {
                    const rect = button.getBoundingClientRect();
                    return [rect.width, rect.height];
                  }),
                  sameRow:
                    buttons.length === 2 &&
                    buttons[0].getBoundingClientRect().y ===
                      buttons[1].getBoundingClientRect().y,
                  overflow: nav.scrollWidth > nav.clientWidth + 1,
                };
              }),
            );

            const states = [
              ["1 / 12", "page", [true, false]],
              ["6 / 12", "page", [false, false]],
              ["12 / 12", "page", [false, true]],
              [dictionary.empty, null, [true, true]],
            ];

            assert.deepEqual(
              observed,
              [40, 48].flatMap((target) =>
                states.map(([text, current, disabled]) => ({
                  text,
                  current,
                  live: "polite",
                  typography: ["14px", "20px", "600"],
                  disabled,
                  sizes: [
                    [target, target],
                    [target, target],
                  ],
                  sameRow: true,
                  overflow: false,
                })),
              ),
              name,
            );

            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
              name,
            );

            assert.deepEqual(await audit(page), [], name);

            for (const offset of [0, 4]) {
              const first = pagers.nth(offset);
              const middle = pagers.nth(offset + 1);
              const last = pagers.nth(offset + 2);
              const empty = pagers.nth(offset + 3);

              const prev = (nav) =>
                nav.getByRole("button", {
                  name: dictionary.previous,
                  exact: true,
                });

              const next = (nav) =>
                nav.getByRole("button", {
                  name: dictionary.next,
                  exact: true,
                });

              assert.ok(await prev(first).isDisabled(), name);
              assert.ok(await next(last).isDisabled(), name);

              assert.ok(
                (await prev(empty).isDisabled()) &&
                  (await next(empty).isDisabled()),
                name,
              );

              await next(first).press("Enter");

              assert.equal(
                await first.locator("[aria-live]").textContent(),
                "2 / 12",
                name,
              );

              await prev(middle).press("Space");

              assert.equal(
                await middle.locator("[aria-live]").textContent(),
                "5 / 12",
                name,
              );

              await prev(last).press("Enter");

              assert.equal(
                await last.locator("[aria-live]").textContent(),
                "11 / 12",
                name,
              );

              const select = first.getByRole("combobox", {
                name: dictionary.perPage,
                exact: true,
              });

              await select.selectOption("25");

              assert.equal(
                await first.locator("[aria-live]").textContent(),
                "1 / 5",
                name,
              );

              assert.ok(await prev(first).isDisabled(), name);
            }

            results.push({
              width,
              language,
              theme,
              observed,
              status: "PASS",
            });
          }
        }
      }

      assert.equal(results.length, 20);
      assert.deepEqual(errors, []);

      await writeFile(
        resolve(artifacts, "pagination-semantics.json"),
        JSON.stringify(results, null, 2),
      );
    } finally {
      await page.close();
    }
  },
);
