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
const fixture = "/src/overlay-chrome.fixture.tsx";
const route = "/overlay-chrome";
const catalogs = { ru, ky };
const densities = ["desktop", "mobile"];
const states = ["default", "loading", "destructive", "single"];
const artifacts = resolve(
  process.env.BC_OVERLAY_CHROME_ARTIFACTS ??
    ".foundation-cache/dev-02-4-chrome",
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
        name: "overlay-chrome-fixture",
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
              const props = { language };
              const markup = renderToString(createElement(Fixture, props));
              const html =
                '<!doctype html><html lang="' +
                language +
                '-KG" data-theme="' +
                theme +
                '"><head><title>Overlay chrome</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><style>html,body{margin:0}</style></head><body><div id="root">' +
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

async function geometry(locator) {
  return locator.evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return { width, height };
  });
}

async function captureExact(locator, name, width, height) {
  const png = await locator.screenshot({
    path: resolve(artifacts, name),
    scale: "css",
    animations: "disabled",
  });
  assert.deepEqual(
    [png.readUInt32BE(16), png.readUInt32BE(20)],
    [width, height],
    name + ": screenshot dimensions",
  );
}

async function readEvents(page) {
  const text = await page.getByTestId("chrome-events").textContent();
  return JSON.parse(text);
}

test("localized overlay chrome: source geometry, interaction and accessibility", async (t) => {
  for (const language of ["ru", "ky"]) {
    for (const theme of ["light", "dark"]) {
      for (const width of [1440, 320]) {
        await t.test(language + "/" + theme + "/" + width, async () => {
          const page = await browser.newPage({
            viewport: { width, height: 900 },
            reducedMotion: "reduce",
          });
          const errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          page.on("console", (message) => {
            if (["warning", "error"].includes(message.type()))
              errors.push(message.text());
          });
          try {
            const response = await page.goto(
              origin + route + "?lang=" + language + "&theme=" + theme,
            );
            assert.ok(response?.ok());
            const text = catalogs[language].overlay;
            await page.evaluate(() => document.fonts.ready);
            for (const density of densities) {
              const mobile = density === "mobile";
              const normal = page.getByTestId(density + "-header-default");
              const noClose = page.getByTestId(density + "-header-no-close");
              const close = normal.getByRole("button", { name: text.close });
              assert.equal(await noClose.getByRole("button").count(), 0);
              assert.equal(
                await normal.getByRole("heading").textContent(),
                text.title,
              );
              assert.equal(
                await normal.locator("p").textContent(),
                text.description,
              );
              const buttonSize = mobile ? 48 : 40;
              assert.deepEqual(await geometry(close), {
                width: buttonSize,
                height: buttonSize,
              });
              const title = normal.getByRole("heading");
              const typography = await title.evaluate((node) => {
                const style = getComputedStyle(node);
                return [style.fontSize, style.lineHeight, style.fontWeight];
              });
              assert.deepEqual(typography, ["20px", "28px", "600"]);
              if (width === 1440) {
                assert.equal((await geometry(normal)).height, 48);
                assert.equal((await geometry(noClose)).height, 48);
              }
              if (width === 1440) {
                await page.mouse.move(0, 0);
                await page.evaluate(() => {
                  if (document.activeElement instanceof HTMLElement)
                    document.activeElement.blur();
                });
                const prefix = language + "-" + theme + "-" + density + "-";
                for (const variant of ["default", "no-close"]) {
                  const name = density + "-header-" + variant;
                  await captureExact(
                    page.getByTestId(name),
                    prefix + "header-" + variant + ".png",
                    mobile ? 326 : 448,
                    48,
                  );
                }
                for (const state of states) {
                  await captureExact(
                    page.getByTestId(density + "-footer-" + state),
                    prefix + "footer-" + state + ".png",
                    mobile ? 326 : 448,
                    mobile && state !== "single" ? 104 : buttonSize,
                  );
                }
              }
              await close.click();
              await page.waitForFunction(
                (entry) =>
                  document
                    .querySelector('[data-testid="chrome-events"]')
                    .textContent.includes(entry),
                density + ":close",
              );
              for (const state of states) {
                const row = page.getByTestId(density + "-footer-" + state);
                const buttons = row.getByRole("button");
                const count = state === "single" ? 1 : 2;
                assert.equal(await buttons.count(), count);
                const primary = buttons.last();
                const label =
                  state === "loading"
                    ? text.loading
                    : state === "destructive"
                      ? text.remove
                      : state === "single"
                        ? text.acknowledge
                        : text.save;
                assert.equal(await primary.textContent(), label);
                assert.equal(await primary.isDisabled(), state === "loading");
                assert.equal(
                  await primary.getAttribute("data-variant"),
                  state === "destructive" ? "destructive" : "primary",
                );
                if (state === "loading") {
                  assert.equal(await primary.getAttribute("aria-busy"), "true");
                  assert.equal(await primary.locator("svg").count(), 1);
                }
                if (count === 2) {
                  const secondary = buttons.first();
                  assert.equal(await secondary.textContent(), text.cancel);
                  assert.equal(await secondary.isDisabled(), false);
                  if (mobile) {
                    const first = await secondary.boundingBox();
                    const last = await primary.boundingBox();
                    assert.ok(first && last);
                    assert.ok(
                      Math.abs(last.y - first.y - first.height - 8) <= 1,
                    );
                    assert.equal(first.width, last.width);
                  }
                }
                if (width === 1440) {
                  const expected = mobile && count === 2 ? 104 : buttonSize;
                  assert.equal((await geometry(row)).height, expected);
                }
                if (state === "loading") {
                  const before = await readEvents(page);
                  await primary.evaluate((node) => node.click());
                  assert.deepEqual(await readEvents(page), before);
                } else {
                  await primary.click();
                  const events = await readEvents(page);
                  assert.ok(
                    events.includes(density + ":" + state + ":primary"),
                  );
                }
              }
            }
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            );
            await page.addScriptTag({ path: axePath });
            const violations = await page.evaluate(async () => {
              const result = await window.axe.run(document, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              });
              return result.violations.map((item) => item.id);
            });
            assert.deepEqual(violations, []);
            assert.deepEqual(errors, []);
          } finally {
            await page.close();
          }
        });
      }
    }
  }
});
