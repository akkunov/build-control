import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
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
const fixturePath = "/src/overlay-foundation.fixture.tsx";
const route = "/overlay-foundation-ssr";
const catalogs = { ru, ky };
let browser;
let server;
let origin;

before(async () => {
  const { createServer } = await import(
    pathToFileURL(require.resolve("vite")).href
  );
  const { createElement, StrictMode } = require("react");
  const { renderToString } = require("react-dom/server");
  const port = await freeLoopbackPort();
  origin = "http://127.0.0.1:" + port;
  server = await createServer({
    root: stories,
    configFile: false,
    server: { host: "127.0.0.1", port, strictPort: true },
    plugins: [
      {
        name: "overlay-foundation-ssr",
        configureServer(instance) {
          instance.middlewares.use(route, async (request, response, next) => {
            try {
              const url = new URL(request.url, origin);
              const language =
                url.searchParams.get("lang") === "ky" ? "ky" : "ru";
              const theme =
                url.searchParams.get("theme") === "dark" ? "dark" : "light";
              const requestedPlacement = url.searchParams.get("placement");
              const placement =
                requestedPlacement === "end" || requestedPlacement === "bottom"
                  ? requestedPlacement
                  : "center";
              const props = {
                language,
                initialOpen: url.searchParams.get("initial") === "1",
                placement,
              };
              const { default: Fixture } =
                await instance.ssrLoadModule(fixturePath);
              const element = createElement(
                StrictMode,
                null,
                createElement(Fixture, props),
              );
              const markup = renderToString(element);
              const script =
                'import {createElement,StrictMode} from "react";' +
                'import {hydrateRoot} from "react-dom/client";' +
                'import Fixture from "' +
                fixturePath +
                '";hydrateRoot(document.getElementById("root"),' +
                "createElement(StrictMode,null,createElement(Fixture," +
                JSON.stringify(props) +
                ")));";
              const html =
                '<!doctype html><html lang="' +
                language +
                '-KG" data-theme="' +
                theme +
                '"><head><title>Overlay Foundation</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><style>html,body{margin:0}</style></head><body><div id="root">' +
                markup +
                '</div><script type="module">' +
                script +
                "</script></body></html>";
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

async function loadFixture(
  page,
  language,
  theme,
  initial = false,
  placement = "center",
) {
  const response = await page.goto(
    origin +
      route +
      "?lang=" +
      language +
      "&theme=" +
      theme +
      "&initial=" +
      Number(initial) +
      "&placement=" +
      placement,
  );
  assert.ok(response?.ok());
  const markup = await response.text();
  assert.match(markup, /<dialog\b/);
  assert.doesNotMatch(markup, /<dialog\b[^>]*\sopen(?:=|\s|>)/);
  await page.waitForFunction(() => {
    const value = document.querySelector(
      '[data-testid="effects"]',
    )?.textContent;
    return Number(value) >= 2;
  });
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

const active = (page) =>
  page.evaluate(() => document.activeElement?.getAttribute("data-testid"));
const overflow = (page) =>
  page.evaluate(() => document.documentElement.style.overflowY);

async function requests(page) {
  const text = await page.getByTestId("requests").textContent();
  return JSON.parse(text);
}

async function probePixel(page) {
  const png = await page.screenshot({
    clip: { x: 2, y: 2, width: 1, height: 1 },
    scale: "css",
  });
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = "data:image/png;base64," + base64;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  }, png.toString("base64"));
}

async function backdropPixel(dialog) {
  return dialog.evaluate((element) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    context.fillStyle = getComputedStyle(element, "::backdrop").backgroundColor;
    context.fillRect(0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  });
}

test(
  "React StrictMode, hydration, focus, host and scrim in 20 combinations",
  { timeout: 180000 },
  async (t) => {
    for (const language of ["ru", "ky"]) {
      for (const theme of ["light", "dark"]) {
        for (const width of [320, 390, 768, 1024, 1440]) {
          await t.test(language + "/" + theme + "/" + width, async () => {
            const page = await browser.newPage({
              viewport: { width, height: 844 },
              reducedMotion: "reduce",
            });
            const errors = errorsOn(page);
            try {
              await loadFixture(page, language, theme);
              const text = catalogs[language].dataDisplay;
              const outer = page.getByRole("dialog", { name: text.table });
              const inner = page.getByRole("dialog", { name: text.filters });
              await page.evaluate(() => {
                const probe = document.createElement("div");
                probe.setAttribute("aria-hidden", "true");
                Object.assign(probe.style, {
                  position: "fixed",
                  inset: "0 auto auto 0",
                  width: "8px",
                  height: "8px",
                  background: "white",
                  pointerEvents: "none",
                });
                document.body.append(probe);
              });
              const baseline = await probePixel(page);
              assert.deepEqual(baseline, [255, 255, 255, 255]);
              await page.getByTestId("trigger").click();
              await outer.waitFor();
              assert.equal(await active(page), "host");
              assert.equal(await overflow(page), "hidden");
              const rgba = await backdropPixel(outer);
              assert.equal(rgba[3], 143);
              const dimmed = await probePixel(page);
              const expected = [15, 23, 36].map((value) =>
                Math.round(value * 0.56 + 255 * 0.44),
              );
              for (let channel = 0; channel < 3; channel += 1) {
                assert.ok(Math.abs(dimmed[channel] - expected[channel]) <= 2);
              }
              const fits = await outer.evaluate((element) => {
                const rect = element.getBoundingClientRect();
                return (
                  rect.left >= 0 &&
                  rect.right <= innerWidth &&
                  rect.top >= 0 &&
                  rect.bottom <= innerHeight &&
                  document.documentElement.scrollWidth <= innerWidth
                );
              });
              assert.ok(fits);
              await page.keyboard.press("Escape");
              assert.equal(await outer.count(), 1);
              assert.deepEqual(await requests(page), ["outer:escape"]);

              await page.getByTestId("host").click();
              await inner.waitFor();
              assert.equal(await page.locator("dialog[open]").count(), 2);
              await page.keyboard.press("Escape");
              await inner.waitFor({ state: "hidden" });
              assert.equal(await active(page), "host");
              assert.equal(await overflow(page), "hidden");
              assert.equal(await page.locator("dialog[open]").count(), 1);

              await page.getByTestId("scrim").click();
              assert.equal((await backdropPixel(outer))[3], 0);
              assert.deepEqual(await probePixel(page), baseline);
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
              await page.getByTestId("allow").click();
              await page.keyboard.press("Escape");
              await outer.waitFor({ state: "hidden" });
              assert.equal(await active(page), "trigger");
              assert.equal(await overflow(page), "");
              assert.deepEqual(await requests(page), [
                "outer:escape",
                "inner:escape",
                "outer:escape",
              ]);
              assert.deepEqual(errors, []);
            } finally {
              await page.close();
            }
          });
        }
      }
    }
  },
);

test("initial nested SSR, ancestor close and React unmount cleanup", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = errorsOn(page);
  try {
    await loadFixture(page, "ru", "light", true);
    await page.locator("dialog[open]").nth(1).waitFor();
    assert.equal(await page.locator("dialog[open]").count(), 2);
    assert.deepEqual(await requests(page), []);
    await page.getByTestId("close-parent").click();
    await page.locator("dialog[open]").first().waitFor({ state: "hidden" });
    assert.equal(await overflow(page), "");
    assert.equal(await active(page), "trigger");
    assert.deepEqual(await requests(page), ["inner:programmatic"]);
    await page.getByTestId("trigger").click();
    await page.locator("dialog[open]").waitFor();
    assert.equal(await page.locator("dialog[open]").count(), 1);
    await page.getByTestId("unmount").click();
    await page.locator("dialog").first().waitFor({ state: "detached" });
    assert.equal(await overflow(page), "");
    assert.equal(await active(page), "trigger");
    await page.getByTestId("trigger").click();
    await page.locator("dialog[open]").waitFor();
    await page.getByTestId("close").click();
    await page.locator("dialog[open]").first().waitFor({ state: "hidden" });
    assert.equal(await overflow(page), "");
    assert.equal(await active(page), "trigger");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("Edge modal placement preserves bounds and lifecycle", async (t) => {
  for (const placement of ["end", "bottom"]) {
    for (const [width, height] of [
      [320, 320],
      [390, 844],
      [1440, 844],
    ]) {
      await t.test(placement + "/" + width + "/" + height, async () => {
        const page = await browser.newPage({ viewport: { width, height } });
        const errors = errorsOn(page);
        try {
          await loadFixture(page, "ru", "light", false, placement);
          const outer = page.getByRole("dialog", {
            name: catalogs.ru.dataDisplay.table,
          });
          await page.getByTestId("trigger").click();
          await outer.waitFor();
          const box = await outer.boundingBox();
          assert.ok(box);
          assert.ok(box.x >= 15 && box.y >= 15);
          assert.ok(box.x + box.width <= width - 15);
          assert.ok(box.y + box.height <= height - 15);
          if (placement === "end") {
            assert.ok(Math.abs(width - box.x - box.width - 16) <= 1);
            assert.ok(Math.abs(box.y - 16) <= 1);
          } else {
            assert.ok(Math.abs(height - box.y - box.height - 16) <= 1);
            assert.ok(Math.abs(width - 2 * box.x - box.width) <= 1);
          }
          assert.equal(await active(page), "host");
          assert.equal(await overflow(page), "hidden");
          await page.mouse.click(2, 2);
          await outer.waitFor({ state: "hidden" });
          assert.equal(await active(page), "trigger");
          assert.equal(await overflow(page), "");
          assert.deepEqual(await requests(page), ["outer:outside"]);
          assert.deepEqual(errors, []);
        } finally {
          await page.close();
        }
      });
    }
  }
});

const backdropArtifacts = resolve(
  process.env.BC_BACKDROP_ARTIFACTS ?? ".foundation-cache/dev-02-4-backdrop",
);

// Calibration-only screenshot style: suppress surrounding canvas and content,
// not the native ::backdrop rule. Normal runtime evidence is captured first.
const isolateBackdrop = `
  html, body, #root, main { background: transparent !important; }
  main > :not(dialog), #backdrop-probe, dialog[open] > * {
    opacity: 0 !important;
  }
  dialog[open] { outline: none !important; box-shadow: none !important; }
`;

async function assertBackdropRaster(page, png, width, height, scrim) {
  const result = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = "data:image/png;base64," + base64;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixel = Array.from(data.slice(0, 4));
    let nonuniform = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (
        data[i] !== pixel[0] ||
        data[i + 1] !== pixel[1] ||
        data[i + 2] !== pixel[2] ||
        data[i + 3] !== pixel[3]
      ) {
        nonuniform += 1;
      }
    }
    return { width: canvas.width, height: canvas.height, pixel, nonuniform };
  }, png.toString("base64"));
  assert.equal(result.width, width);
  assert.equal(result.height, height);
  assert.equal(result.nonuniform, 0);
  if (scrim === "transparent") {
    assert.deepEqual(result.pixel, [0, 0, 0, 0]);
  } else {
    assert.equal(result.pixel[3], 143);
    for (const [channel, expected] of [15, 23, 36].entries()) {
      assert.ok(Math.abs(result.pixel[channel] - expected) <= 1);
    }
  }
  return result.pixel;
}

test(
  "Backdrop source viewport calibration and transparent input blocking",
  { timeout: 180000 },
  async (t) => {
    await mkdir(backdropArtifacts, { recursive: true });
    for (const language of ["ru", "ky"]) {
      for (const theme of ["light", "dark"]) {
        for (const [density, width, height] of [
          ["desktop", 1440, 960],
          ["mobile", 390, 844],
        ]) {
          for (const scrim of ["dimmed", "transparent"]) {
            const name = [language, theme, density, scrim].join("-");
            await t.test(name, async (subtest) => {
              const page = await browser.newPage({
                viewport: { width, height },
                reducedMotion: "reduce",
              });
              const errors = errorsOn(page);
              try {
                await loadFixture(page, language, theme);
                await page.evaluate(() => {
                  const probe = document.createElement("div");
                  probe.id = "backdrop-probe";
                  probe.setAttribute("aria-hidden", "true");
                  probe.dataset.hits = "0";
                  Object.assign(probe.style, {
                    position: "fixed",
                    inset: "0 auto auto 0",
                    width: "8px",
                    height: "8px",
                    background: "white",
                  });
                  probe.addEventListener("pointerdown", () => {
                    probe.dataset.hits = String(Number(probe.dataset.hits) + 1);
                  });
                  document.body.append(probe);
                });
                assert.deepEqual(await probePixel(page), [255, 255, 255, 255]);
                const outer = page.getByRole("dialog", {
                  name: catalogs[language].dataDisplay.table,
                });
                await page.getByTestId("trigger").click();
                await outer.waitFor();
                if (scrim === "transparent") {
                  await page.getByTestId("scrim").click();
                }
                assert.equal(await overflow(page), "hidden");
                const rgba = await backdropPixel(outer);
                assert.equal(rgba[3], scrim === "dimmed" ? 143 : 0);
                const composite = await probePixel(page);
                if (scrim === "transparent") {
                  assert.deepEqual(composite, [255, 255, 255, 255]);
                } else {
                  const expected = [15, 23, 36].map((value) =>
                    Math.round(value * 0.56 + 255 * 0.44),
                  );
                  for (let channel = 0; channel < 3; channel += 1) {
                    assert.ok(
                      Math.abs(composite[channel] - expected[channel]) <= 2,
                    );
                  }
                }
                await page.mouse.move(0, height - 1);
                await page.screenshot({
                  path: resolve(backdropArtifacts, "runtime-" + name + ".png"),
                  scale: "css",
                  animations: "disabled",
                });
                if (language === "ky") {
                  const png = await page.screenshot({
                    path: resolve(backdropArtifacts, "raw-" + name + ".png"),
                    omitBackground: true,
                    scale: "css",
                    animations: "disabled",
                    style: isolateBackdrop,
                  });
                  const pixel = await assertBackdropRaster(
                    page,
                    png,
                    width,
                    height,
                    scrim,
                  );
                  subtest.diagnostic("raw RGBA: " + pixel.join(","));
                }
                await page.mouse.click(2, 2);
                await outer.waitFor({ state: "hidden" });
                assert.equal(
                  await page
                    .locator("#backdrop-probe")
                    .getAttribute("data-hits"),
                  "0",
                );
                assert.deepEqual(await requests(page), ["outer:outside"]);
                assert.equal(await active(page), "trigger");
                assert.equal(await overflow(page), "");
                assert.deepEqual(await probePixel(page), [255, 255, 255, 255]);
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
