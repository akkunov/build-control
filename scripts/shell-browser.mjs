import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { visibleNavigation } from "../apps/web/src/widgets/shell/navigation.ts";
import { freeLoopbackPort, startServer } from "./process.mjs";

test("four shells in 32 configurations", async () => {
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
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const output = process.env.BC_SHELL_EVIDENCE;
    const captures = [];
    if (output) await mkdir(output, { recursive: true });
    for (const role of ["DIR", "ENG", "BRG", "WH"]) {
      const entries = visibleNavigation(
        role,
        new Set(Object.keys(ru.navigation)),
      );
      const path = "/shell-preview/" + role.toLowerCase();
      for (const [width, height] of [
        [1440, 960],
        [390, 900],
      ]) {
        await page.setViewportSize({ width, height });
        for (const language of ["ru", "ky"]) {
          const catalog = { ru, ky }[language];
          const nav = catalog.navigation;
          const a11y = catalog.accessibility;
          for (const theme of ["light", "dark"]) {
            await context.addCookies([
              { name: "bc-language", value: language, url: origin },
              { name: "bc-theme", value: theme, url: origin },
            ]);
            await page.goto(origin + path);
            const main = page.getByRole("main");
            await main.getByRole("heading", { name: nav.home }).waitFor();
            const html = page.locator("html");
            assert.equal(await html.getAttribute("lang"), language + "-KG");
            assert.equal(await html.getAttribute("data-theme"), theme);
            const menu = page.getByRole("navigation", {
              name: a11y.shellNavigation,
            });
            assert.equal(await menu.count(), 1);
            const current = menu.locator('[aria-current="page"]');
            assert.equal(await current.count(), 1);
            const fits = await page.evaluate(() => {
              return document.documentElement.scrollWidth <= innerWidth;
            });
            assert.ok(fits);
            await page.evaluate(() => document.fonts.ready.then(() => true));
            if (output) {
              const name = [role, language, theme, width].join("-") + ".png";
              const png = await page.screenshot({
                animations: "disabled",
                caret: "hide",
                path: resolve(output, name),
              });
              captures.push({
                name,
                sha256: createHash("sha256").update(png).digest("hex"),
              });
            }
            if (width === 390) {
              const more = menu.locator("summary");
              await more.focus();
              await page.keyboard.press("Enter");
              await menu.locator("details[open]").waitFor();
              const count = await menu.getByRole("link").count();
              assert.equal(count, entries.length);
              await page.keyboard.press("Escape");
              const focused = await more.evaluate((node) => {
                return node === document.activeElement;
              });
              assert.ok(focused);
              assert.equal(await menu.locator("details[open]").count(), 0);
              await page.keyboard.press("Enter");
            } else {
              const collapse = page.getByRole("button", {
                name: a11y.shellCollapse,
              });
              await collapse.click();
              const expand = page.getByRole("button", {
                name: a11y.shellExpand,
              });
              assert.equal(await expand.getAttribute("aria-expanded"), "false");
              await expand.click();
              const count = await menu.getByRole("link").count();
              assert.equal(count, entries.length);
            }
            const last = entries.at(-1);
            const link = menu.getByRole("link", {
              name: nav[last.key],
              exact: true,
            });
            await link.click();
            await main.getByRole("heading", { name: nav[last.key] }).waitFor();
            assert.equal(
              new URL(page.url()).pathname,
              "/shell-preview" + last.href,
            );
          }
        }
      }
    }

    await page.goto(origin + "/shell-preview/dir");
    const languages = page.locator('select:has(option[value="ky"])');
    const themes = page.locator('select[name="bc-theme"]');
    await languages.selectOption("ru");
    await page.getByRole("heading", { name: ru.navigation.home }).waitFor();
    await themes.selectOption("light");
    await page.reload();
    assert.equal(await languages.inputValue(), "ru");
    assert.equal(await themes.inputValue(), "light");
    for (const path of ["/acc", "/dir/finance", "/brg/audit"]) {
      const response = await page.goto(origin + "/shell-preview" + path);
      assert.equal(response.status(), 404);
    }
    assert.deepEqual(errors, []);
    if (output) {
      assert.equal(captures.length, 32);
      const manifest = {
        sha: process.env.BC_SOURCE_SHA ?? process.env.GITHUB_SHA,
        checkout: process.env.GITHUB_SHA,
        browser: browser.version(),
        captures,
      };
      const file = resolve(output, "manifest.json");
      await writeFile(file, JSON.stringify(manifest));
    }
  } finally {
    await browser?.close();
    await stop();
  }
});
