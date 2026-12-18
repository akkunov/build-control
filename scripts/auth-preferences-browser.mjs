import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { startAuthQaProxy } from "./auth-https-browser.mjs";
import { freeLoopbackPort, startServer } from "./process.mjs";

test("compact preferences persist through the actual HTTPS proxy without an auth runtime", async () => {
  const webPort = await freeLoopbackPort();
  const stop = await startServer(
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(webPort),
    ],
    { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    `http://127.0.0.1:${webPort}/health`,
    "apps/web",
  );
  let browser;
  let proxy;
  try {
    for (const admin of [false, true]) {
      // No fixture or fake session: the Next upstream has no auth API and returns 404.
      proxy = await startAuthQaProxy(webPort, webPort, admin);
      browser = await chromium.launch({
        args: [`--ignore-certificate-errors-spki-list=${proxy.pin}`],
      });
      const context = await browser.newContext();
      const page = await context.newPage();
      await context.addCookies([
        { name: "bc-language", value: "ru", url: proxy.origin },
      ]);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(proxy.origin + (admin ? "/admin" : "/login"));
      await page.getByText(ru.auth.unavailable, { exact: true }).waitFor();
      await page
        .getByRole("button", { name: "KY — Кыргызча", exact: true })
        .click();
      await page
        .getByRole("heading", { name: ky.auth.title, exact: true })
        .waitFor();
      await page
        .getByRole("button", { name: ky.design.dark, exact: true })
        .click();
      await page.waitForFunction(
        () => document.documentElement.dataset.theme === "dark",
      );
      await page.reload();
      assert.equal(await page.locator("html").getAttribute("lang"), "ky-KG");
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        "dark",
      );
      await page.getByText(ky.auth.unavailable, { exact: true }).waitFor();
      assert.ok(await page.getByLabel(ky.auth.email).isDisabled());
      await page
        .getByRole("button", { name: "RU — Русский", exact: true })
        .click();
      await page
        .getByRole("heading", { name: ru.auth.title, exact: true })
        .waitFor();
      assert.deepEqual(errors, []);
      await browser.close();
      browser = undefined;
      await proxy.close();
      proxy = undefined;
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        await proxy?.close();
      } finally {
        await stop();
      }
    }
  }
});
