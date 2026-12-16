import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { freeLoopbackPort } from "./process.mjs";

const root = fileURLToPath(new URL("../apps/storybook/", import.meta.url));
const require = createRequire(resolve(root, "package.json"));
const core = process.env.BC_VISUAL_SUITE === "core";
const catalog = [
  "foundation--typography",
  "foundation--semantic-colors",
  "foundation--layout-tokens",
  "controls--button",
  "controls--icon-button",
  "controls--input",
  "controls--select",
  "controls--checkbox",
  "controls--radio",
  "controls--switch",
  "data-display--cards",
  "data-display--badges",
  "data-display--progress-variants",
  "data-display--mobile-records",
  "data-display--pagination-states",
  "data-display--table-states",
  "data-display--filters",
  "data-display--cells-and-rows",
];
const shard = process.env.BC_CORE_SHARD;
const start = Number(shard) * 3;
const coreStories =
  shard === undefined ? catalog : catalog.slice(start, start + 3);
if (core && shard !== undefined) assert.match(shard, /^[0-5]$/);
const stories = [
  "dialog",
  "decisions",
  "panels-and-popover",
  "feedback",
  "system-states",
];

const output = process.env.BC_STORYBOOK_EVIDENCE;
const states = {
  dialog: ["form"],
  decisions: ["approve", "info"],
  "panels-and-popover": ["drawer-details", "sheet-actions", "popover-info"],
  feedback: ["feedback"],
  "system-states": ["system-states"],
};

async function capture(page, state, language, theme, width) {
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts)
      .filter((font) => font.status === "loaded")
      .map((font) => font.family + ":" + font.weight)
      .sort();
  });
  const name = [state, language, theme, width].join("-") + ".png";
  const options = {
    animations: "disabled",
    caret: "hide",
    fullPage: core || ["feedback", "system-states"].includes(state),
  };
  let png = await page.screenshot(options);
  let stable = false;
  for (let attempt = 0; attempt < 4; attempt++) {
    const next = await page.screenshot(options);
    if (next.equals(png)) {
      stable = true;
      break;
    }
    png = next;
  }
  assert.ok(stable, "Unstable screenshot: " + name);
  await writeFile(resolve(output, name), png);
  return {
    name,
    state,
    language,
    theme,
    width,
    height: png.readUInt32BE(20),
    fonts,
    sha256: createHash("sha256").update(png).digest("hex"),
  };
}

async function checkAnnouncements(page, text) {
  const status = page.getByRole("status");
  const alert = page.getByRole("alert");
  for (const tone of ["success", "error"]) {
    const button = page.getByTestId("announce-" + tone);
    const urgent = tone === "error";
    const region = urgent ? alert : status;
    const title = urgent ? text.feedbackErrorTitle : text.feedbackSuccessTitle;
    await button.click();
    const message = await region.innerText();
    assert.ok(message.includes(title));
    const previous = await region.locator("span").elementHandle();
    await button.click();
    assert.equal(await previous.evaluate((node) => node.isConnected), false);
    await previous.dispose();
    assert.equal(await region.innerText(), message);
    assert.equal(await (urgent ? status : alert).textContent(), "");
    assert.ok(await button.evaluate((node) => node === document.activeElement));
  }
}

async function checkDate(page, text, language) {
  await page.getByTestId("open-sheet-form").click();
  const input = page.getByLabel(text.advancedDate, { exact: true });
  const locale = language + "-KG";
  assert.equal(await input.getAttribute("lang"), locale);
  assert.equal(Intl.DateTimeFormat.supportedLocalesOf(locale).length, 1);
  const oracle = new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  });
  const months = Array.from({ length: 12 }, (_, index) => {
    return new Date(Date.UTC(2026, index, 3)).toISOString().slice(0, 10);
  });
  for (const value of ["2026-11-30", ...months, "2028-02-29", ""]) {
    if (value !== "2026-11-30") await input.fill(value);
    assert.equal(await input.inputValue(), value);
    const expected = value ? oracle.format(new Date(value)) : null;
    assert.equal(await input.getAttribute("aria-description"), expected);
  }
  await page.keyboard.press("Escape");
}

test("static UI stories load in both locales and themes", async (t) => {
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
  const captures = [];
  if (output) await mkdir(output, { recursive: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const story of core ? coreStories : stories) {
    const id = "build-control-" + (core ? story : "overlay--" + story);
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
          if (core) {
            const html = `html[lang="${language}-KG"][data-theme="${theme}"]`;
            const heading = page.locator(html + " #storybook-root main h1");
            await heading.waitFor();
            assert.ok((await heading.innerText()).trim(), id);
            await page.evaluate(() => document.fonts.ready.then(() => true));
            if (output) {
              const shot = await capture(page, story, language, theme, width);
              captures.push({ ...shot, story: id });
            }
            assert.deepEqual(errors, [], url.href);
            continue;
          }
          const selector =
            `html[lang="${language}-KG"][data-theme="${theme}"] ` +
            `[data-density="${density}"][data-language="${language}"]`;
          const example = page.locator(selector);
          const ready = example.getByTestId("fixture-ready");
          const mounted = ready.filter({ hasText: "true" });
          await mounted.waitFor({ state: "attached" });
          if (output) {
            for (const state of states[story]) {
              const interactive = state !== story;
              if (interactive) {
                await example.getByTestId("open-" + state).click();
                const modal = page.getByRole("dialog");
                const alert = page.getByRole("alertdialog");
                await modal.or(alert).first().waitFor();
              }
              const shot = await capture(page, state, language, theme, width);
              captures.push({ ...shot, story: id });
              if (interactive) {
                await page.reload();
                await mounted.waitFor({ state: "attached" });
              }
            }
          }
          const text = { ru, ky }[language].overlay;
          if (story === "feedback") await checkAnnouncements(page, text);
          if (story === "panels-and-popover") {
            await checkDate(page, text, language);
          }
          if (story === "dialog") {
            const trigger = example.getByTestId("open-form");
            await trigger.focus();
            await page.keyboard.press("Enter");
            const dialog = page.getByRole("dialog");
            await dialog.waitFor();
            assert.ok(await dialog.getAttribute("aria-labelledby"));
            const named = page.getByRole("dialog", { name: text.dialogNew });
            assert.equal(await named.count(), 1);
            await trigger.evaluate((node) => node.focus());
            const inside = await dialog.evaluate((node) => {
              return node.contains(document.activeElement);
            });
            assert.ok(inside);
            await page.keyboard.press("Escape");
            await dialog.waitFor({ state: "hidden" });
            await page.waitForFunction(
              () => document.activeElement?.dataset.testid === "open-form",
            );
            await page.keyboard.press("Enter");
            await named.waitFor();
            await page.evaluate(() => {
              document.dispatchEvent(new Event("fixture-fail"));
            });
            const error = dialog.getByRole("alert");
            await error.waitFor();
            assert.ok((await error.innerText()).includes(text.saveError));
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
  if (output) {
    assert.equal(captures.length, core ? coreStories.length * 8 : 64);
    const manifest = {
      sha: process.env.BC_SOURCE_SHA,
      checkout: process.env.GITHUB_SHA,
      browser: browser.version(),
      viewportHeight: 900,
      captures,
    };
    const file = resolve(output, "manifest.json");
    await writeFile(file, JSON.stringify(manifest, null, 2) + "\n");
  }
});
