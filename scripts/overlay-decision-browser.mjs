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
const fixture = "/src/overlay-decision.fixture.tsx";
const route = "/decision-fixture";
const catalogs = { ru, ky };
const densities = ["desktop", "mobile"];
const variants = [
  "approve",
  "reject",
  "info",
  "warning",
  "destructive",
  "error",
];
const artifacts = resolve(
  process.env.BC_DECISION_ARTIFACTS ?? ".foundation-cache/dev-02-4-decision",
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
        name: "decision-fixture",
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

const keys = {
  approve: ["approveTitle", "approveAction"],
  reject: ["rejectTitle", "rejectAction"],
  info: ["infoTitle", "acknowledge"],
  warning: ["warningTitle", "acknowledge"],
  destructive: ["destructiveTitle", "remove"],
  error: ["alertErrorTitle", "retry"],
};

test(
  "Confirmation and Alert Dialog controlled lifecycle",
  { timeout: 240000 },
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
                for (const variant of variants) {
                  const confirmation =
                    variant === "approve" || variant === "reject";
                  const dual = confirmation || variant === "destructive";
                  const [titleKey, actionKey] = keys[variant];
                  const trigger = page.getByTestId("open-" + variant);
                  const modal = page.getByRole(
                    confirmation ? "dialog" : "alertdialog",
                    { name: text[titleKey] },
                  );
                  const layout = page.locator(
                    "[data-decision-variant=" + variant + "]",
                  );
                  const action = modal.getByRole("button", {
                    name: text[actionKey],
                  });
                  const safe = dual
                    ? modal.getByRole("button", { name: text.cancel })
                    : action;
                  await trigger.click();
                  await modal.waitFor();
                  assert.ok(
                    await safe.evaluate(
                      (node) => node === document.activeElement,
                    ),
                  );
                  assert.ok(await modal.getAttribute("aria-describedby"));
                  if (confirmation) {
                    assert.ok(
                      await modal
                        .getByRole("button", { name: text.close })
                        .isEnabled(),
                    );
                  }
                  if (variant === "reject") {
                    assert.equal(await modal.locator("textarea").count(), 1);
                    assert.equal(
                      await modal.locator("textarea").getAttribute("maxlength"),
                      "500",
                    );
                  }
                  const box = await layout.boundingBox();
                  assert.ok(box);
                  const sourceWidth =
                    density === "mobile" ? 358 : confirmation ? 480 : 440;
                  assert.equal(box.width, Math.min(sourceWidth, width - 32));
                  assert.ok(box.x >= 0 && box.x + box.width <= width);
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
                  const before = await count(page);
                  if (variant === "reject") {
                    await action.click();
                    assert.equal(await count(page), before);
                    const input = modal.getByRole("textbox", {
                      name: text.reason,
                    });
                    await input.fill("QA");
                  }
                  await page.mouse.click(2, 2);
                  assert.equal(await modal.count(), 1);
                  assert.equal(await count(page), before);
                  await action.click();
                  assert.equal(await count(page), before + 1);
                  assert.equal(
                    await layout.getAttribute("data-decision-status"),
                    "pending",
                  );
                  const pending = modal.getByRole("button", {
                    name: text.loading,
                  });
                  assert.ok(await pending.isDisabled());
                  if (dual)
                    assert.ok(
                      await modal
                        .getByRole("button", { name: text.cancel })
                        .isDisabled(),
                    );
                  if (confirmation)
                    assert.ok(
                      await modal
                        .getByRole("button", { name: text.close })
                        .isDisabled(),
                    );
                  if (variant === "reject")
                    assert.ok(await modal.getByRole("textbox").isDisabled());
                  await page.keyboard.press("Escape");
                  await page.mouse.click(2, 2);
                  await pending.evaluate((node) => node.click());
                  assert.equal(await modal.count(), 1);
                  assert.equal(await count(page), before + 1);
                  await page.evaluate(() =>
                    document.dispatchEvent(new Event("fixture-fail")),
                  );
                  await modal.getByRole("alert").waitFor();
                  assert.equal(
                    await layout.getAttribute("data-decision-status"),
                    "error",
                  );
                  if (variant === "reject")
                    assert.equal(
                      await modal.getByRole("textbox").inputValue(),
                      "QA",
                    );
                  await action.click();
                  assert.equal(await count(page), before + 2);
                  await page.evaluate(() =>
                    document.dispatchEvent(new Event("fixture-complete")),
                  );
                  await modal.waitFor({ state: "hidden" });
                  assert.ok(
                    await trigger.evaluate(
                      (node) => node === document.activeElement,
                    ),
                  );
                  assert.equal(
                    await page.evaluate(
                      () => document.documentElement.style.overflowY,
                    ),
                    "",
                  );
                  await trigger.click();
                  await modal.waitFor();
                  if (dual)
                    await modal
                      .getByRole("button", { name: text.cancel })
                      .click();
                  else await page.keyboard.press("Escape");
                  await modal.waitFor({ state: "hidden" });
                  assert.equal(await count(page), before + 2);
                  assert.ok(
                    await trigger.evaluate(
                      (node) => node === document.activeElement,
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
