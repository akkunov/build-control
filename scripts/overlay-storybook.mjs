import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { freeLoopbackPort } from "./process.mjs";

const root = fileURLToPath(new URL("../apps/storybook/", import.meta.url));
const require = createRequire(resolve(root, "package.json"));
const stories = [
  "dialog",
  "decisions",
  "panels-and-popover",
  "feedback",
  "system-states",
];

test("static Overlay stories load in both locales and themes", async (t) => {
  const { preview } = await import(pathToFileURL(require.resolve("vite")).href);
  const port = await freeLoopbackPort();
  const host = "127.0.0.1";
  const server = await preview({
    root,
    configFile: false,
    preview: { host, port, strictPort: true },
  });
  t.after(() => server.close());
  const origin = "http://" + host + ":" + port;
  const response = await fetch(origin + "/index.json");
  assert.equal(response.status, 200);
  const { entries } = await response.json();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const story of stories) {
    const id = "build-control-overlay--" + story;
    assert.equal(entries[id]?.type, "story", id);
    for (const width of [390, 1440]) {
      const density = width === 390 ? "mobile" : "desktop";
      await page.setViewportSize({ width, height: 900 });
      for (const language of ["ru", "ky"]) {
        for (const theme of ["light", "dark"]) {
          const url = new URL("/iframe.html", origin);
          url.searchParams.set("id", id);
          url.searchParams.set("viewMode", "story");
          const globals = `language:${language};theme:${theme}`;
          url.searchParams.set("globals", globals);
          await page.goto(url.href);
          const selector =
            `html[lang="${language}-KG"][data-theme="${theme}"] ` +
            `[data-density="${density}"][data-language="${language}"]`;
          const example = page.locator(selector);
          const ready = example.getByTestId("fixture-ready");
          const mounted = ready.filter({ hasText: "true" });
          await mounted.waitFor({ state: "attached" });
          if (story === "dialog") {
            const trigger = example.getByTestId("open-form");
            await trigger.focus();
            await page.keyboard.press("Enter");
            const dialog = page.getByRole("dialog");
            await dialog.waitFor();
            assert.ok(await dialog.getAttribute("aria-labelledby"));
            await page.keyboard.press("Escape");
            await dialog.waitFor({ state: "hidden" });
            await page.waitForFunction(
              () => document.activeElement?.dataset.testid === "open-form",
            );
          }
          assert.deepEqual(errors, [], url.href);
        }
      }
    }
  }
});
