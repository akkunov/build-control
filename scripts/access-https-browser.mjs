import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { createRequire } from "node:module";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

export async function testAccessBrowser(browser, origin, password) {
  const sessions = [];
  try {
    for (const role of ["DIR", "ENG", "BRG", "WH"]) {
      const context = await browser.newContext();
      sessions.push(context);
      await context.addCookies([
        { name: "bc-language", value: "ru", url: origin },
      ]);
      const page = await context.newPage();
      page.on("response", (response) => {
        if (response.url() === origin + "/api/v1/auth/login")
          console.log("DIR-15 QA sign-in", role, response.status());
      });
      await page.goto(origin + "/login");
      await page
        .getByLabel(ru.auth.email)
        .fill("rbac-" + role.toLowerCase() + "@example.invalid");
      async function signIn() {
        await page
          .getByLabel(ru.auth.password)
          .and(page.locator("input"))
          .fill(password);
        const [response] = await Promise.all([
          page.waitForResponse(origin + "/api/v1/auth/login"),
          page.getByRole("button", { name: ru.auth.submit }).click(),
        ]);
        return response.status();
      }
      let status = await signIn();
      if (status === 429) {
        // These four independent browser contexts share the QA proxy's address.
        await page.getByText(ru.auth.limited, { exact: true }).waitFor();
        await delay(11000);
        status = await signIn();
      }
      assert.equal(status, 200);
      await page
        .getByText(ru.auth.signedIn, { exact: true })
        .waitFor({ timeout: 12000 });
      await page.goto(origin + "/access");
      if (role !== "DIR")
        await page.getByText(ru.access.forbidden, { exact: true }).waitFor();
    }
    const director = sessions[0].pages()[0];
    const tenantId = await director.evaluate(
      async () =>
        (await (await fetch("/api/v1/auth/session")).json()).principal
          .memberships[0].tenantId,
    );
    async function resources(context) {
      return context.pages()[0].evaluate(async (tenantId) => {
        const r = await fetch("/api/v1/auth/access/scopes", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tenantId, kind: "project" }),
        });
        if (r.status !== 200) throw new Error("Scope query failed");
        return (await r.json()).resources.map((item) => item.label);
      }, tenantId);
    }
    async function edit() {
      await director
        .locator("li")
        .filter({ hasText: "QA ENG" })
        .getByRole("button", { name: ru.access.open })
        .click();
      await director
        .getByLabel(ru.access.scope, { exact: true })
        .selectOption({ label: ru.access.project + " · QA project" });
    }
    await edit();
    await director.getByLabel(ru.access.reason).fill("QA grant");
    await director
      .getByRole("button", { name: ru.access.grant, exact: true })
      .click();
    await director.getByLabel(ru.access.search).waitFor();
    assert.deepEqual(await resources(sessions[1]), ["QA project"]);
    for (const other of sessions.slice(2))
      assert.deepEqual(await resources(other), []);
    await edit();
    await director.getByLabel(ru.access.reason).fill("QA revoke");
    await director
      .getByRole("button", { name: ru.access.revoke, exact: true })
      .click();
    await director.getByLabel(ru.access.search).waitFor();
    assert.deepEqual(await resources(sessions[1]), []);
    await director
      .getByRole("navigation")
      .getByRole("button", { name: ru.access.history, exact: true })
      .click();
    await director
      .getByText(/QA revoke/)
      .first()
      .waitFor();
    await director
      .getByRole("button", { name: ru.access.rights, exact: true })
      .click();
    await director
      .getByRole("rowheader", { name: ru.access.closeProject, exact: true })
      .waitFor();
    const evidence = process.env.BC_AUTH_EVIDENCE;
    if (evidence) await mkdir(evidence, { recursive: true });
    for (const [lang, labels] of [
      ["ru", ru.access],
      ["ky", ky.access],
    ])
      for (const theme of ["light", "dark"])
        for (const width of [390, 1440]) {
          await sessions[0].addCookies([
            { name: "bc-language", value: lang, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          await director.setViewportSize({
            width,
            height: width === 390 ? 900 : 960,
          });
          await director.reload();
          await director.getByLabel(labels.search).waitFor();
          assert.equal(
            await director.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
          await director.addScriptTag({ path: axePath });
          const audit = await director.evaluate(() =>
            window.axe.run(document, {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21aa"],
              },
            }),
          );
          assert.deepEqual(
            audit.violations.map((v) => v.id),
            [],
          );
          if (evidence)
            await director.screenshot({
              path: join(evidence, `DIR-15-${lang}-${theme}-${width}.png`),
            });
        }
    console.log(
      "DIR-15 HTTPS: four independent sessions, grant/revoke, matrix/history, 8 localized visual and axe configurations PASS",
    );
  } catch (error) {
    const frames = String(error?.stack ?? "")
      .split("\n")
      .filter(
        (line) =>
          /^\s+at /.test(line) && line.includes("access-https-browser.mjs:"),
      )
      .map((line) => line.match(/access-https-browser\.mjs:\d+:\d+/)?.[0]);
    console.error("DIR-15 QA location", frames.join(", "));
    throw error;
  } finally {
    for (const context of sessions) await context.close();
  }
}
