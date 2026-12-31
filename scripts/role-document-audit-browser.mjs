import assert from "node:assert/strict";
import { join } from "node:path";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { inspect } from "./role-materials-browser.mjs";
import { copy } from "../apps/web/src/app/audit/document-labels.ts";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const folder = process.env.DOCUMENT_AUDIT_SHOTS;
async function capture(page, tag) {
  if (!folder) return;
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
    await page.screenshot({ path: join(folder, tag + ".png") });
  } finally {
    if (extra) await page.setViewportSize(size);
  }
}

export async function checkAudit(sessions, origin, tenantId) {
  const [ctx, ...others] = sessions;
  const url = origin + "/audit?tenant=" + tenantId;
  const endpoint = origin + "/api/v1/auth/projects/audit/query";
  const page = await ctx.newPage();
  page.setDefaultTimeout(18000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400)
      console.log("Audit response", new URL(r.url()).pathname, r.status());
  });
  await page.addInitScript({ path: axePath });
  const panel = page.locator("[data-audit]");
  const event = panel.locator("[data-event]").first();
  const saved = (await ctx.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  let label = "init";
  try {
    for (const other of others) {
      const p = await other.newPage();
      try {
        if (other === others[0]) {
          await p.addInitScript({ path: axePath });
          await other.addCookies([
            { name: "bc-language", value: "ru", url: origin },
            { name: "bc-theme", value: "light", url: origin },
          ]);
        }
        await p.goto(url + "#documents");
        await p.locator('[data-audit] [data-status="forbidden"]').waitFor();
        assert.equal(await p.locator("[data-event]").count(), 0);
        if (other === others[0]) {
          for (const width of [390, 1440])
            await inspect(
              p,
              p.locator("[data-audit]"),
              "denied-ru-light",
              width,
              true,
              capture,
            );
        }
        const status = await p.evaluate(
          async ({ endpoint, tenantId }) =>
            (
              await fetch(endpoint, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ tenantId }),
              })
            ).status,
          { endpoint, tenantId },
        );
        assert.equal(status, 403);
      } finally {
        await p.close();
      }
    }
    for (const lang of ["ru", "ky"])
      for (const theme of ["light", "dark"]) {
        await ctx.addCookies([
          { name: "bc-language", value: lang, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        const l = copy[lang];
        const click = (name) =>
          panel.getByRole("button", { name, exact: true }).click();
        const shot = async (name) => {
          label = [name, lang, theme].join("-");
          console.log("Audit check", label);
          await page.mouse.move(0, 0);
          for (const width of [1440, 390])
            await inspect(page, panel, label, width, true, capture);
        };
        const sample = lang === "ru" && theme === "light";
        const load = async () => {
          // Reload the shell after changing language/theme cookies, then switch
          // views using the same link as the director.
          await page.goto(url);
          await panel.locator('a[href="#documents"]').click();
          await event.waitFor();
        };
        await load();
        assert.equal(
          await page.locator("html").getAttribute("data-theme"),
          theme,
        );
        assert.equal(await panel.locator("[data-event]").count(), 5);
        await shot("events");
        assert.doesNotMatch(
          await event.locator("time").innerText(),
          /[A-Za-z]/,
        );
        const width = await panel
          .locator("[data-export]")
          .evaluate((el) => el.getBoundingClientRect().width);
        assert.equal(width, 358);
        assert.equal(
          await event.locator("time").evaluate((el) => el.offsetHeight <= 24),
          true,
        );
        if (sample) {
          for (const width of [768, 320])
            await inspect(page, panel, "events-ru-light", width, true, capture);
          const id = await event.getAttribute("data-event");
          await panel.locator("[data-next]").click();
          await panel.locator("[data-prev]").waitFor();
          assert.notEqual(await event.getAttribute("data-event"), id);
          await panel.locator("[data-prev]").click();
          await panel.locator('[data-event="' + id + '"]').waitFor();
        }
        await panel.locator('[data-view="sections"]').click();
        await panel
          .locator('[data-view="sections"][aria-pressed="true"]')
          .waitFor();
        await shot("sections");
        await panel
          .getByRole("button", { name: /Настройки|Жөндөөлөр/ })
          .last()
          .click();
        await event.waitFor();
        await panel.locator("[data-filters]").click();
        await panel.locator("[data-filter-form]").waitFor();
        await shot("filters");
        await panel.locator('[data-filter="role"]').selectOption("DIR");
        await click(l.apply);
        await event.waitFor();
        const search = panel.getByRole("searchbox");
        await search.fill("QA revoke");
        await search.press("Enter");
        await event.filter({ hasText: "QA revoke" }).waitFor();
        await shot("search");
        const selected = await event.getAttribute("data-event");
        await event.click();
        await panel.locator("[data-detail]").waitFor();
        assert.ok(page.url().endsWith("#entry=" + selected));
        await shot("detail");
        if (sample) {
          const path = await panel
            .locator("[data-detail] a")
            .first()
            .getAttribute("href");
          assert.ok(
            path.startsWith(
              "/access?view=history&tenant=" + tenantId + "#member-",
            ),
          );
          const tab = await ctx.newPage();
          try {
            await tab.goto(origin + path);
            await tab
              .locator("[data-settings] [data-log-entry]")
              .first()
              .waitFor();
          } finally {
            await tab.close();
          }
        }
        await panel.locator("[data-history]").click();
        await event.waitFor();
        await shot("history");
        await click(l.back);
        await panel.locator("[data-detail]").waitFor();
        await click(l.back);
        await event.waitFor();
        assert.equal(await search.inputValue(), "QA revoke");
        await click(l.reset);
        await event.waitFor();
        await panel.locator("[data-export]").click();
        await panel.locator("[data-export-view]").waitFor();
        await shot("export");
        if (sample) {
          await page.route(endpoint, (route) => route.abort(), { times: 1 });
          await panel.locator("fieldset button").first().click();
          await panel.getByText(l.failed, { exact: true }).waitFor();
          for (const [suffix, signature, i] of [
            ["xlsx", "PK", 0],
            ["pdf", "%PDF", 1],
          ]) {
            const [file] = await Promise.all([
              page.waitForEvent("download"),
              panel.locator("fieldset button").nth(i).click(),
            ]);
            assert.ok(file.suggestedFilename().endsWith("." + suffix));
            const bytes = await readFile(await file.path());
            assert.equal(
              bytes.subarray(0, signature.length).toString(),
              signature,
            );
            console.log("Audit export", suffix, bytes.length);
          }
        }
        await click(l.goBack);
        await event.waitFor();
        await panel.locator("[data-period]").click();
        await panel.locator("[data-filter-form]").waitFor();
        await shot("period");
        await panel.locator('[data-date="from"]').fill("02.01.2026");
        await panel.locator('[data-date="through"]').fill("01.01.2026");
        await panel.getByRole("alert").waitFor();
        assert.equal(await panel.locator("[data-primary]").isDisabled(), true);
        await click(l.title);
        await event.waitFor();
        await search.fill("QA no such document 671328");
        await search.press("Enter");
        await panel.getByText(l.noMatch).waitFor();
        await shot("empty");
        await page.goto(url + "#entry=" + randomUUID());
        await panel.locator('[data-status="missing"]').waitFor();
        await shot("missing");
        await page.route(endpoint, (route) => route.abort(), { times: 1 });
        await page.goto(url + "#documents");
        await panel.locator('[data-status="error"]').waitFor();
        await shot("failed");
        await click(l.retry);
        await event.waitFor();
        await ctx.setOffline(true);
        try {
          await panel.locator('[data-status="offline"]').waitFor();
          assert.equal(await panel.locator("[data-event]").count(), 0);
          await shot("offline");
        } finally {
          await ctx.setOffline(false);
        }
        await event.waitFor();
        await panel.locator('[data-view="deviations"]').click();
        await panel
          .locator('[data-view="deviations"][aria-pressed="true"]')
          .waitFor();
        await shot("deviations");
      }
    assert.deepEqual(errors, []);
    console.log(
      "ROLE-AUDIT-11 HTTPS: four roles, detail, history, filters, pagination, XLSX, PDF, offline, deep links, axe PASS",
    );
  } catch (error) {
    console.log(
      "Audit failed",
      label,
      (await panel.innerText({ timeout: 1000 }).catch(() => "")).slice(0, 290),
      errors.slice(0, 2),
    );
    if (folder)
      await page.screenshot({ path: join(folder, "../audit-failed.png") });
    throw error;
  } finally {
    await page.close();
    await ctx.addCookies(saved);
  }
}
