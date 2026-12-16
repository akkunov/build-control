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
const fixture = "/src/system-states.fixture.tsx";
const route = "/system-states-fixture";
const catalogs = { ru, ky };
const densities = ["desktop", "mobile"];
const states = [
  "skeleton-card",
  "skeleton-list",
  "skeleton-table",
  "skeleton-form",
  "error-network",
  "error-server",
  "error-missing",
  "error-forbidden",
  "loading-inline",
  "loading-page",
  "empty-no-data",
  "empty-no-results",
];
const skeletonHeight = {
  "skeleton-card": 118,
  "skeleton-list": 182,
  "skeleton-table": 182,
};
const shapeCount = {
  "skeleton-card": 3,
  "skeleton-list": 10,
  "skeleton-table": 13,
  "skeleton-form": 6,
};
const artifacts = resolve(
  process.env.BC_SYSTEM_STATES_ARTIFACTS ??
    ".foundation-cache/dev-02-4-system-states",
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
        name: "system-states-fixture",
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
                '"><head><title>System States fixture</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><style>html,body{margin:0}</style></head><body><div id="root">' +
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
  "System States source geometry and existing component regressions",
  { timeout: 300000 },
  async (t) => {
    for (const language of ["ru", "ky"]) {
      for (const theme of ["light", "dark"]) {
        for (const density of densities) {
          for (const width of [1440, 320]) {
            await t.test(
              [language, theme, density, width].join("/"),
              async () => {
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
                  const response = await page.goto(
                    origin + route + "?" + query,
                  );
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
                  const text = catalogs[language].overlay;
                  const available = await page.evaluate(
                    () => document.documentElement.clientWidth - 32,
                  );
                  const expectedWidth = Math.min(
                    density === "mobile" ? 358 : 480,
                    available,
                  );
                  const expectedEvents = [];
                  assert.equal(
                    await page.getByTestId("events").textContent(),
                    "[]",
                  );
                  for (const state of states) {
                    const target = page
                      .locator('[data-system-state="' + state + '"]')
                      .locator(":scope > *");
                    assert.equal(await target.count(), 1);
                    const box = await target.boundingBox();
                    assert.ok(box);
                    assert.ok(box.width > 0 && box.height > 0);
                    assert.ok(box.x >= 0 && box.x + box.width <= width);
                    if (state !== "loading-inline") {
                      assert.equal(box.width, expectedWidth);
                    } else {
                      assert.ok(box.width <= available);
                    }
                    if (state.startsWith("skeleton-")) {
                      assert.equal(await target.getAttribute("role"), "status");
                      assert.equal(
                        (await target.textContent()).trim(),
                        text.systemLoadingTitle,
                      );
                      assert.equal(
                        box.height,
                        state === "skeleton-form"
                          ? density === "mobile"
                            ? 274
                            : 250
                          : skeletonHeight[state],
                      );
                      assert.equal(
                        await target.locator("[data-part]").count(),
                        shapeCount[state],
                      );
                      assert.equal(
                        await target
                          .locator('[aria-hidden="true"] [data-part]')
                          .count(),
                        shapeCount[state],
                      );
                      assert.equal(
                        await target
                          .locator("button,input,select,textarea,a,[tabindex]")
                          .count(),
                        0,
                      );
                      assert.ok(
                        await target.evaluate((element) => {
                          const probe = document.createElement("span");
                          probe.style.backgroundColor =
                            "var(--bc-surface-subtle)";
                          element.append(probe);
                          const color = getComputedStyle(probe).backgroundColor;
                          probe.remove();
                          return Array.from(
                            element.querySelectorAll("[data-part]"),
                          ).every((shape) => {
                            const style = getComputedStyle(shape);
                            const bounds = shape.getBoundingClientRect();
                            const root = element.getBoundingClientRect();
                            return (
                              style.backgroundColor === color &&
                              style.animationName === "none" &&
                              bounds.left >= root.left &&
                              bounds.right <= root.right &&
                              bounds.top >= root.top &&
                              bounds.bottom <= root.bottom
                            );
                          });
                        }),
                      );
                    } else if (state.startsWith("loading-")) {
                      assert.equal(
                        await target.getAttribute("data-family"),
                        "loading-state",
                      );
                      assert.equal(await target.getAttribute("role"), "status");
                      assert.ok(
                        (await target.textContent()).includes(
                          state === "loading-inline"
                            ? text.systemLoadingInline
                            : text.systemLoadingTitle,
                        ),
                      );
                      assert.equal(await target.getByRole("button").count(), 0);
                    } else {
                      assert.equal(
                        await target.getAttribute("data-family"),
                        "empty-state",
                      );
                      const heading = target.getByRole("heading", { level: 2 });
                      assert.equal(await heading.count(), 1);
                      assert.equal(
                        await target.getAttribute("aria-labelledby"),
                        await heading.getAttribute("id"),
                      );
                      const action =
                        state === "empty-no-data"
                          ? text.systemCreate
                          : state === "empty-no-results"
                            ? text.systemReset
                            : state === "error-network" ||
                                state === "error-server"
                              ? text.systemRetry
                              : text.systemBack;
                      const button = target.getByRole("button", {
                        name: action,
                      });
                      assert.equal(await target.getByRole("button").count(), 1);
                      const buttonBox = await button.boundingBox();
                      assert.ok(buttonBox);
                      assert.equal(
                        buttonBox.height,
                        density === "mobile" ? 48 : 40,
                      );
                      if (state.startsWith("error-")) {
                        assert.equal(
                          await target.getAttribute("data-variant"),
                          "error",
                        );
                        assert.ok(
                          await target.evaluate((element) => {
                            const icon = element.querySelector("svg");
                            const probe = document.createElement("span");
                            probe.style.color = "var(--bc-feedback-error-text)";
                            element.append(probe);
                            const expected = getComputedStyle(probe).color;
                            probe.remove();
                            return (
                              icon && getComputedStyle(icon).color === expected
                            );
                          }),
                        );
                      }
                      if (width === 320) {
                        await button.focus();
                        await page.keyboard.press("Enter");
                        expectedEvents.push(state);
                        assert.deepEqual(
                          JSON.parse(
                            await page.getByTestId("events").textContent(),
                          ),
                          expectedEvents,
                        );
                      }
                    }
                    if (width === 1440) {
                      const filename = [language, theme, density, state].join(
                        "-",
                      );
                      await target.screenshot({
                        path: resolve(artifacts, filename + ".png"),
                        scale: "css",
                        animations: "disabled",
                      });
                    }
                  }
                  assert.ok(
                    await page.evaluate(
                      () => document.documentElement.scrollWidth <= innerWidth,
                    ),
                  );
                  assert.equal(
                    await page.evaluate(
                      () => document.documentElement.style.overflowY,
                    ),
                    "",
                  );
                  assert.deepEqual(errors, []);
                } finally {
                  await page.close();
                }
              },
            );
          }
        }
      }
    }
  },
);
