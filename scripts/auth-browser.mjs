import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { freeLoopbackPort, startServer } from "./process.mjs";
import { auditAuthUi } from "./auth-ui-audit.mjs";

const require = createRequire(import.meta.url);
const axePath = require.resolve("axe-core/axe.min.js");

test("administrator HTTP preview is fail-closed in 12 configurations", async () => {
  const port = await freeLoopbackPort();
  const origin = `http://127.0.0.1:${port}`;
  const stop = await startServer(
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    origin + "/health",
    "apps/web",
  );
  let browser;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext();
    const page = await context.newPage();
    const requests = [];
    const errors = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/v1/"))
        requests.push(request.method());
    });
    page.on("pageerror", () => errors.push("renderer error"));
    await auditAuthUi(page, origin, "admin-insecure");
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
  } finally {
    try {
      await browser?.close();
    } finally {
      await stop();
    }
  }
});

test("login HTTP preview is fail-closed in 12 configurations", async () => {
  const port = await freeLoopbackPort();
  const origin = `http://127.0.0.1:${port}`;
  const stop = await startServer(
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    origin + "/health",
    "apps/web",
  );
  let browser;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext();
    const page = await context.newPage();
    const requests = [];
    const errors = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/v1/auth/")) {
        requests.push(request.method());
      }
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (["error", "warning"].includes(message.type()))
        errors.push("console " + message.type());
    });
    const output = process.env.BC_AUTH_EVIDENCE;
    if (output) await mkdir(output, { recursive: true });
    for (const language of ["ru", "ky"]) {
      const { auth } = { ru, ky }[language];
      for (const theme of ["light", "dark"]) {
        await context.addCookies([
          { name: "bc-language", value: language, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        for (const width of [320, 390, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          const response = await page.goto(origin + "/login");
          assert.equal(response?.status(), 200);
          await page.getByRole("heading", { name: auth.title }).waitFor();
          await page.getByText(auth.httpsRequired, { exact: true }).waitFor();
          assert.ok(await page.getByLabel(auth.email).isDisabled());
          assert.ok(
            await page
              .getByLabel(auth.password)
              .and(page.locator("input"))
              .isDisabled(),
          );
          assert.ok(
            await page.getByRole("button", { name: auth.submit }).isDisabled(),
          );
          assert.equal(await page.locator("form input[name]").count(), 0);
          assert.equal(
            await page.locator("html").getAttribute("lang"),
            language + "-KG",
          );
          assert.equal(
            await page.locator("html").getAttribute("data-theme"),
            theme,
          );
          assert.match(
            await page
              .locator("main")
              .evaluate((element) => getComputedStyle(element).fontFamily),
            /Inter/,
          );
          const geometry = await page.evaluate(() => ({
            viewport: innerWidth,
            document: document.documentElement.scrollWidth,
            overflowing: Array.from(document.querySelectorAll("main *"))
              .filter((element) => {
                const rect = element.getBoundingClientRect();
                return rect.right > innerWidth || rect.left < 0;
              })
              .map((element) => ({
                tag: element.tagName,
                width: Math.round(element.getBoundingClientRect().width),
              })),
          }));
          assert.ok(
            geometry.document <= geometry.viewport &&
              geometry.overflowing.length === 0,
            JSON.stringify({ language, theme, width, geometry }),
          );
          await page.addScriptTag({ path: axePath });
          const violations = await page.evaluate(async () => {
            const { violations } = await window.axe.run();
            return violations.map(({ id }) => id);
          });
          assert.deepEqual(
            violations,
            [],
            JSON.stringify({ language, theme, width }),
          );
          if (output) {
            await page.screenshot({
              path: resolve(output, `login-${language}-${theme}-${width}.png`),
              fullPage: true,
            });
          }
        }
      }
    }
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
  } finally {
    try {
      await browser?.close();
    } finally {
      await stop();
    }
  }
});
