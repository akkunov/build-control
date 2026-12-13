import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { localeFormatters } from "../packages/i18n/src/formatters.ts";
import { freeLoopbackPort, startServer } from "./process.mjs";

test(
  "switches RU/KY in eight viewport/theme states and restores preference after restart",
  { timeout: 90000 },
  async () => {
    const profile = await mkdtemp(join(tmpdir(), "bc-i18n-"));
    const port = await freeLoopbackPort();
    const origin = `http://127.0.0.1:${port}`;
    const start = () =>
      startServer(
        [
          "node_modules/next/dist/bin/next",
          "start",
          "--hostname",
          "127.0.0.1",
          "--port",
          String(port),
        ],
        { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
        `${origin}/health`,
        "apps/web",
      );
    const open = () =>
      chromium.launchPersistentContext(profile, {
        locale: "ky-KG",
        headless: true,
        timeout: 20_000,
        ...(process.env.BC_BROWSER_CHANNEL
          ? { channel: process.env.BC_BROWSER_CHANNEL }
          : {}),
      });
    let stop;
    let context;
    try {
      stop = await start();
      context = await open();
      console.log("Browser opened with a clean profile");
      const page = context.pages()[0];
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.setDefaultTimeout(12_000);
      await page.goto(origin, { waitUntil: "networkidle" });
      assert.equal(await page.locator("html").getAttribute("lang"), "ky-KG");
      const backgrounds = new Map();
      const languageSelect = page.locator('select:has(option[value="ky"])');
      const themeSelect = page.locator('select[name="bc-theme"]');
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ["light", "dark"]) {
          await themeSelect.selectOption(theme);
          await page.waitForFunction(
            (value) => document.documentElement.dataset.theme === value,
            theme,
          );
          await languageSelect.evaluate((node) => {
            node.dataset.stateProbe = "retained";
            window.stateProbe = "retained";
          });
          for (const [language, label, title] of [
            ["ru", "Язык интерфейса", "BUILD CONTROL — основа проекта"],
            ["ky", "Интерфейстин тили", "BUILD CONTROL — долбоордун негизи"],
          ]) {
            await languageSelect.selectOption(language);
            await page
              .getByRole("heading", { name: title, exact: true })
              .waitFor();
            await page
              .getByRole("combobox", { name: label, exact: true })
              .waitFor();
            const format = localeFormatters(language);
            const amount = format.currency("9007199254740993.17");
            const dateTime = format.dateTime(new Date("2026-12-10T20:30:00Z"));
            const prefix =
              language === "ru" ? "Пример форматирования" : "Форматтоо үлгүсү";
            await page
              .getByText(`${prefix}: ${amount}, ${dateTime}.`, { exact: true })
              .waitFor();
            await page.waitForFunction(
              ([expectedTitle, expectedLocale]) =>
                document.title === expectedTitle &&
                document.documentElement.lang === expectedLocale,
              [title, `${language}-KG`],
            );
            const state = await page.evaluate(() => ({
              lang: document.documentElement.lang,
              theme: document.documentElement.dataset.theme,
              background: getComputedStyle(document.body).backgroundColor,
              width: document.documentElement.scrollWidth,
              field: document.querySelector('select:has(option[value="ky"])')
                .dataset.stateProbe,
              window: window.stateProbe,
            }));
            assert.equal(state.lang, `${language}-KG`);
            assert.equal(state.theme, theme);
            assert.equal(state.field, "retained");
            assert.equal(state.window, "retained");
            assert.ok(state.width <= width);
            if (backgrounds.has(theme))
              assert.equal(state.background, backgrounds.get(theme));
            else backgrounds.set(theme, state.background);
            console.log(`Verified ${width}px / ${theme} / ${language}`);
          }
        }
      }
      assert.notEqual(backgrounds.get("light"), backgrounds.get("dark"));
      const runtime = await page.evaluate(() => {
        const probe = document.createElement("span");
        probe.textContent = "Ө ө Ү ү Ң ң";
        document.body.append(probe);
        return {
          text: probe.textContent,
          visible: probe.getBoundingClientRect().width > 0,
          locales: Object.fromEntries(
            [
              Intl.NumberFormat,
              Intl.DateTimeFormat,
              Intl.RelativeTimeFormat,
              Intl.PluralRules,
            ].map((constructor) => [
              constructor.name,
              constructor.supportedLocalesOf(["ru-KG", "ky-KG"]),
            ]),
          ),
          exact: new Intl.NumberFormat("ru-KG", {
            style: "currency",
            currency: "KGS",
          })
            .format("9007199254740993.17")
            .replace(/\s/g, ""),
        };
      });
      assert.equal(runtime.text, "Ө ө Ү ү Ң ң");
      assert.equal(runtime.visible, true);
      console.log(JSON.stringify(runtime.locales));
      for (const locales of Object.values(runtime.locales))
        assert.ok(locales.includes("ru-KG"));
      assert.match(runtime.exact, /9007199254740993[.,]17/);
      assert.deepEqual(errors, []);
      await languageSelect.selectOption("ru");
      await page
        .getByRole("heading", { name: "BUILD CONTROL — основа проекта" })
        .waitFor();
      const cookie = (await context.cookies(origin)).find(
        ({ name }) => name === "bc-language",
      );
      assert.equal(cookie?.value, "ru");
      assert.equal(cookie?.httpOnly, true);
      assert.equal(cookie?.secure, true);
      assert.ok(cookie.expires > Date.now() / 1000);
      console.log("Closing browser and server before persistence check");
      await context.close();
      context = undefined;
      await stop();
      stop = undefined;
      stop = await start();
      context = await open();
      const restarted = context.pages()[0];
      await restarted.goto(origin);
      assert.equal(
        await restarted.locator("html").getAttribute("lang"),
        "ru-KG",
      );
      await restarted
        .getByRole("heading", { name: "BUILD CONTROL — основа проекта" })
        .waitFor();
      console.log(
        `All eight combinations and persistent preference verified in ${context.browser()?.version() ?? "Chromium"}`,
      );
    } finally {
      await context?.close();
      await stop?.();
      await rm(profile, { recursive: true, force: true });
    }
  },
);
