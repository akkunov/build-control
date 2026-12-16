import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { freeLoopbackPort } from "./process.mjs";

const stories = fileURLToPath(new URL("../apps/storybook/", import.meta.url));
const require = createRequire(resolve(stories, "package.json"));
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const fixture = "/src/feedback.fixture.tsx";
const route = "/feedback-fixture";
const catalogs = { ru, ky };
const densities = ["desktop", "mobile"];
const families = ["message", "toast", "alert", "inline"];
const tones = ["success", "info", "warning", "error"];
const artifacts = resolve(
  process.env.BC_FEEDBACK_ARTIFACTS ?? ".foundation-cache/dev-02-4-feedback",
);
let browser;
let server;
let origin;

before(async () => {
  const { createServer } = await import(
    pathToFileURL(require.resolve("vite")).href
  );
  const { createElement } = require("react");
  const { renderToString } = require("react-dom/server");
  const port = await freeLoopbackPort();
  origin = "http://127.0.0.1:" + port;
  server = await createServer({
    root: stories,
    configFile: false,
    server: { host: "127.0.0.1", port, strictPort: true },
    plugins: [
      {
        name: "feedback-fixture",
        configureServer(instance) {
          instance.middlewares.use(route, async (request, response, next) => {
            try {
              const url = new URL(request.url, origin);
              const language =
                url.searchParams.get("lang") === "ky" ? "ky" : "ru";
              const theme =
                url.searchParams.get("theme") === "dark" ? "dark" : "light";
              const { default: Fixture } =
                await instance.ssrLoadModule(fixture);
              const density =
                url.searchParams.get("density") === "mobile"
                  ? "mobile"
                  : "desktop";
              const props = { language, density };
              const markup = renderToString(createElement(Fixture, props));
              const html =
                '<!doctype html><html lang="' +
                language +
                '-KG" data-theme="' +
                theme +
                '"><head><title>Feedback fixture</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><style>html,body{margin:0}</style></head><body><div id="root">' +
                markup +
                '</div><script type="module">import {createElement} from "react"; import {hydrateRoot} from "react-dom/client"; import Fixture from "' +
                fixture +
                '";hydrateRoot(document.getElementById("root"),createElement(Fixture,' +
                JSON.stringify(props) +
                "));</script></body></html>";
              response.setHeader("Content-Type", "text/html; charset=utf-8");
              response.end(await instance.transformIndexHtml(route, html));
            } catch (error) {
              next(error);
            }
          });
        },
      },
    ],
  });
  await server.listen();
  await mkdir(artifacts, { recursive: true });
  browser = await chromium.launch({
    channel: process.env.BC_BROWSER_CHANNEL,
    executablePath: process.env.BC_BROWSER_EXECUTABLE_PATH,
  });
});

after(async () => {
  try {
    await browser?.close();
  } finally {
    await server?.close();
  }
});

async function axeViolations(page) {
  return page.evaluate(async () => {
    const result = await window.axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      },
    });
    return result.violations.map((item) => item.id);
  });
}

test(
  "Feedback geometry, announcements and controlled actions",
  { timeout: 300000 },
  async (t) => {
    for (const language of ["ru", "ky"]) {
      for (const theme of ["light", "dark"]) {
        for (const density of densities) {
          for (const width of [1440, 320]) {
            const name = [language, theme, density, width].join("/");
            await t.test(name, async () => {
              const page = await browser.newPage({
                viewport: { width, height: 844 },
                reducedMotion: "reduce",
              });
              const errors = [];
              page.on("pageerror", (error) => errors.push(error.message));
              page.on("console", (message) => {
                if (["warning", "error"].includes(message.type()))
                  errors.push(message.text());
              });
              try {
                const query = new URLSearchParams({
                  lang: language,
                  theme,
                  density,
                });
                const response = await page.goto(origin + route + "?" + query);
                assert.ok(response?.ok());
                await page.waitForFunction(() => {
                  return (
                    document.querySelector('[data-testid="fixture-ready"]')
                      ?.textContent === "true"
                  );
                });
                await page.evaluate(() => document.fonts.ready);
                await page.addScriptTag({ path: axePath });
                assert.deepEqual(await axeViolations(page), []);
                assert.equal(await page.getByRole("status").count(), 1);
                assert.equal(await page.getByRole("alert").count(), 1);
                assert.equal(await page.getByRole("status").textContent(), "");
                assert.equal(await page.getByRole("alert").textContent(), "");
                for (const family of families) {
                  const variants =
                    family === "toast" ? [...tones, "offline"] : tones;
                  for (const tone of variants) {
                    const layout = page.locator(
                      '[data-feedback-family="' +
                        family +
                        '"][data-tone="' +
                        tone +
                        '"]',
                    );
                    const box = await layout.boundingBox();
                    assert.ok(box);
                    const max = {
                      message: [448, 326],
                      toast: [480, 358],
                      alert: [560, 358],
                      inline: [384, 326],
                    }[family][density === "mobile" ? 1 : 0];
                    assert.equal(box.width, Math.min(max, width - 32));
                    assert.ok(box.x >= 0 && box.x + box.width <= width);
                    assert.ok(box.height > 0);
                    if (family === "toast" || family === "alert") {
                      const close = layout.getByRole("button", {
                        name: catalogs[language].overlay.close,
                      });
                      const closeBox = await close.boundingBox();
                      const size = density === "mobile" ? 48 : 40;
                      assert.ok(closeBox);
                      assert.equal(closeBox.width, size);
                      assert.equal(closeBox.height, size);
                    }
                    if (width === 1440) {
                      const filename = [
                        language,
                        theme,
                        density,
                        family,
                        tone,
                      ].join("-");
                      await layout.screenshot({
                        path: resolve(artifacts, filename + ".png"),
                        scale: "css",
                        animations: "disabled",
                      });
                    }
                  }
                }
                assert.ok(
                  await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                  ),
                );
                const announce = page.getByTestId("announce-success");
                await announce.click();
                assert.ok(
                  (await page.getByRole("status").textContent()).includes(
                    catalogs[language].overlay.feedbackSuccessTitle,
                  ),
                );
                assert.equal(await page.getByRole("alert").textContent(), "");
                assert.ok(
                  await announce.evaluate(
                    (element) => element === document.activeElement,
                  ),
                );
                await page.getByTestId("announce-error").click();
                assert.equal(await page.getByRole("status").textContent(), "");
                assert.ok(
                  (await page.getByRole("alert").textContent()).includes(
                    catalogs[language].overlay.feedbackErrorTitle,
                  ),
                );
                const offline = page.locator(
                  '[data-feedback-family="toast"][data-tone="offline"]',
                );
                assert.equal(await offline.count(), 1);
                await offline
                  .getByRole("button", {
                    name: catalogs[language].overlay.close,
                  })
                  .click();
                assert.equal(await offline.count(), 0);
                assert.ok(
                  await announce.evaluate(
                    (element) => element === document.activeElement,
                  ),
                );
                assert.equal(
                  await page.locator('[data-feedback-family="toast"]').count(),
                  4,
                );
                const field = page.getByTestId("described-field");
                assert.equal(await field.getAttribute("aria-invalid"), "true");
                assert.ok(
                  await field.evaluate((element) => {
                    const id = element.getAttribute("aria-describedby");
                    const message = id && document.getElementById(id);
                    return (
                      message &&
                      message.getAttribute("data-feedback-family") ===
                        "inline" &&
                      message.getAttribute("data-tone") === "error"
                    );
                  }),
                );
                const errorAlert = page.locator(
                  '[data-feedback-family="alert"][data-tone="error"]',
                );
                const retry = errorAlert.getByRole("button", {
                  name: catalogs[language].overlay.retry,
                });
                await retry.click();
                assert.ok(await retry.isDisabled());
                await errorAlert
                  .getByRole("button", {
                    name: catalogs[language].overlay.close,
                  })
                  .click();
                assert.equal(await errorAlert.count(), 0);
                assert.equal(
                  await page.locator('[data-feedback-family="alert"]').count(),
                  3,
                );
                assert.ok(
                  await announce.evaluate(
                    (element) => element === document.activeElement,
                  ),
                );
                assert.equal(
                  await page.getByTestId("actions").textContent(),
                  "1",
                );
                assert.equal(
                  await page.evaluate(
                    () => document.documentElement.style.overflowY,
                  ),
                  "",
                );
                assert.equal(await page.locator("dialog[open]").count(), 0);
                assert.deepEqual(errors, []);
              } finally {
                await page.close();
              }
            });
          }
        }
      }
    }
  },
);
