import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { freeLoopbackPort, startServer } from "./process.mjs";

const web = fileURLToPath(new URL("../apps/web/", import.meta.url));
const stories = fileURLToPath(new URL("../apps/storybook/", import.meta.url));
const webRequire = createRequire(resolve(web, "package.json"));
const storyRequire = createRequire(resolve(stories, "package.json"));
const artifacts = resolve(
  process.env.BC_DESIGN_ARTIFACTS ?? ".foundation-cache/dev-02-1-screenshots",
);

test(
  "web theme resolves before hydration, persists and tracks system independently of RU/KY",
  { timeout: 90000 },
  async () => {
    const port = await freeLoopbackPort();
    const url = "http://127.0.0.1:" + port;
    const stop = await startServer(
      [
        webRequire.resolve("next/dist/bin/next"),
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      process.env,
      url,
      web,
    );
    try {
      const browser = await chromium.launch({
        channel: process.env.BC_BROWSER_CHANNEL,
      });
      try {
        const context = await browser.newContext({
          locale: "ky-KG",
          colorScheme: "dark",
          reducedMotion: "reduce",
        });
        const early = await context.newPage();
        let blockedScripts = 0;
        await early.route("**/_next/**/*.js", (route) => {
          blockedScripts += 1;
          return route.abort();
        });
        await early.goto(url);
        assert.ok(blockedScripts > 0);
        assert.equal(
          await early.locator("html").getAttribute("data-theme"),
          "dark",
        );
        assert.equal(
          await early.locator("html").getAttribute("data-theme-preference"),
          "system",
        );
        await early.close();
        const errors = [];
        const page = await context.newPage();
        page.on("pageerror", (error) => errors.push(String(error)));
        page.on("console", (event) => {
          if (["error", "warning"].includes(event.type()))
            errors.push(event.text());
        });
        await page.goto(url);
        const select = page.locator('select[name="bc-theme"]');
        await page.locator("select").first().focus();
        await page.keyboard.press("Tab");
        assert.equal(
          await select.evaluate(
            (node) =>
              node === document.activeElement &&
              getComputedStyle(node).outlineStyle !== "none",
          ),
          true,
        );
        assert.equal(await select.getAttribute("name"), "bc-theme");
        await page
          .getByRole("combobox", { name: "Жасалгалоо темасы" })
          .selectOption("light");
        await page.waitForFunction(
          () => document.documentElement.dataset.theme === "light",
        );
        const saved = await context.storageState();
        const restored = await browser.newContext({
          storageState: saved,
          colorScheme: "dark",
          locale: "ky-KG",
        });
        const reopened = await restored.newPage();
        await reopened.goto(url);
        assert.equal(
          await reopened.locator("html").getAttribute("data-theme"),
          "light",
        );
        assert.equal(
          await reopened.locator('select[name="bc-theme"]').inputValue(),
          "light",
        );
        await restored.close();
        await page.locator("select").first().selectOption("ru");
        await page.waitForFunction(
          () => document.documentElement.lang === "ru-KG",
        );
        assert.equal(
          await page.locator("html").getAttribute("data-theme"),
          "light",
        );
        await select.selectOption("system");
        await page.waitForFunction(
          () => document.documentElement.dataset.theme === "dark",
        );
        await page.emulateMedia({
          colorScheme: "light",
          reducedMotion: "reduce",
        });
        await page.waitForFunction(
          () => document.documentElement.dataset.theme === "light",
        );
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    } finally {
      await stop();
    }
  },
);

function contrast(color, background) {
  const rgb = (value) => {
    const modern = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\)$/.exec(
      value,
    );
    return modern
      ? modern.slice(1).map(Number)
      : value
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map((channel) => Number(channel) / 255);
  };
  const light = (value) =>
    rgb(value)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const pair = [light(color), light(background)].sort((a, b) => b - a);
  return (pair[0] + 0.05) / (pair[1] + 0.05);
}

test(
  "static Storybook renders RU/KY in both themes at all five widths",
  { timeout: 120000 },
  async () => {
    const port = await freeLoopbackPort();
    const base = "http://127.0.0.1:" + port;
    const vite = resolve(
      dirname(storyRequire.resolve("vite/package.json")),
      "bin/vite.js",
    );
    const stop = await startServer(
      [
        vite,
        "preview",
        "--outDir",
        "dist",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort",
      ],
      process.env,
      base,
      stories,
    );
    try {
      await mkdir(artifacts, { recursive: true });
      const browser = await chromium.launch({
        channel: process.env.BC_BROWSER_CHANNEL,
      });
      try {
        const page = await browser.newPage({ reducedMotion: "reduce" });
        const errors = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        page.on("console", (event) => {
          if (
            event.type() === "warning" &&
            new URL(page.url()).searchParams.has("path") &&
            event
              .text()
              .startsWith(
                "The `position-visibility: anchors-visible` value has been deprecated.",
              )
          ) {
            // Storybook's manager stylesheet uses this deprecated Chromium spelling.
            return;
          }
          if (["error", "warning"].includes(event.type()))
            errors.push(event.text());
        });
        for (const width of [320, 390, 768, 1024, 1440]) {
          await page.setViewportSize({
            width,
            height: width === 1440 ? 960 : 900,
          });
          for (const language of ["ru", "ky"])
            for (const theme of ["light", "dark"]) {
              const story = "build-control-foundation--localized-typography";
              const globals = "language:" + language + ";theme:" + theme;
              await page.goto(
                base +
                  "/iframe.html?id=" +
                  story +
                  "&viewMode=story&globals=" +
                  globals,
              );
              try {
                await page.locator("main h1").waitFor({ timeout: 10000 });
                await page.evaluate(() => document.fonts.ready);
              } catch (error) {
                throw new Error(
                  "Storybook did not render " +
                    story +
                    ": " +
                    (await page.locator("body").innerText()).slice(0, 1000) +
                    "\n" +
                    errors.join("\n"),
                  { cause: error },
                );
              }
              assert.match(
                await page.locator("main").innerText(),
                /Ө ө Ү ү Ң ң/,
              );
              const result = await page.evaluate(() => ({
                theme: document.documentElement.dataset.theme,
                language: document.documentElement.lang,
                width: document.documentElement.scrollWidth,
                fg: getComputedStyle(document.body).color,
                bg: getComputedStyle(document.body).backgroundColor,
                motion: matchMedia("(prefers-reduced-motion: reduce)").matches,
                interLoaded: [...document.fonts].some(
                  (face) =>
                    face.family.replaceAll('"', "") === "Inter" &&
                    face.status === "loaded",
                ),
              }));
              assert.equal(result.language, language + "-KG");
              assert.equal(result.theme, theme);
              assert.ok(result.width <= width);
              assert.ok(result.motion);
              assert.ok(result.interLoaded);
              assert.ok(contrast(result.fg, result.bg) >= 4.5);
              if ([390, 1440].includes(width)) {
                await page.screenshot({
                  path: resolve(
                    artifacts,
                    language + "-" + theme + "-" + width + ".png",
                  ),
                });
              }
            }
        }
        for (const [language, name] of [
          ["ru", "Стрелка влево"],
          ["ky", "Солго жебе"],
        ]) {
          await page.goto(
            base +
              "/iframe.html?id=build-control-foundation--icon-gallery&viewMode=story&globals=language:" +
              language,
          );
          await page.getByRole("img", { name, exact: true }).waitFor();
          assert.equal(
            await page.locator("main svg[aria-hidden=true]").count(),
            122,
          );
        }
        for (const [width, globals] of [
          [320, "language:ky;theme:dark"],
          [1440, "language:ru;theme:light"],
        ]) {
          await page.setViewportSize({
            width,
            height: width === 1440 ? 960 : 900,
          });
          await page.goto(
            base +
              "/iframe.html?id=build-control-foundation--theme-demonstration&viewMode=story&globals=" +
              globals,
          );
          await page
            .locator('section[aria-labelledby="section-icons"] ul')
            .waitFor();
          assert.equal(await page.locator("main section").count(), 8);
          assert.equal(await page.locator("main section ul").count(), 8);
          const overflow = await page.evaluate(() =>
            [...document.querySelectorAll("main, main *")]
              .filter((node) => node.getBoundingClientRect().right > innerWidth)
              .map((node) => ({
                tag: node.tagName,
                text: node.textContent?.slice(0, 55),
                right: node.getBoundingClientRect().right,
              }))
              .slice(0, 10),
          );
          assert.deepEqual(overflow, [], "Theme gallery at " + width + " px");
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        }
        await page.goto(
          base + "/?path=/story/build-control-foundation--localized-typography",
        );
        const preview = page.frameLocator("#storybook-preview-iframe");
        await preview.locator("main h1").waitFor();
        await page.getByRole("button", { name: "RU RU" }).click();
        await page.getByText("KY", { exact: true }).click();
        await preview.locator('html[lang="ky-KG"]').waitFor();
        await page.getByRole("button", { name: "Системная Системная" }).click();
        await page.getByText("Тёмная", { exact: true }).click();
        await preview.locator('html[data-theme="dark"]').waitFor();
        await page.getByRole("button", { name: "Viewport size" }).click();
        await page.getByText("390 px", { exact: true }).click();
        await page.waitForFunction(
          () =>
            document
              .querySelector("#storybook-preview-iframe")
              ?.getBoundingClientRect().width === 390,
        );
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    } finally {
      await stop();
    }
  },
);
