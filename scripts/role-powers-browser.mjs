import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { inspect } from "./role-materials-browser.mjs";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
async function capture(page, tag) {
  if (!process.env.POWERS_SHOTS) return;
  const size = page.viewportSize();
  const extra = await page
    .getByRole("main")
    .evaluate((el) =>
      Math.max(
        0,
        el.scrollHeight - el.clientHeight,
        document.documentElement.scrollHeight - innerHeight,
      ),
    );
  try {
    if (extra)
      await page.setViewportSize({ ...size, height: size.height + extra });
    await page.screenshot({
      path: join(process.env.POWERS_SHOTS, tag + ".png"),
    });
  } finally {
    if (extra) await page.setViewportSize(size);
  }
}
export async function checkPowers(sessions, origin, tenantId) {
  const path = origin + "/api/v1/auth/access/powers";
  for (const [idx, ctx] of sessions.entries()) {
    const status = await ctx.pages()[0].evaluate(
      async ({ path, tenantId }) =>
        (
          await fetch(path, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ tenantId }),
          })
        ).status,
      { path, tenantId },
    );
    console.log("Powers HTTPS", idx, status);
    assert.equal(status, idx === 1 ? 200 : 403);
  }
  const ctx = sessions[1],
    page = await ctx.newPage();
  const saved = (await ctx.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  const url = origin + "/powers?tenant=" + tenantId;
  await page.addInitScript({ path: axe });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  const root = page.locator("[data-powers]");
  const ready = (screen) =>
    page.locator('[data-powers="' + screen + '"]').waitFor();
  const tab = (name) => root.locator('[data-tab="' + name + '"]').click();
  const go = async () => {
    await page.goto(url);
    await ready("projects");
  };
  const first = () => root.locator("[data-sites] button").first().click();
  try {
    for (const [lang, l] of [
      ["ru", ru],
      ["ky", ky],
    ])
      for (const theme of ["light", "dark"])
        for (const width of [390, 1440]) {
          await ctx.addCookies([
            { name: "bc-language", value: lang, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          const shot = async (name) => {
            console.log("Powers", lang, theme, width, name);
            return inspect(
              page,
              root,
              "powers" + name + "-" + lang + "-" + theme,
              width,
              true,
              capture,
            );
          };
          await page.setViewportSize({
            width,
            height: width === 390 ? 900 : 960,
          });
          await go();
          await root
            .getByRole("heading", { name: l.navigation.powers, exact: true })
            .waitFor();
          assert.equal(
            await page.locator("html").getAttribute("data-theme"),
            theme,
          );
          const layout = await shot("main");
          const tabs = layout.find(([key]) => key === "[data-tabs]");
          assert.equal(tabs[1], width === 390 ? 16 : 256);
          assert.equal(tabs[3], width === 390 ? 358 : 1152);
          if (lang === "ru")
            assert.deepEqual(
              tabs.slice(1),
              width === 390 ? [16, 196, 358, 50] : [256, 173, 1152, 48],
            );
          await first();
          await ready("site");
          await shot("site");
          await root.locator("[data-check]").click();
          await ready("actions");
          await root
            .getByRole("button", { name: l.access.approveDemand, exact: true })
            .click();
          await ready("action");
          await shot("noDoc");
          await go();
          const events = page.waitForResponse(
            (r) =>
              r.url() === path && r.request().postDataJSON().history === true,
          );
          await tab("history");
          await ready("history");
          const { history } = await (await events).json();
          const expectedDay = new Intl.DateTimeFormat(lang + "-KG", {
            timeZone: "Asia/Bishkek",
            dateStyle: "long",
          }).format(new Date(history[0].at));
          assert.equal(
            await root.locator("h2").first().innerText(),
            expectedDay,
          );
          assert.match(
            await root.locator("summary small").first().innerText(),
            /^\d{2}:\d{2} · /,
          );
          await root.locator("details summary").first().click();
          await shot("history");
          await root.locator("select").last().selectOption("RESPONSIBLE");
          await root
            .locator('select option[value="RESPONSIBLE"]:checked')
            .waitFor({ state: "attached" });
          assert.equal(await root.locator("details").count(), 1);
          await tab("actions");
          await ready("actions");
          await shot("actions");
          await root.getByRole("searchbox").fill(l.access.acceptWork);
          await root
            .getByRole("button", { name: new RegExp(l.access.acceptWork) })
            .click();
          await ready("action");
          await shot("role");
          await root.locator("[data-primary]").click();
          await ready("check");
          await shot("check");
          await first();
          await ready("action");
          await root
            .getByRole("link")
            .filter({ visible: true })
            .first()
            .waitFor();
          if (lang === "ru" && theme === "light") {
            await go();
            await tab("actions");
            await ready("actions");
            await root.getByRole("searchbox").fill("ZZ-404");
            await shot("empty");
            await go();
            await root
              .getByRole("button", { name: "Как проверить лимит" })
              .click();
            await ready("help");
            for (const [name, value] of Object.entries({
              baseline: "50",
              absolute: "60",
              percent: "10",
              used: "20",
              quantity: "35",
            }))
              await root.locator("input[name=" + name + "]").fill(value);
            await root.locator('button[type="submit"]').click();
            assert.equal(await root.locator("[data-left]").textContent(), "35");
            await shot("limit");
            await root.locator("input[name=quantity]").fill("36");
            await root.locator('button[type="submit"]').click();
            await root
              .getByText("Нужно согласование", { exact: true })
              .waitFor();
            await shot("above");
            // One lost response recovers automatically. Two consecutive
            // failures must still expose the explicit retry control.
            let failures = 0;
            await page.route(
              path,
              (r) => {
                failures++;
                return r.abort("failed");
              },
              { times: 2 },
            );
            await page.reload();
            await ready("error");
            assert.equal(failures, 2);
            await shot("retry");
            await root.getByRole("button", { name: ru.access.retry }).click();
            await ready("projects");
            if (width === 390) {
              for (const w of [320, 768])
                await inspect(
                  page,
                  root,
                  "powersmain-ru-light",
                  w,
                  true,
                  capture,
                );
              await ctx.setOffline(true);
              try {
                await ready("offline");
                assert.equal(await root.locator("[data-sites]").count(), 0);
                await shot("offline");
              } finally {
                await ctx.setOffline(false);
              }
              await ready("projects");
            }
            await page.goto(origin + "/home?tenant=" + tenantId + "&role=ENG");
            const entry =
              width === 390
                ? page.locator("header")
                : page.getByRole("navigation").filter({ visible: true });
            await entry
              .getByRole("link", {
                name: new RegExp("^" + l.navigation.powers),
              })
              .click();
            await ready("projects");
          }
        }
    assert.deepEqual(errors, []);
    console.log(
      "ROLE-POWERS-12 HTTPS four roles, action and history filters, limits, offline, retry, axe PASS",
    );
  } catch (e) {
    console.error("Powers", String(e).slice(0, 650));
    if (process.env.POWERS_SHOTS)
      await page.screenshot({
        path: join(process.env.POWERS_SHOTS, "failed.png"),
      });
    throw e;
  } finally {
    await page.close();
    await ctx.addCookies(saved);
  }
}

export async function checkDemandPreview(
  ctx,
  origin,
  tenantId,
  docId,
  projectName,
  planId,
) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  await page.addInitScript({ path: axe });
  const root = page.locator("[data-powers]");
  const saved = (await ctx.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  try {
    for (const [lang, l] of [
      ["ru", ru],
      ["ky", ky],
    ])
      for (const theme of ["light", "dark"]) {
        await ctx.addCookies([
          { name: "bc-language", value: lang, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        const site = root
          .locator("[data-sites] button")
          .filter({ hasText: projectName });
        if (lang === "ru") {
          await page.goto(origin + "/powers?tenant=" + tenantId);
          await site.click();
          await root
            .getByRole("button", { name: l.access.assignCrews, exact: true })
            .click();
          await root
            .getByRole("button", { name: new RegExp(planId.slice(0, 8)) })
            .click();
          const plan = root.locator('[data-document="AVAILABLE"]');
          await plan.waitFor();
          assert.ok((await plan.innerText()).includes("20 м²"));
          for (const w of [390, 1440])
            await inspect(
              page,
              root,
              "powersplan-" + lang + "-" + theme,
              w,
              true,
              capture,
            );
        }
        await page.goto(origin + "/powers?tenant=" + tenantId);
        await site.click();
        await root
          .getByRole("button", { name: l.access.approveDemand, exact: true })
          .click();
        await root
          .getByRole("button", { name: new RegExp(docId.slice(0, 8)) })
          .click();
        await root.locator('[data-document="EXCESS"]').waitFor();
        for (const w of [390, 1440])
          await inspect(
            page,
            root,
            "powersdemand-" + lang + "-" + theme,
            w,
            true,
            capture,
          );
        const work = root.getByRole("link").first();
        assert.ok(
          (await work.getAttribute("href")).includes(
            "document=" + docId + "#requests",
          ),
        );
        await work.click();
        const target = page.locator(
          '[data-supply="materials"][data-ready=true]',
        );
        await target
          .locator('input[type=search][value="' + docId + '"]')
          .first()
          .waitFor();
        assert.equal(
          await target.locator("input[type=search]").first().inputValue(),
          docId,
        );
        await target
          .locator("summary")
          .filter({ hasText: docId.slice(0, 8) })
          .first()
          .click();
        await target
          .getByText("Дополнительный объём работ", { exact: true })
          .first()
          .waitFor();
      }
    console.log(
      "ROLE-POWERS-12 HTTPS own request 66 vs 60, EXCESS, scoped source PASS",
    );
  } finally {
    await page.close();
    await ctx.addCookies(saved);
  }
}

export async function checkEmptyPowers(sessions, origin, tenantId) {
  for (const [idx, screen] of [
    [0, "wrongRole"],
    [1, "projects"],
  ]) {
    const page = await sessions[idx].newPage();
    try {
      await page.addInitScript({ path: axe });
      const response = await page.goto(origin + "/powers?tenant=" + tenantId);
      assert.equal(response.status(), 200);
      const root = page.locator('[data-powers="' + screen + '"]');
      await root.waitFor();
      assert.equal(await root.locator("[data-sites]").count(), 0);
      if (idx === 1)
        await root
          .getByText("Нет назначений на активных объектах", { exact: true })
          .waitFor();
      for (const width of [390, 1440])
        await inspect(
          page,
          root,
          idx === 1 ? "powersmissing-ru-light" : "powersforbidden-ru-light",
          width,
          true,
          capture,
        );
    } finally {
      await page.close();
    }
  }
}
