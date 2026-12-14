import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { freeLoopbackPort, startServer } from "./process.mjs";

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
            }
            assert.equal(
              await page
                .locator('[data-family="mobile-record"]:visible')
                .count(),
              width < 768 ? 2 : 0,
              name,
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

test(
  "SSR markup hydrates with the same names and exact decimal text",
  { timeout: 45000 },
  async () => {
    const { createServer } = await import(
      pathToFileURL(require.resolve("vite")).href
    );
    const { createElement } = require("react");
    const { renderToString } = require("react-dom/server");
    const port = await freeLoopbackPort();
    const path = "/src/data-display-ssr.fixture.tsx";
    const route = "/data-display-ssr";
    const server = await createServer({
      root: stories,
      configFile: false,
      server: { host: "127.0.0.1", port, strictPort: true },
      plugins: [
        {
          name: "data-display-ssr",
          configureServer(instance) {
            instance.middlewares.use(
              route,
              async (_request, response, next) => {
                try {
                  const { default: Fixture } =
                    await instance.ssrLoadModule(path);
                  const initial = renderToString(createElement(Fixture));
                  const html =
                    '<!doctype html><html lang="ru"><head><title>Data Display SSR</title><link rel="icon" href="data:,"></head><body><div id="root">' +
                    initial +
                    '</div><script type="module">import {createElement} from "react"; import {hydrateRoot} from "react-dom/client"; import Fixture from "' +
                    path +
                    '"; hydrateRoot(document.getElementById("root"), createElement(Fixture));</script></body></html>';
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
          },
        },
      ],
    });
    const page = await browser.newPage();
    const errors = errorsOn(page);
    try {
      await server.listen();
      const response = await page.goto("http://127.0.0.1:" + port + route);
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
