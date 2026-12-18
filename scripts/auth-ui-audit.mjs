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
  const denied = state === "admin-denied";
  const offline = state === "business-offline";
  const expired = state === "business-expired";
  const connected = state === "business-connected";
  const interrupted = denied || offline || expired || connected;
  const savedCookie = (await context.cookies(origin)).find(
    ({ name }) =>
      name ===
      (denied
        ? "__Secure-build-control-admin.session_token"
        : "__Secure-build-control.session_token"),
  );
  if (interrupted) assert.ok(savedCookie);
  const results = [];
  const errors = [];
  const pageError = () => errors.push("renderer error");
  const consoleError = (message) => {
    const expectedAnonymous = [
      "business-anonymous",
      "business-validation",
      "admin-anonymous",
      "admin-recovery",
      "admin-denied",
      "business-expired",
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
    if (
      denied &&
      message.location().url === origin + "/api/v1/admin-auth/directory" &&
      /Failed to load resource.*403/.test(message.text())
    )
      return;
    if (["error", "warning"].includes(message.type()))
      errors.push("console " + message.type());
  };
  page.on("pageerror", pageError);
  page.on("console", consoleError);
  let current;
  try {
    for (const [language, catalog] of Object.entries({ ru, ky })) {
      for (const theme of ["light", "dark"]) {
        await context.addCookies([
          { name: "bc-language", value: language, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        for (const width of interrupted
          ? [320, 390, 768, 1440]
          : [320, 390, 1440]) {
          current = { state, language, theme, width };
          await page.setViewportSize({
            width,
            height: interrupted && width === 1440 ? 960 : 900,
          });
          assert.equal((await page.goto(origin + route))?.status(), 200);
          assert.equal(page.url(), origin + route);
          assert.equal(await page.title(), catalog.common.title);
          if (interrupted) {
            await prepareInterruption(page, origin, state, catalog);
          } else if (state.endsWith("-insecure")) {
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
            // UUID order can put a deactivated integration fixture first.
            const employee = page.getByRole("listitem").filter({
              has: page.getByText("e2e@example.invalid", { exact: true }),
            });
            await employee
              .getByText(catalog.admin.active, { exact: true })
              .waitFor();
            await employee
              .getByRole("button", {
                name: catalog.admin.selectUser,
                exact: true,
              })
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
          if (interrupted) {
            assert.ok(
              await page
                .getByRole("heading")
                .evaluate((el) => el === document.activeElement),
            );
          } else await field.focus();
          await page.keyboard.press("Tab");
          assert.ok(
            await page.evaluate(() => document.activeElement !== document.body),
          );
          if (interrupted)
            assert.ok(
              await field.evaluate((el) => el === document.activeElement),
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
          if (interrupted) {
            await page.keyboard.press("Enter");
            if (offline) {
              await page
                .getByText(catalog.auth.offlineTitle, { exact: true })
                .waitFor();
              await context.setOffline(false);
              await page
                .getByText(catalog.auth.connected, { exact: true })
                .waitFor();
              await page
                .getByRole("button", { name: catalog.auth.home, exact: true })
                .click();
            }
            if (denied || expired) {
              await page
                .getByRole("button", {
                  name: catalog.auth.submit,
                  exact: true,
                  disabled: false,
                })
                .waitFor();
              assert.equal(
                await page
                  .getByText(catalog.auth.signedIn, { exact: true })
                  .count(),
                0,
              );
              assert.equal(
                await page
                  .getByRole("heading", {
                    name: catalog.admin.users,
                    exact: true,
                  })
                  .count(),
                0,
              );
              await context.addCookies([savedCookie]);
            } else {
              await page
                .getByText(catalog.auth.signedIn, { exact: true })
                .waitFor();
            }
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
      `Auth UI ${state}: ${results.length} RU/KY, theme and viewport configurations; axe, keyboard and geometry PASS`,
    );
  } catch (error) {
    // Playwright errors can include form contents. Log only safe dimensions.
    console.error(
      JSON.stringify({
        ...current,
        timeout: error?.name === "TimeoutError",
        line: error?.stack?.match(/auth-ui-audit\.mjs:(\d+)/)?.[1],
        activeTag: await page
          .evaluate(() => document.activeElement?.tagName)
          .catch(() => null),
        errors,
      }),
    );
    throw new Error("Auth UI audit failed");
  } finally {
    page.off("pageerror", pageError);
    page.off("console", consoleError);
    if (interrupted) await context.setOffline(false);
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(origin + route);
  }
}

async function prepareInterruption(page, origin, state, { auth, admin }) {
  const context = page.context();
  if (state === "admin-denied") {
    await page
      .getByRole("heading", { name: admin.users, exact: true })
      .waitFor();
    await context.clearCookies({
      name: "__Secure-build-control-admin.session_token",
    });
    const [response] = await Promise.all([
      page.waitForResponse(origin + "/api/v1/admin-auth/directory"),
      page.getByRole("button", { name: admin.refresh, exact: true }).click(),
    ]);
    assert.equal(response.status(), 403);
    assert.deepEqual(await response.json(), { error: "DENIED" });
    await page
      .getByRole("heading", { name: auth.deniedTitle, exact: true })
      .waitFor();
    assert.equal(await page.getByRole("listitem").count(), 0);
  } else {
    await page.getByText(auth.signedIn, { exact: true }).waitFor();
    await context.setOffline(true);
    await page.getByText(auth.offlineTitle, { exact: true }).waitFor();
    if (state !== "business-offline") {
      const expired = state === "business-expired";
      if (expired)
        await context.clearCookies({
          name: "__Secure-build-control.session_token",
        });
      const [response] = await Promise.all([
        page.waitForResponse(origin + "/api/v1/auth/session"),
        context.setOffline(false),
      ]);
      assert.equal(response.status(), expired ? 401 : 200);
      await page
        .getByText(expired ? auth.expired : auth.connected, { exact: true })
        .waitFor();
    }
  }
  assert.equal(
    await page.locator("main form, main input, main select").count(),
    0,
  );
  assert.doesNotMatch(
    await page.locator("main").innerText(),
    /@example|Browser QA|tenantId|DENIED|FORBIDDEN/i,
  );
}
