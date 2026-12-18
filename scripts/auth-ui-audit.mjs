import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";

const require = createRequire(import.meta.url);
const axePath = require.resolve("axe-core/axe.min.js");

// Uses the genuine session already established by the disposable HTTPS gate.
// Never saves credentials, cookies, recovery codes or request payloads.
export async function auditAuthUi(page, origin, state) {
  const context = page.context();
  const route = state.startsWith("admin") ? "/admin" : "/login";
  const results = [];
  const errors = [];
  const pageError = () => errors.push("renderer error");
  const consoleError = (message) => {
    const expectedAnonymous = [
      "business-anonymous",
      "business-validation",
      "admin-anonymous",
      "admin-recovery",
    ].includes(state);
    const sessionPath = state.startsWith("admin")
      ? "/api/v1/admin-auth/session"
      : "/api/v1/auth/session";
    if (
      expectedAnonymous &&
      message.location().url === origin + sessionPath &&
      /Failed to load resource.*401/.test(message.text())
    )
      return;
    if (["error", "warning"].includes(message.type()))
      errors.push("console " + message.type());
  };
  page.on("pageerror", pageError);
  page.on("console", consoleError);
  try {
    for (const [language, catalog] of Object.entries({ ru, ky })) {
      for (const theme of ["light", "dark"]) {
        await context.addCookies([
          { name: "bc-language", value: language, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        for (const width of [320, 390, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal((await page.goto(origin + route))?.status(), 200);
          assert.equal(page.url(), origin + route);
          assert.equal(await page.title(), catalog.common.title);
          if (state.endsWith("-insecure")) {
            await page
              .getByText(catalog.auth.httpsRequired, { exact: true })
              .waitFor();
            assert.ok(await page.getByLabel(catalog.auth.email).isDisabled());
            assert.ok(
              await page
                .getByLabel(catalog.auth.password)
                .and(page.locator("input"))
                .isDisabled(),
            );
            assert.ok(
              await page
                .getByRole("button", { name: catalog.auth.submit, exact: true })
                .isDisabled(),
            );
            assert.equal(
              await page.locator("form input[name]:enabled").count(),
              0,
            );
            if (state === "business-insecure")
              assert.equal(await page.locator("form input[name]").count(), 0);
          } else if (state === "business-validation") {
            await page
              .getByRole("button", { name: catalog.auth.submit, exact: true })
              .click();
            await page
              .getByText(catalog.auth.emailRequired, { exact: true })
              .waitFor();
            await page
              .getByText(catalog.auth.passwordRequired, { exact: true })
              .waitFor();
            assert.equal(
              await page
                .getByLabel(catalog.auth.email)
                .getAttribute("aria-invalid"),
              "true",
            );
            assert.equal(
              await page
                .getByLabel(catalog.auth.password)
                .and(page.locator("input"))
                .getAttribute("aria-invalid"),
              "true",
            );
          } else if (state === "admin-authenticated") {
            await page
              .getByRole("heading", { name: catalog.admin.users, exact: true })
              .waitFor();
            await page
              .getByRole("button", {
                name: catalog.admin.selectUser,
                exact: true,
              })
              .first()
              .click();
            await page
              .getByRole("button", {
                name: catalog.admin.deactivate,
                exact: true,
              })
              .waitFor();
          } else if (state === "admin-recovery") {
            await page
              .getByRole("button", { name: catalog.admin.recover, exact: true })
              .click();
            await page.getByLabel(catalog.admin.newPassword).waitFor();
          } else if (
            state === "business-authenticated" ||
            state === "business-password"
          ) {
            await page
              .getByText(catalog.auth.signedIn, { exact: true })
              .waitFor();
            if (state === "business-password") {
              await page
                .getByRole("button", {
                  name: catalog.auth.changePassword,
                  exact: true,
                })
                .click();
              await page.getByLabel(catalog.auth.confirmPassword).waitFor();
            }
          } else {
            await page
              .getByRole("button", { name: catalog.auth.submit, exact: true })
              .waitFor();
            assert.ok(
              await page
                .getByRole("button", { name: catalog.auth.submit, exact: true })
                .isEnabled(),
            );
          }
          assert.equal(
            await page.locator("html").getAttribute("lang"),
            language + "-KG",
          );
          assert.equal(
            await page.locator("html").getAttribute("data-theme"),
            theme,
          );
          assert.equal(await page.locator("nextjs-portal").count(), 0);
          assert.ok(
            (await page.locator("main").innerText()).trim().length > 50,
          );
          await page.evaluate(() => document.fonts.ready);
          const font = await page.locator("main").evaluate((element) => ({
            family: getComputedStyle(element).fontFamily,
            size: getComputedStyle(element).fontSize,
            lineHeight: getComputedStyle(element).lineHeight,
          }));
          assert.match(font.family, /Inter/);
          assert.equal(font.size, "14px");
          assert.equal(font.lineHeight, "20px");
          const geometry = await page.evaluate(() => ({
            viewport: innerWidth,
            document: document.documentElement.scrollWidth,
            overflowing: Array.from(document.querySelectorAll("main *"))
              .filter((element) => {
                const rect = element.getBoundingClientRect();
                return (
                  rect.width > 0 &&
                  (rect.right > innerWidth + 1 || rect.left < -1)
                );
              })
              .map((element) => element.tagName),
          }));
          assert.ok(
            geometry.document <= geometry.viewport &&
              geometry.overflowing.length === 0,
            JSON.stringify({ state, language, theme, width, geometry }),
          );
          const field = page
            .locator("input:enabled, button:enabled, select:enabled, a[href]")
            .first();
          await field.focus();
          await page.keyboard.press("Tab");
          assert.ok(
            await page.evaluate(() => document.activeElement !== document.body),
          );
          await page.addScriptTag({ path: axePath });
          const violations = await page.evaluate(async () => {
            const result = await window.axe.run();
            return result.violations.map(({ id }) => id);
          });
          if (violations.length)
            console.error(
              JSON.stringify({ state, language, theme, width, violations }),
            );
          assert.deepEqual(
            violations,
            [],
            JSON.stringify({ state, language, theme, width }),
          );
          const output = process.env.BC_AUTH_EVIDENCE;
          if (output) {
            await mkdir(output, { recursive: true });
            await page.screenshot({
              path: join(output, `${state}-${language}-${theme}-${width}.png`),
              fullPage: true,
              mask: [
                page.locator(
                  'input[autocomplete*="password"], input[name="code"]',
                ),
              ],
            });
          }
          results.push({
            state,
            language,
            theme,
            width,
            axeViolations: 0,
            horizontalOverflow: false,
          });
        }
      }
    }
    assert.deepEqual(errors, []);
    if (process.env.BC_AUTH_EVIDENCE) {
      await writeFile(
        join(process.env.BC_AUTH_EVIDENCE, state + ".json"),
        JSON.stringify(results, null, 2),
      );
    }
    console.log(
      `Auth UI ${state}: 12 RU/KY, theme and viewport configurations; axe, keyboard and geometry PASS`,
    );
  } finally {
    page.off("pageerror", pageError);
    page.off("console", consoleError);
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(origin + route);
  }
}
