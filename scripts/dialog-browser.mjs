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
const fixture = "/src/dialog.fixture.tsx";
const route = "/dialog-fixture";
const catalogs = { ru, ky };
const densities = ["desktop", "mobile"];
const states = ["form", "details", "loading", "error"];
const artifacts = resolve(
  process.env.BC_DIALOG_ARTIFACTS ?? ".foundation-cache/dev-02-4-dialog",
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
        name: "dialog-fixture",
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
                '"><head><title>Dialog fixture</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><style>html,body{margin:0}</style></head><body><div id="root">' +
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

test(
  "Dialog controlled states and responsive layout",
  {
    timeout: 180000,
  },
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
                  const node = document.querySelector(
                    '[data-testid="fixture-ready"]',
                  );
                  return node?.textContent === "true";
                });
                await page.evaluate(() => document.fonts.ready);
                await page.addScriptTag({ path: axePath });
                const text = catalogs[language].overlay;
                const modal = page.getByRole("dialog");
                const layout = page.locator("[data-dialog-state]");
                for (const state of states) {
                  const trigger = page.getByTestId("open-" + state);
                  await trigger.click();
                  await modal.waitFor();
                  const title =
                    state === "details" ? text.title : text.dialogNew;
                  assert.equal(
                    await modal.getByRole("heading").textContent(),
                    title,
                  );
                  assert.equal(
                    await layout.getAttribute("data-dialog-state"),
                    state,
                  );
                  const box = await layout.boundingBox();
                  assert.ok(box);
                  const sourceWidth = density === "desktop" ? 480 : 358;
                  assert.equal(box.width, Math.min(sourceWidth, width - 32));
                  assert.ok(box.x >= 0 && box.x + box.width <= width);
                  assert.ok(
                    await page.evaluate(() => {
                      return document.documentElement.scrollWidth <= innerWidth;
                    }),
                  );
                  if (state !== "details") {
                    for (const role of ["textbox", "combobox"]) {
                      const field = await modal.getByRole(role).boundingBox();
                      assert.ok(field);
                      // Field border is outside the native input/select.
                      assert.equal(field.width, box.width - 34);
                    }
                  }
                  assert.deepEqual(await axeViolations(page), []);
                  if (width === 1440) {
                    const filename = [language, theme, density, state].join(
                      "-",
                    );
                    await page.mouse.move(0, 0);
                    await page.evaluate(() => {
                      if (document.activeElement instanceof HTMLElement)
                        document.activeElement.blur();
                    });
                    await layout.screenshot({
                      path: resolve(artifacts, filename + ".png"),
                      scale: "css",
                      animations: "disabled",
                    });
                  }

                  if (state === "loading") {
                    const before = await count(page);
                    assert.ok(await modal.getByRole("textbox").isDisabled());
                    assert.ok(await modal.getByRole("combobox").isDisabled());
                    assert.ok(
                      await modal
                        .getByRole("button", { name: text.loading })
                        .isDisabled(),
                    );
                    assert.ok(
                      await modal
                        .getByRole("button", { name: text.cancel })
                        .isDisabled(),
                    );
                    const close = modal.getByRole("button", {
                      name: text.close,
                    });
                    assert.ok(await close.isDisabled());
                    await layout.focus();
                    await page.keyboard.press("Escape");
                    await page.mouse.click(2, 2);
                    assert.equal(await modal.count(), 1);
                    await modal
                      .getByRole("button", { name: text.loading })
                      .evaluate((node) => node.click());
                    assert.equal(await count(page), before);
                    await page.evaluate(() =>
                      document.dispatchEvent(new Event("fixture-complete")),
                    );
                  } else if (state === "error") {
                    assert.equal(await modal.getByRole("alert").count(), 1);
                    assert.equal(
                      await modal
                        .getByRole("textbox")
                        .getAttribute("aria-invalid"),
                      "true",
                    );
                    const before = await count(page);
                    await modal
                      .getByRole("button", { name: text.save })
                      .click();
                    assert.equal(await count(page), before + 1);
                    await page.evaluate(() =>
                      document.dispatchEvent(new Event("fixture-complete")),
                    );
                  } else if (state === "form") {
                    const input = modal.getByRole("textbox", {
                      name: text.objectName,
                    });
                    await input.fill("QA");
                    const before = await count(page);
                    await modal
                      .getByRole("button", { name: text.save })
                      .click();
                    assert.equal(await count(page), before + 1);
                    assert.equal(
                      await layout.getAttribute("data-dialog-state"),
                      "loading",
                    );
                    await page.evaluate(() =>
                      document.dispatchEvent(new Event("fixture-fail")),
                    );
                    await modal.getByRole("alert").waitFor();
                    assert.equal(await input.inputValue(), "QA");
                    await modal
                      .getByRole("button", { name: text.cancel })
                      .click();
                  } else {
                    assert.equal(await modal.getByRole("textbox").count(), 0);
                    await modal
                      .getByRole("button", { name: text.close })
                      .click();
                  }
                  await modal.waitFor({ state: "hidden" });
                  assert.equal(
                    await page.evaluate(() =>
                      document.activeElement?.getAttribute("data-testid"),
                    ),
                    "open-" + state,
                  );
                  assert.equal(
                    await page.evaluate(
                      () => document.documentElement.style.overflowY,
                    ),
                    "",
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
