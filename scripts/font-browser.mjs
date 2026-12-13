import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { freeLoopbackPort, startServer } from "./process.mjs";

const web = fileURLToPath(new URL("../apps/web/", import.meta.url));
const stories = fileURLToPath(new URL("../apps/storybook/", import.meta.url));
const manifest = JSON.parse(
  await readFile(
    new URL("../packages/design-tokens/fonts/manifest.json", import.meta.url),
    "utf8",
  ),
);
const notice = await readFile(
  new URL("../packages/design-tokens/fonts/LICENSE.txt", import.meta.url),
);
const specimen =
  "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ ӨҮҢ абвгдеёжзийклмнопрстуфхцчшщъыьэюя өүң 0123456789 №%±−×÷≤≥«»…–—";
const requestFor = (directory) =>
  createRequire(resolve(directory, "package.json"));

async function verifyFonts(
  browser,
  base,
  path,
  language,
  selectorByWeight,
  noticePath,
) {
  const page = await browser.newPage({ locale: language + "-KG" });
  try {
    const fontResponses = [];
    const fonts = [];
    const externalFonts = [];
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (event) => {
      if (["error", "warning"].includes(event.type()))
        errors.push(event.text());
    });
    page.on("response", (response) => {
      if (response.request().resourceType() === "font")
        fontResponses.push(response);
    });
    await page.route("**/*", (route) => {
      const request = route.request();
      const local = new URL(request.url()).origin === base;
      if (request.resourceType() === "font") {
        if (local) fonts.push(request.url());
        else externalFonts.push(request.url());
      }
      return local ? route.continue() : route.abort();
    });

    await page.goto(base + path);
    await page.locator("main h1").waitFor();
    assert.equal(
      await page.locator("html").getAttribute("lang"),
      language + "-KG",
    );
    await page.evaluate(() => document.fonts.ready);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument");

    for (const [weight, selector] of Object.entries(selectorByWeight)) {
      const node = page.locator(selector).first();
      // The web proof uses both the normal localized UI and the same specimen
      // at the actual cascade weight. No font-family is set by the test.
      const before = (await node.innerText()).trim();
      assert.ok(before);
      const readPlatformFonts = async () => {
        const { nodeId } = await cdp.send("DOM.querySelector", {
          nodeId: root.nodeId,
          selector,
        });
        assert.ok(nodeId);
        const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", {
          nodeId,
        });
        assert.ok(fonts.length > 0);
        assert.ok(
          fonts.every(
            (font) => font.isCustomFont && font.familyName === "Inter Variable",
          ),
          JSON.stringify(fonts),
        );
      };
      await readPlatformFonts();
      const css = await node.evaluate((element, sample) => {
        const style = getComputedStyle(element);
        const values = {
          weight: style.fontWeight,
          optical: style.fontOpticalSizing,
        };
        element.textContent = sample;
        return values;
      }, specimen);
      assert.deepEqual(css, { weight, optical: "none" });
      await page.evaluate(() => document.fonts.ready);
      await readPlatformFonts();
      await node.evaluate((element, text) => {
        element.textContent = text;
      }, before);
    }

    assert.equal(fonts.length, 1, "Exactly one font request per page");
    assert.deepEqual(externalFonts, []);
    assert.equal(fontResponses.length, 1);
    assert.equal(fontResponses[0].status(), 200);
    assert.match(fontResponses[0].url(), /\.woff2$/);
    assert.equal(
      createHash("sha256")
        .update(await fontResponses[0].body())
        .digest("hex"),
      manifest.font.sha256,
    );
    assert.match(
      await fontResponses[0].headerValue("content-type"),
      /^font\/woff2\b/,
    );
    const deployedNotice = await page.request.get(base + noticePath);
    assert.equal(deployedNotice.status(), 200);
    assert.deepEqual(await deployedNotice.body(), notice);
    if (noticePath.startsWith("/_next/")) {
      assert.match(
        await fontResponses[0].headerValue("cache-control"),
        /max-age=31536000.*immutable/,
      );
    } else {
      const etag = await fontResponses[0].headerValue("etag");
      assert.ok(etag);
      const revalidated = await page.request.get(fonts[0], {
        headers: { "If-None-Match": etag },
      });
      assert.equal(revalidated.status(), 304);
    }
    const timing = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter(({ name }) => name.endsWith(".woff2"))
        .map(({ encodedBodySize, transferSize, duration }) => ({
          encodedBodySize,
          transferSize,
          duration,
        })),
    );
    assert.equal(timing.length, 1);
    assert.equal(timing[0].encodedBodySize, manifest.font.bytes);
    console.log(language, path, JSON.stringify(timing[0]));
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

test(
  "Next SSR and static Storybook serve a single local Inter and render RU/KY with its actual glyphs",
  { timeout: 90000 },
  async () => {
    const webPort = await freeLoopbackPort();
    const storyPort = await freeLoopbackPort();
    const webBase = "http://127.0.0.1:" + webPort;
    const storyBase = "http://127.0.0.1:" + storyPort;
    const vite = resolve(
      dirname(requestFor(stories).resolve("vite/package.json")),
      "bin/vite.js",
    );
    const stopWeb = await startServer(
      [
        requestFor(web).resolve("next/dist/bin/next"),
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(webPort),
      ],
      process.env,
      webBase,
      web,
    );
    try {
      const stopStories = await startServer(
        [
          vite,
          "preview",
          "--outDir",
          "dist",
          "--host",
          "127.0.0.1",
          "--port",
          String(storyPort),
          "--strictPort",
        ],
        process.env,
        storyBase,
        stories,
      );
      try {
        const browser = await chromium.launch({
          channel: process.env.BC_BROWSER_CHANNEL,
        });
        try {
          for (const language of ["ru", "ky"]) {
            await verifyFonts(
              browser,
              webBase,
              "/",
              language,
              { 400: "main > p", 700: "main h1" },
              "/_next/static/licenses/Inter-OFL-1.1.txt",
            );
            await verifyFonts(
              browser,
              storyBase,
              "/iframe.html?id=build-control-foundation--localized-typography&viewMode=story&globals=language:" +
                language,
              language,
              {
                400: ".bc-type-auth-caption",
                500: ".bc-type-auth-label-default",
                600: ".bc-type-auth-button",
                700: ".bc-type-auth-display-kpi",
              },
              "/licenses/Inter-OFL-1.1.txt",
            );
          }
        } finally {
          await browser.close();
        }
      } finally {
        await stopStories();
      }
    } finally {
      await stopWeb();
    }
  },
);
