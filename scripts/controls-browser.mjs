import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { freeLoopbackPort, startServer } from "./process.mjs";

const stories = fileURLToPath(new URL("../apps/storybook/", import.meta.url));
const req = createRequire(resolve(stories, "package.json"));
const vite = resolve(dirname(req.resolve("vite/package.json")), "bin/vite.js");
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const artifacts = resolve(
  process.env.BC_CONTROLS_ARTIFACTS ?? ".foundation-cache/dev-02-2-screenshots",
);

async function preview() {
  const port = await freeLoopbackPort();
  const origin = "http://127.0.0.1:" + port;
  const stop = await startServer(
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
  return { origin, stop };
}

function storyUrl(
  origin,
  language = "ru",
  theme = "light",
  story = "playground",
) {
  return (
    origin +
    "/iframe.html?id=build-control-controls--" +
    story +
    "&viewMode=story&globals=language:" +
    language +
    ";theme:" +
    theme
  );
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
  await page.addScriptTag({ path: axe });
  const result = await page.evaluate(async () => {
    const report = await window.axe.run("main", {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      },
    });
    return report.violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map(({ target, failureSummary }) => ({
        target,
        failureSummary,
      })),
    }));
  });
  assert.deepEqual(result, []);
}

test(
  "controls are responsive, localized and axe-clean across twenty combinations",
  { timeout: 180000 },
  async () => {
    const { origin, stop } = await preview();
    try {
      await mkdir(artifacts, { recursive: true });
      const browser = await chromium.launch({
        channel: process.env.BC_BROWSER_CHANNEL,
      });
      try {
        const page = await browser.newPage({ reducedMotion: "reduce" });
        const errors = errorsOn(page);
        for (const width of [320, 390, 768, 1024, 1440]) {
          await page.setViewportSize({
            width,
            height: width === 1440 ? 960 : 900,
          });
          for (const language of ["ru", "ky"])
            for (const theme of ["light", "dark"]) {
              await page.goto(storyUrl(origin, language, theme));
              await page.getByTestId("controls-page").waitFor();
              await page.evaluate(() => document.fonts.ready);
              assert.equal(
                await page.locator("html").getAttribute("lang"),
                language + "-KG",
              );
              assert.equal(
                await page.locator("html").getAttribute("data-theme"),
                theme,
              );
              assert.equal(await page.locator("[data-family]").count(), 7);
              assert.ok(
                await page.evaluate(
                  () => document.documentElement.scrollWidth <= innerWidth,
                ),
              );
              const target = await page
                .getByTestId("mixed")
                .locator("..")
                .boundingBox();
              assert.ok(target.width >= 24);
              assert.ok(target.height >= (width < 768 ? 48 : 40));
              const controlContrast = await page.evaluate(() => {
                const context = document
                  .createElement("canvas")
                  .getContext("2d", { willReadFrequently: true });
                const light = (color) => {
                  context.clearRect(0, 0, 1, 1);
                  context.fillStyle = color;
                  context.fillRect(0, 0, 1, 1);
                  return [...context.getImageData(0, 0, 1, 1).data]
                    .slice(0, 3)
                    .map((value) => value / 255)
                    .map((value) =>
                      value <= 0.04045
                        ? value / 12.92
                        : ((value + 0.055) / 1.055) ** 2.4,
                    )
                    .reduce(
                      (sum, value, index) =>
                        sum + value * [0.2126, 0.7152, 0.0722][index],
                      0,
                    );
                };
                const field = getComputedStyle(
                  document.querySelector('input[name="title"]').parentElement,
                );
                const ratio = [
                  light(field.borderTopColor),
                  light(field.backgroundColor),
                ].sort((a, b) => b - a);
                return (ratio[0] + 0.05) / (ratio[1] + 0.05);
              });
              assert.ok(
                controlContrast >= 3,
                "Field boundary contrast " + controlContrast,
              );
              await audit(page);
              if ([390, 1440].includes(width)) {
                await page.screenshot({
                  path: resolve(
                    artifacts,
                    language + "-" + theme + "-" + width + ".png",
                  ),
                  fullPage: true,
                });
              }
            }
        }
        await page.setViewportSize({ width: 768, height: 900 });
        await page.evaluate(() => {
          document.querySelector("main").style.zoom = "2";
        });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    } finally {
      await stop();
    }
  },
);

test(
  "button states, picker, form, mixed checkbox, radio and switch respond to real input",
  { timeout: 90000 },
  async () => {
    const { origin, stop } = await preview();
    try {
      const browser = await chromium.launch({
        channel: process.env.BC_BROWSER_CHANNEL,
      });
      try {
        const page = await browser.newPage({
          viewport: { width: 1024, height: 960 },
          reducedMotion: "reduce",
        });
        const errors = errorsOn(page);
        await page.goto(storyUrl(origin));
        const form = page.getByTestId("control-form");
        const button = form.getByTestId("loading-target");
        await button.waitFor();
        for (const [size, expected] of [
          ["s", "16"],
          ["m", "20"],
          ["l", "20"],
        ]) {
          const icons = page.locator('[data-matrix-size="' + size + '"] svg');
          assert.equal(await icons.count(), 3);
          assert.ok(
            (
              await icons.evaluateAll((nodes) =>
                nodes.map((node) => [
                  node.getAttribute("width"),
                  node.getAttribute("height"),
                ]),
              )
            ).every(
              ([width, height]) => width === expected && height === expected,
            ),
          );
        }
        const color = () =>
          button.evaluate((node) => getComputedStyle(node).backgroundColor);
        const initial = await color();
        await button.hover();
        const hover = await color();
        assert.notEqual(hover, initial);
        await page.mouse.down();
        assert.notEqual(await color(), hover);
        await page.mouse.up();
        assert.equal(await form.getAttribute("data-activations"), "1");

        const geometry = await button.boundingBox();
        await form
          .getByRole("button", { name: "Переключить загрузку" })
          .click();
        assert.equal(await button.getAttribute("aria-busy"), "true");
        assert.equal(await button.isDisabled(), true);
        const busyGeometry = await button.boundingBox();
        assert.deepEqual(
          [busyGeometry.width, busyGeometry.height],
          [geometry.width, geometry.height],
        );
        await button.click({ force: true });
        assert.equal(await form.getAttribute("data-activations"), "1");
        await form
          .getByRole("button", { name: "Переключить загрузку" })
          .click();
        await button.focus();
        await page.keyboard.press("Enter");
        assert.equal(await form.getAttribute("data-activations"), "2");
        assert.equal(await form.getAttribute("data-submissions"), "0");

        const input = form.locator('input[name="title"]');
        assert.ok(await input.getAttribute("aria-describedby"));
        await input.fill("Ө ө Ү ү Ң ң");
        const errorInput = page
          .locator('[data-family="input"] input[aria-invalid=true]')
          .first();
        const description = await errorInput.getAttribute("aria-describedby");
        assert.equal(
          await page
            .locator("[id=" + JSON.stringify(description) + "]")
            .textContent(),
          "Введите название, чтобы продолжить.",
        );

        const select = form.locator('select[name="selection"]');
        await select.locator("..").evaluate((node) => {
          node.style.overflow = "hidden";
        });
        await select.focus();
        await page.keyboard.press("Space");
        await page.waitForFunction(() =>
          document.querySelector('select[name="selection"]').matches(":open"),
        );
        const picker = await select.evaluate((element) => {
          const style = getComputedStyle(element, "::picker(select)");
          const option = element
            .querySelector('option[value="two"]')
            .getBoundingClientRect();
          const hit = document.elementFromPoint(
            option.x + option.width / 2,
            option.y + option.height / 2,
          );
          return [
            style.appearance,
            option.height,
            option.right,
            innerWidth,
            hit?.tagName,
          ];
        });
        assert.equal(picker[0], "base-select");
        assert.ok(picker[1] >= 36 && picker[2] <= picker[3]);
        assert.equal(picker[4], "OPTION");
        await page.keyboard.press("Escape");
        assert.equal(
          await select.evaluate(
            (element) =>
              element === document.activeElement && !element.matches(":open"),
          ),
          true,
        );
        assert.equal(await select.inputValue(), "one");
        await page.keyboard.press("Space");
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        assert.equal(await select.inputValue(), "two");
        assert.equal(
          await select.locator('option[value="unavailable"]').isDisabled(),
          true,
        );

        const readonly = form.locator('select[name="readonlySelect"]');
        await readonly.click();
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Space");
        assert.equal(
          await readonly.evaluate(
            (node) => node === document.activeElement && !node.matches(":open"),
          ),
          true,
        );
        assert.equal(await readonly.inputValue(), "two");
        assert.equal(await readonly.getAttribute("aria-readonly"), "true");

        const mixed = form.getByTestId("mixed");
        assert.equal(
          await form.evaluate((element) => new FormData(element).has("check")),
          false,
        );
        assert.equal(
          await mixed.evaluate((element) => element.indeterminate),
          true,
        );
        await mixed.focus();
        await page.keyboard.press("Space");
        assert.equal(
          await mixed.evaluate((element) => element.indeterminate),
          false,
        );
        assert.equal(await mixed.isChecked(), true);
        await mixed.locator("..").click();
        assert.equal(await mixed.isChecked(), false);
        await mixed.locator("..").click();
        assert.equal(await mixed.isChecked(), true);

        const radio = form.getByRole("radio", { name: "Первый вариант" });
        await radio.focus();
        await page.keyboard.press("ArrowRight");
        assert.equal(
          await form.getByRole("radio", { name: "Второй вариант" }).isChecked(),
          true,
        );
        assert.equal(await radio.isChecked(), false);
        const toggle = form.getByRole("switch");
        await toggle.focus();
        await page.keyboard.press("Space");
        assert.equal(await toggle.isChecked(), true);
        const values = await form.evaluate((element) =>
          Object.fromEntries(new FormData(element)),
        );
        assert.equal(values.title, "Ө ө Ү ү Ң ң");
        assert.equal(values.selection, "two");
        assert.equal(values.readonlySelect, "two");
        assert.equal(values.check, "yes");
        assert.equal(values.radio, "two");
        assert.equal(values.switch, "yes");
        await form.getByRole("button", { name: "Подтвердить" }).click();
        assert.equal(await form.getAttribute("data-submissions"), "1");
        await form.getByRole("button", { name: "Сбросить" }).click();
        assert.equal(await select.inputValue(), "one");
        assert.equal(await input.inputValue(), "");
        assert.equal(
          await mixed.evaluate((element) => element.indeterminate),
          true,
        );

        await page.emulateMedia({
          forcedColors: "active",
          reducedMotion: "reduce",
        });
        await input.focus();
        await page.keyboard.press("Tab");
        assert.equal(
          await select.evaluate((node) => node === document.activeElement),
          true,
        );
        assert.ok(
          await select
            .locator("..")
            .evaluate((node) => getComputedStyle(node).outlineStyle !== "none"),
        );
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    } finally {
      await stop();
    }
  },
);

test(
  "React SSR and hydration preserve control ids, labels and mixed semantics",
  { timeout: 45000 },
  async () => {
    const { createServer } = await import(
      pathToFileURL(req.resolve("vite")).href
    );
    const { createElement } = req("react");
    const { renderToString } = req("react-dom/server");
    const port = await freeLoopbackPort();
    const origin = "http://127.0.0.1:" + port;
    const server = await createServer({
      root: stories,
      configFile: false,
      server: { host: "127.0.0.1", port, strictPort: true },
      plugins: [
        {
          name: "controls-ssr-fixture",
          configureServer(instance) {
            instance.middlewares.use(
              "/controls-ssr",
              async (_request, response, next) => {
                try {
                  const path = "/src/controls-ssr.fixture.tsx";
                  const { default: Fixture } =
                    await instance.ssrLoadModule(path);
                  const initial = renderToString(createElement(Fixture));
                  const html =
                    '<!doctype html><html lang="ru"><head><title>SSR</title></head><body><div id="root">' +
                    initial +
                    '</div><script type="module">import {createElement} from "react"; import {hydrateRoot} from "react-dom/client"; import Fixture from "' +
                    path +
                    '"; hydrateRoot(document.getElementById("root"), createElement(Fixture));</script></body></html>';
                  response.setHeader(
                    "Content-Type",
                    "text/html; charset=utf-8",
                  );
                  response.end(
                    await instance.transformIndexHtml("/controls-ssr", html),
                  );
                } catch (error) {
                  next(error);
                }
              },
            );
          },
        },
      ],
    });
    try {
      await server.listen();
      const browser = await chromium.launch({
        channel: process.env.BC_BROWSER_CHANNEL,
      });
      try {
        const page = await browser.newPage();
        const errors = errorsOn(page);
        const response = await page.goto(origin + "/controls-ssr");
        const ssr = await response.text();
        const ids = [...ssr.matchAll(/<input[^>]* id="([^"]+)"/g)].map(
          (match) => match[1],
        );
        assert.equal(ids.length, 2);
        assert.equal(new Set(ids).size, 2);
        await page.waitForFunction(
          () => document.querySelector('input[type="checkbox"]').indeterminate,
        );
        assert.deepEqual(
          await page
            .locator("input[id]")
            .evaluateAll((nodes) => nodes.map((node) => node.id)),
          ids,
        );
        assert.equal(
          await page.getByRole("textbox", { name: "Первое поле" }).count(),
          1,
        );
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    } finally {
      await server.close();
    }
  },
);
