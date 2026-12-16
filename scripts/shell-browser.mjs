import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { visibleNavigation } from "../apps/web/src/widgets/shell/navigation.ts";
import { freeLoopbackPort, startServer } from "./process.mjs";

const require = createRequire(import.meta.url);
const axePath = require.resolve("axe-core/axe.min.js");

test("four shells in 96 configurations", async () => {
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
    const audit = [];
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
        [320, 900],
        [767, 900],
        [768, 900],
        [1024, 900],
      ]) {
        await page.setViewportSize({ width, height });
        const mobile = width < 768;
        const baseline = width === 390 || width === 1440;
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
            const languageToggle = page.locator(
              'button[data-compact="language"]',
            );
            const themeToggle = page.locator('button[data-compact="theme"]');
            const controls = [languageToggle, themeToggle];
            assert.equal(
              await languageToggle.getAttribute("data-preference"),
              language,
            );
            assert.equal(
              await themeToggle.getAttribute("data-preference"),
              theme,
            );
            assert.equal(await page.locator("header select").count(), 0);
            for (const control of controls) {
              const box = await control.boundingBox();
              assert.ok(box && box.width >= 38 && box.height >= 38);
              assert.ok(
                await control.evaluate(
                  (node) => node.closest("[data-compact]") !== null,
                ),
              );
            }
            const search = page.getByRole("searchbox", {
              name: a11y.shellSearch,
            });
            assert.equal(await search.isVisible(), !mobile);
            const sidebar = page.locator("aside");
            assert.equal(
              await sidebar.getByText(a11y.shellBrandDescription).isVisible(),
              !mobile,
            );
            assert.equal(
              await sidebar.getByText(a11y.shellWorkspace).isVisible(),
              !mobile,
            );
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
            const geometry = await page.evaluate(() => {
              const rect = (selector) => {
                const node = document.querySelector(selector);
                const { x, y, width, height } = node.getBoundingClientRect();
                return { x, y, width, height };
              };
              return {
                sidebar: rect("aside"),
                header: rect("header"),
                content: rect("main"),
                bottom: rect("main + nav"),
                viewport: { width: innerWidth, height: innerHeight },
              };
            });
            assert.equal(geometry.sidebar.width, mobile ? 0 : 224);
            assert.ok(geometry.header.height >= (mobile ? 82 : 64));
            if (width === 390) assert.equal(geometry.header.height, 82);
            if (width === 1440) {
              assert.equal(geometry.header.height, 64);
              assert.equal(geometry.header.width, 1216);
              const control = search.locator("..");
              const controlBox = await control.boundingBox();
              assert.equal(controlBox.width, 320);
              assert.equal(controlBox.height, 40);
              const first = await menu.locator("a").first().boundingBox();
              assert.equal(first.width, 198);
              assert.equal(first.height, 36);
            }
            if (mobile) {
              assert.ok(geometry.bottom.height >= 70);
              assert.equal(geometry.bottom.y + geometry.bottom.height, height);
              assert.ok(
                geometry.content.y + geometry.content.height <=
                  geometry.bottom.y + 1,
              );
            } else {
              assert.equal(geometry.bottom.height, 0);
            }
            let axe = null;
            if (baseline) {
              await page.addScriptTag({ path: axePath });
              axe = await page.evaluate(async () => {
                const result = await window.axe.run(document, {
                  runOnly: {
                    type: "tag",
                    values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                  },
                });
                return {
                  violations: result.violations.map(({ id, nodes }) => ({
                    id,
                    targets: nodes.map((node) => node.target),
                  })),
                  incomplete: result.incomplete.map(({ id }) => id),
                };
              });
              assert.deepEqual(
                axe.violations,
                [],
                JSON.stringify({ role, language, theme, width, axe }),
              );
            }
            audit.push({ role, language, theme, width, geometry, axe });
            if (output && baseline) {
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
            await page.keyboard.press("Tab");
            assert.equal(
              await page.evaluate(() =>
                document.activeElement?.getAttribute("href"),
              ),
              "#shell-content",
            );
            await page.keyboard.press("Enter");
            assert.equal(
              await main.evaluate((node) => node === document.activeElement),
              true,
            );
            if (mobile) {
              const more = menu.locator("summary");
              await more.focus();
              await page.keyboard.press("Enter");
              await menu.locator("details[open]").waitFor();
              const count = await menu.getByRole("link").count();
              assert.equal(count, entries.length);
              await page.keyboard.press("Tab");
              assert.ok(
                await menu
                  .locator("details[open]")
                  .evaluate(
                    (node) =>
                      node.contains(document.activeElement) &&
                      document.activeElement?.tagName === "A",
                  ),
              );
              await page.keyboard.press("Escape");
              const focused = await more.evaluate((node) => {
                return node === document.activeElement;
              });
              assert.ok(focused);
              assert.equal(await menu.locator("details[open]").count(), 0);
              await page.keyboard.press("Enter");
              await main.getByRole("heading").click();
              assert.equal(await menu.locator("details[open]").count(), 0);
              await more.focus();
              await page.keyboard.press("Enter");
              await menu.locator("details[open]").waitFor();
            } else {
              await search.fill(nav[entries.at(-1).key]);
              const resultId = await search.getAttribute("aria-controls");
              assert.ok(resultId);
              const results = page.locator(
                "[id=" + JSON.stringify(resultId) + "]",
              );
              const destination = results.getByRole("link", {
                name: nav[entries.at(-1).key],
                exact: true,
              });
              assert.equal(
                await destination.getAttribute("href"),
                "/shell-preview" + entries.at(-1).href,
              );
              await search.press("Escape");
              assert.equal(await results.count(), 0);
              const header = page.locator("header");
              const collapse = header.getByRole("button", {
                name: a11y.shellCollapse,
              });
              const footerCollapse = sidebar.getByRole("button", {
                name: a11y.shellCollapse,
              });
              assert.equal(
                await footerCollapse.getAttribute("aria-expanded"),
                "true",
              );
              assert.equal(
                await collapse.getAttribute("aria-controls"),
                await footerCollapse.getAttribute("aria-controls"),
              );
              await collapse.click();
              const expand = header.getByRole("button", {
                name: a11y.shellExpand,
              });
              const footerExpand = sidebar.getByRole("button", {
                name: a11y.shellExpand,
              });
              assert.equal(await expand.getAttribute("aria-expanded"), "false");
              const rail = await menu.locator("a").first().boundingBox();
              assert.equal(rail.width, 48);
              assert.equal(rail.height, 48);
              assert.equal(
                (await page.locator("aside").boundingBox()).width,
                72,
              );
              assert.equal(
                await footerExpand.getAttribute("aria-expanded"),
                "false",
              );
              await footerExpand.click();
              assert.equal(
                await collapse.getAttribute("aria-expanded"),
                "true",
              );
              await footerCollapse.click();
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
            if (mobile) {
              assert.equal(
                await menu.locator("summary").getAttribute("data-active"),
                "true",
              );
            } else {
              assert.equal(
                await menu.locator('[aria-current="page"]').innerText(),
                nav[last.key],
              );
            }
          }
        }
      }
    }

    assert.equal(audit.length, 96);
    assert.equal(audit.filter((entry) => entry.axe !== null).length, 32);
    console.log(
      "SHELL_AUDIT",
      JSON.stringify(
        audit.map(({ role, language, theme, width, geometry, axe }) => ({
          role,
          language,
          theme,
          width,
          header: geometry.header.height,
          bottom: geometry.bottom.height,
          axe: axe === null ? null : axe.violations.length,
        })),
      ),
    );
    await page.goto(origin + "/shell-preview/dir");
    const languages = page.locator('button[data-compact="language"]');
    const themes = page.locator('button[data-compact="theme"]');
    assert.equal(await languages.getAttribute("data-preference"), "ky");
    await languages.click();
    await page.getByRole("heading", { name: ru.navigation.home }).waitFor();
    await languages.press("Space");
    await page.getByRole("heading", { name: ky.navigation.home }).waitFor();
    await languages.click();
    await page.getByRole("heading", { name: ru.navigation.home }).waitFor();
    assert.equal(await themes.getAttribute("data-preference"), "dark");
    await themes.click();
    assert.equal(await themes.getAttribute("data-preference"), "light");
    await themes.press("Enter");
    assert.equal(await themes.getAttribute("data-preference"), "system");
    await themes.click();
    await page.waitForFunction(
      () => document.documentElement.dataset.theme === "dark",
    );
    await themes.click();
    await page.reload();
    assert.equal(await languages.getAttribute("data-preference"), "ru");
    assert.equal(await themes.getAttribute("data-preference"), "light");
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
        audit,
      };
      const file = resolve(output, "manifest.json");
      await writeFile(file, JSON.stringify(manifest));
    }
  } finally {
    await browser?.close();
    await stop();
  }
});
