import assert from "node:assert/strict";
import { join } from "node:path";
import { createRequire } from "node:module";
import { inspect } from "./role-materials-browser.mjs";
import { settingsLabels } from "../apps/web/src/app/access/labels.ts";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
export async function settingsShot(
  page,
  name,
  lang = "ru",
  theme = "light",
  width = 1440,
) {
  const frame = page.locator("[data-settings]");
  await frame.waitFor();
  if (!(await page.evaluate(() => !!window.axe)))
    await page.addScriptTag({ path: axePath });
  console.log("Settings", name, lang, theme, width);
  return inspect(
    page,
    frame,
    name + "-" + lang + "-" + theme,
    width,
    true,
    async (p, tag) => {
      const folder = process.env.SETTINGS_SHOTS;
      if (!folder) return;
      const size = p.viewportSize();
      const extra = await p
        .getByRole("main")
        .evaluate((el) =>
          Math.max(
            0,
            el.scrollHeight - el.clientHeight,
            document.documentElement.scrollHeight - innerHeight,
          ),
        );
      try {
        // Extend only the captured image. Axe runs at the original viewport.
        if (extra)
          await p.setViewportSize({ ...size, height: size.height + extra });
        await p.screenshot({ path: join(folder, tag + ".png") });
      } finally {
        if (extra) await p.setViewportSize(size);
      }
    },
  );
}
export async function checkSettings(page, origin, lang, theme, width) {
  const l = settingsLabels[lang],
    nav = (lang === "ru" ? ru : ky).access;
  const main = page.locator("[data-settings]");
  const tab = (name) => main.locator('[data-tab="' + name + '"]').click();
  const click = (name) =>
    main.getByRole("button", { name, exact: true }).click();
  const shot = (name) => settingsShot(page, name, lang, theme, width);
  const search = main.getByLabel(nav.search);
  try {
    await search.waitFor();
    const geometry = await shot("people");
    const tabs = geometry.find(([k]) => k === "[data-tabs]");
    assert.equal(tabs[1], width === 390 ? 16 : 256);
    assert.equal(tabs[3], width === 390 ? 358 : 1152);
    await search.fill("QA ENG");
    assert.equal(await main.locator("[data-people] li").count(), 1);
    await search.fill("no-match-327");
    await main.getByText(l.noMatch).waitFor();
    await shot("empty");
    await click(nav.reset);
    await main.getByLabel(nav.role, { exact: true }).selectOption("ENG");
    await main
      .getByLabel(nav.status, { exact: true })
      .selectOption("unassigned");
    await main
      .locator("[data-people] li")
      .filter({ hasText: "QA ENG" })
      .waitFor();
    await click(nav.reset);
    await click(l.missing);
    await main.getByText(l.admin, { exact: false }).waitFor();
    await click(l.people);
    await tab("roleTitle");
    await shot("rights");
    await main.getByRole("button", { name: new RegExp(l.compareAll) }).click();
    assert.equal(await main.getByRole("rowheader").count(), 36);
    await main.getByLabel(nav.action, { exact: true }).selectOption("3");
    await main
      .getByRole("rowheader", { name: nav.crossProject, exact: true })
      .waitFor();
    await shot("comparison");
    await click(l.roleTitle);
    await tab("policyTitle");
    await shot("rules");
    await main
      .getByRole("button", { name: new RegExp(l.check) })
      .first()
      .click();
    const calc = main.locator("[data-calculator]");
    for (const [k, v] of Object.entries({
      baseline: "50",
      absolute: "60",
      percent: "10",
      used: "20",
      quantity: "36",
    }))
      await calc.locator('[name="' + k + '"]').fill(v);
    await click(l.run);
    assert.equal(await main.locator("[data-cap]").innerText(), "55");
    assert.equal(await main.locator("[data-left]").innerText(), "35");
    await main.getByText(l.review, { exact: true }).waitFor();
    await shot("limit");
    await calc.locator('[name="percent"]').fill("0");
    await click(l.run);
    await main.getByText(l.zero, { exact: true }).waitFor();
    await click(nav.policyTitle);
    await tab("logTitle");
    await main.locator("[data-log-entry] summary").first().click();
    await main.getByText("QA revoke", { exact: true }).first().waitFor();
    await shot("journal");
    await tab("people");
    await main.locator("[data-pick]").click();
    await main
      .locator("[data-people] li")
      .filter({ hasText: "QA ENG" })
      .getByRole("button")
      .click();
    await main
      .getByLabel(nav.scope, { exact: true })
      .selectOption({ label: nav.project + " · QA project" });
    await click(nav.add);
    await main
      .getByRole("combobox", { name: l.materialName, exact: true })
      .or(main.getByRole("alert"))
      .first()
      .waitFor({ timeout: 9000 });
    assert.equal(await main.getByRole("alert").count(), 0);
    await main
      .getByLabel(l.materialName, { exact: true })
      .waitFor({ timeout: 2500 });
    await shot("conditions");
    await click(nav.remove);
    await main.getByLabel(nav.reason, { exact: true }).fill("QA review only");
    await click(l.next);
    await main.locator("[data-confirm]").waitFor();
    await shot("review");
    await click(l.cancel);
    await main.getByText(l.direct, { exact: true }).waitFor();
    await shot("profile");
    await click(l.people);
    assert.equal(
      await page.evaluate(() => document.documentElement.dataset.theme),
      theme,
    );
    assert.equal(new URL(page.url()).origin, origin);
  } catch (error) {
    if (process.env.SETTINGS_SHOTS)
      await page.screenshot({
        path: join(
          process.env.SETTINGS_SHOTS,
          "../failed-" + lang + "-" + theme + "-" + width + ".png",
        ),
      });
    console.error(
      "Settings check failed",
      lang,
      theme,
      width,
      error.name,
      String(error.message).slice(0, 370),
    );
    throw error;
  }
}

export async function checkRetry(page, origin) {
  const path = origin + "/api/v1/auth/access/assignment";
  const confirm = page.locator("[data-confirm]");
  const keys = [];
  // Fail the first HTTP attempt without changing the disposable server or the session.
  async function handle(route) {
    keys.push(route.request().postDataJSON().commandKey);
    if (keys.length === 1) await route.abort("failed");
    else await route.continue();
  }
  await page.route(path, handle);
  try {
    await confirm.click();
    await page
      .getByText(settingsLabels.ru.retryCommand, { exact: true })
      .waitFor({ timeout: 7500 });
    await settingsShot(page, "retry");
    const response = page.waitForResponse((r) => r.url() === path);
    await confirm.click();
    assert.equal((await response).status(), 200);
    assert.equal(keys.length, 2);
    assert.ok(keys[0] && keys[0] === keys[1]);
    console.log(
      "DIR-15 interrupted request and confirmed retry with identical command key PASS",
    );
  } finally {
    await page.unroute(path, handle);
  }
}
export async function checkOffline(page, origin) {
  const main = page.locator("[data-settings]");
  await page.goto(origin + "/access");
  await main.getByLabel(ru.access.search).waitFor();
  await settingsShot(page, "people", "ru", "light", 768);
  await settingsShot(page, "people", "ru", "light", 320);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.context().setOffline(true);
  try {
    await main
      .getByText(ru.access.offline, { exact: true })
      .waitFor({ timeout: 7000 });
    assert.equal(await main.getByText("QA ENG", { exact: true }).count(), 0);
    await settingsShot(page, "offline", "ru", "light", 390);
  } finally {
    await page.context().setOffline(false);
  }
  await main.getByLabel(ru.access.search).waitFor();
  await main.getByText("QA ENG", { exact: true }).waitFor();
  console.log(
    "DIR-15 offline hides records, online rereads the director directory PASS",
  );
}
