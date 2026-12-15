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
const fixture = "/src/advanced-overlay.fixture.tsx";
const route = "/advanced-fixture";
const catalogs = { ru, ky };
const densities = ["desktop", "mobile"];
const variants = [
  "drawer-details",
  "drawer-edit",
  "drawer-loading",
  "drawer-error",
  "sheet-actions",
  "sheet-details",
  "sheet-form",
  "popover-info",
  "popover-actions",
  "popover-filter",
];
const artifacts = resolve(
  process.env.BC_ADVANCED_ARTIFACTS ?? ".foundation-cache/dev-02-4-advanced",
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
        name: "advanced-fixture",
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
              const props = {
                language,
                density,
                nestedMode: url.searchParams.get("nested") === "1",
              };
              const markup = renderToString(createElement(Fixture, props));
              const html =
                '<!doctype html><html lang="' +
                language +
                '-KG" data-theme="' +
                theme +
                '"><head><title>Advanced Overlay fixture</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><style>html,body{margin:0}</style></head><body><div id="root">' +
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

async function count(page) {
  return Number(await page.getByTestId("actions").textContent());
}

async function load(page, language, theme, density, nested = false) {
  const query = new URLSearchParams({
    lang: language,
    theme,
    density,
    nested: String(Number(nested)),
  });
  const response = await page.goto(origin + route + "?" + query);
  assert.ok(response?.ok());
  await page.waitForFunction(() => {
    return (
      document.querySelector('[data-testid="fixture-ready"]')?.textContent ===
      "true"
    );
  });
  await page.evaluate(() => document.fonts.ready);
  await page.addScriptTag({ path: axePath });
}

function errorsOn(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (["warning", "error"].includes(message.type()))
      errors.push(message.text());
  });
  return errors;
}

const locked = (page) =>
  page.evaluate(() => document.documentElement.style.overflowY);

async function event(page, name) {
  await page.evaluate((type) => document.dispatchEvent(new Event(type)), name);
}

test(
  "Advanced overlays: geometry, controlled state and accessibility",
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
              const errors = errorsOn(page);
              try {
                await load(page, language, theme, density);
                const text = catalogs[language].overlay;
                for (const variant of variants) {
                  const family = variant.split("-")[0];
                  const pop = family === "popover";
                  const trigger = page.getByTestId("open-" + variant);
                  const layout = page.locator(
                    "[data-advanced-state=" + variant + "]",
                  );
                  const surface = pop
                    ? page.locator("[popover]:popover-open")
                    : page.locator("dialog[open]");
                  await trigger.click();
                  await surface.waitFor();
                  await layout.waitFor();
                  assert.equal(await locked(page), pop ? "" : "hidden");
                  const box = await layout.boundingBox();
                  const outer = await surface.boundingBox();
                  assert.ok(box && outer);
                  const reference =
                    density === "mobile"
                      ? 358
                      : family === "drawer"
                        ? 464
                        : family === "sheet"
                          ? 420
                          : 320;
                  const viewportWidth = await page.evaluate(
                    () => document.documentElement.clientWidth,
                  );
                  assert.equal(
                    box.width,
                    Math.min(reference, viewportWidth - 32),
                  );
                  assert.ok(
                    outer.x >= 15 && outer.x + outer.width <= width - 15,
                  );
                  assert.ok(outer.y >= 15 && outer.y + outer.height <= 829);
                  if (family === "drawer") {
                    assert.ok(
                      Math.abs(width - outer.x - outer.width - 16) <= 1,
                    );
                  } else if (family === "sheet") {
                    assert.ok(Math.abs(844 - outer.y - outer.height - 16) <= 1);
                  }
                  assert.ok(
                    await page.evaluate(
                      () => document.documentElement.scrollWidth <= innerWidth,
                    ),
                  );
                  assert.deepEqual(await axeViolations(page), []);
                  if (width === 1440) {
                    const filename = [language, theme, density, variant].join(
                      "-",
                    );
                    await page.mouse.move(0, 0);
                    await layout.screenshot({
                      path: resolve(artifacts, filename + ".png"),
                      scale: "css",
                      animations: "disabled",
                    });
                  }
                  const before = await count(page);
                  if (variant === "drawer-loading") {
                    await layout.getByRole("status").waitFor();
                    assert.ok(
                      await layout
                        .getByRole("button", { name: text.close })
                        .isDisabled(),
                    );
                    assert.ok(
                      await layout
                        .getByRole("button", { name: text.cancel })
                        .isDisabled(),
                    );
                    assert.ok(
                      await layout
                        .getByRole("button", { name: text.loading })
                        .isDisabled(),
                    );
                    await page.keyboard.press("Escape");
                    await page.mouse.click(2, 2);
                    assert.equal(await surface.count(), 1);
                    assert.equal(await count(page), before);
                    await event(page, "fixture-fail");
                    await surface.getByRole("alert").waitFor();
                    await surface
                      .getByRole("button", { name: text.close })
                      .click();
                  } else if (
                    variant === "drawer-edit" ||
                    variant === "drawer-error"
                  ) {
                    if (variant === "drawer-edit") {
                      assert.equal(
                        await layout
                          .locator("textarea")
                          .getAttribute("maxlength"),
                        "500",
                      );
                      await layout
                        .getByRole("textbox", { name: text.advancedComment })
                        .fill("QA");
                    } else await layout.getByRole("alert").waitFor();
                    await layout
                      .getByRole("button", {
                        name:
                          variant === "drawer-edit" ? text.save : text.retry,
                      })
                      .click();
                    await surface.getByRole("status").waitFor();
                    assert.equal(await count(page), before + 1);
                    await page.keyboard.press("Escape");
                    assert.equal(await surface.count(), 1);
                    await event(page, "fixture-complete");
                  } else if (variant === "sheet-form") {
                    await layout
                      .getByRole("button", { name: text.save })
                      .click();
                    assert.ok(
                      await layout.getByRole("spinbutton").isDisabled(),
                    );
                    assert.ok(
                      await layout
                        .getByRole("button", { name: text.close })
                        .isDisabled(),
                    );
                    await page.keyboard.press("Escape");
                    assert.equal(await surface.count(), 1);
                    assert.equal(await count(page), before + 1);
                    await event(page, "fixture-complete");
                  } else if (variant === "popover-info") {
                    await page.keyboard.press("Escape");
                    assert.equal(await count(page), before);
                  } else {
                    const label =
                      variant === "drawer-details"
                        ? text.save
                        : variant === "sheet-details"
                          ? text.acknowledge
                          : variant === "sheet-actions"
                            ? text.advancedEdit
                            : variant === "popover-actions"
                              ? text.advancedCopy
                              : text.advancedApply;
                    if (variant === "popover-filter")
                      await layout
                        .getByRole("combobox")
                        .selectOption("reinforcement");
                    await layout.getByRole("button", { name: label }).click();
                    assert.equal(await count(page), before + 1);
                  }
                  await surface.waitFor({ state: "hidden" });
                  assert.equal(await locked(page), "");
                  assert.ok(
                    await trigger.evaluate(
                      (element) => element === document.activeElement,
                    ),
                  );
                }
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

test("Popover collision, outside click and anchor removal", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 320 } });
  const errors = errorsOn(page);
  try {
    await load(page, "ru", "light", "mobile");
    const trigger = page.getByTestId("open-popover-info");
    await trigger.evaluate((element) => {
      Object.assign(element.style, {
        position: "fixed",
        right: "16px",
        bottom: "16px",
      });
    });
    const popover = page.locator("[popover]:popover-open");
    await trigger.click();
    await popover.waitFor();
    const panel = await popover.boundingBox();
    const anchor = await trigger.boundingBox();
    assert.ok(panel && anchor);
    assert.ok(panel.y + panel.height <= anchor.y);
    assert.ok(panel.x >= 15 && panel.x + panel.width <= 375);
    await page.setViewportSize({ width: 320, height: 320 });
    await page.waitForFunction(() => {
      const r = document
        .querySelector("[popover]:popover-open")
        ?.getBoundingClientRect();
      return r && r.left >= 15 && r.right <= innerWidth - 15;
    });
    assert.equal(await locked(page), "");
    await page.mouse.click(2, 2);
    await popover.waitFor({ state: "hidden" });
    await trigger.click();
    await popover.waitFor();
    await event(page, "fixture-remove-anchor");
    await popover.waitFor({ state: "hidden" });
    assert.equal(await locked(page), "");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("Popover nested in Drawer: upper-layer Escape and ancestor cleanup", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = errorsOn(page);
  try {
    await load(page, "ky", "dark", "mobile", true);
    const modal = page.locator("dialog[open]");
    const popover = page.locator("[popover]:popover-open");
    await page.getByTestId("open-drawer-details").click();
    await modal.waitFor();
    const trigger = page.getByTestId("nested-trigger");
    await trigger.click();
    await popover.waitFor();
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press("Tab");
      assert.ok(
        await modal.evaluate((element) =>
          element.contains(document.activeElement),
        ),
      );
    }
    await trigger.focus();
    await page.keyboard.press("Escape");
    await popover.waitFor({ state: "hidden" });
    assert.equal(await modal.count(), 1);
    assert.equal(await locked(page), "hidden");
    assert.ok(
      await trigger.evaluate((element) => element === document.activeElement),
    );
    await trigger.click();
    await popover.waitFor();
    await event(page, "fixture-complete");
    await modal.waitFor({ state: "hidden" });
    await page.waitForFunction(
      () => !document.querySelector("[popover]:popover-open"),
    );
    assert.equal(await locked(page), "");
    const outerTrigger = page.getByTestId("open-drawer-details");
    assert.ok(
      await outerTrigger.evaluate(
        (element) => element === document.activeElement,
      ),
    );
    await outerTrigger.click();
    await modal.waitFor();
    assert.equal(await popover.count(), 0);
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});
