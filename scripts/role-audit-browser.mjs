import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { inspect } from "./role-materials-browser.mjs";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
export async function checkAudit(sessions, origin, tenantId) {
  const path = origin + "/api/v1/auth/access/journal";
  for (const context of sessions.slice(1)) {
    for (const mode of ["page", "export"]) {
      const status = await context.pages()[0].evaluate(
        async ({ path, tenantId, mode }) =>
          (
            await fetch(path, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                tenantId,
                mode,
                format: "XLSX",
                language: "ru",
              }),
            })
          ).status,
        { path, tenantId, mode },
      );
      assert.equal(status, 403);
    }
  }
  const ctx = sessions[0],
    page = await ctx.newPage();
  await page.addInitScript({ path: axe });
  const root = page.locator("[data-audit]");
  page.setDefaultTimeout(13000);
  page.on("response", (r) => {
    if (r.status() >= 400)
      console.log("Audit HTTP", r.status(), new URL(r.url()).pathname);
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const saved = (await ctx.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  try {
    for (const lang of ["ru", "ky"])
      for (const theme of ["light", "dark"])
        for (const width of [390, 1440]) {
          await ctx.addCookies([
            { name: "bc-language", value: lang, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          await page.setViewportSize({
            width,
            height: width === 390 ? 900 : 960,
          });
          const shot = async (name) => {
            console.log("Audit", name, lang, theme, width);
            const layout = await inspect(
              page,
              root,
              "audit" + name + "-" + lang + "-" + theme,
              width,
              true,
              async (p, tag) => {
                if (!process.env.AUDIT_SHOTS) return;
                const size = p.viewportSize(),
                  extra = await p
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
                    await p.setViewportSize({
                      ...size,
                      height: size.height + extra,
                    });
                  await p.screenshot({
                    path: join(process.env.AUDIT_SHOTS, tag + ".png"),
                  });
                } finally {
                  if (extra) await p.setViewportSize(size);
                }
              },
            );
            if (name === "list") {
              const tabs = layout.find(([k]) => k === "[data-tabs]");
              assert.equal(tabs[1], width === 390 ? 16 : 256);
              assert.equal(tabs[3], width === 390 ? 358 : 1152);
              if (lang === "ru")
                assert.deepEqual(
                  tabs.slice(1),
                  width === 390 ? [16, 196, 358, 44] : [256, 173, 1152, 44],
                );
            }
          };
          const ready = () => root.locator("[data-entry]").first().waitFor();
          const go = async () => {
            await page.goto(origin + "/audit?tenant=" + tenantId);
            await ready();
          };
          await go();
          await shot("list");
          if (lang === "ru" && theme === "light") {
            const entries = root.locator("[data-entry]");
            const firstId = await entries.first().getAttribute("data-entry");
            await root.locator("[data-pager] button").last().click();
            await root.locator("[data-pager] button").first().waitFor();
            assert.notEqual(
              await entries.first().getAttribute("data-entry"),
              firstId,
            );
            await shot("page2");
            await root.locator("[data-pager] button").first().click();
            await root.locator('[data-entry="' + firstId + '"]').waitFor();
            await root.locator("[data-period]").click();
            await root.locator('[data-date="from"]').fill("31.12.2026");
            await root.locator('[data-date="to"]').fill("01.12.2026");
            await root.locator("button[type=submit]").click();
            await root.getByRole("alert").waitFor();
            await shot("period");
            await go();
            await page.route(path, (route) => route.abort("failed"), {
              times: 1,
            });
            await page.reload();
            await root.getByRole("alert").waitFor();
            await shot("retry");
            await root.getByRole("button", { name: ru.access.retry }).click();
            await ready();
          }
          await root.locator("[data-entry]").first().click();
          await root.locator("[data-detail]").waitFor();
          await shot("detail");
          if (lang === "ru" && theme === "light") {
            assert.match(page.url(), /#event-[0-9a-f-]{36}$/);
            await page.reload();
            await root.locator("[data-detail]").waitFor();
            await root.locator("details summary").last().click();
            await shot("record");
            assert.match(
              await root
                .locator("[data-detail] a")
                .first()
                .getAttribute("href"),
              /view=history.*#member-/,
            );
          }
          await root.locator("[data-chain]").click();
          await ready();
          await shot("chain");
          await go();
          await root.locator("[data-entry]").nth(1).click();
          await root.locator("[data-policies] summary").click();
          await root.getByText("QA remove rule", { exact: true }).waitFor();
          await shot("conditions");
          await go();
          await root.locator("[data-filter]").click();
          await shot("filters");
          await root.locator("select[name=role]").selectOption("DIR");
          await root.locator("select[name=section]").selectOption("settings");
          await root.locator("button[type=submit]").click();
          await ready();
          await shot("filtered");
          await root.locator("[data-download]").click();
          await shot("export");
          if (width === 1440 && theme === "light") {
            for (const format of ["XLSX", "PDF"]) {
              const [file] = await Promise.all([
                page.waitForEvent("download"),
                root.locator('[data-format="' + format + '"]').click(),
              ]);
              const bytes = await readFile(await file.path());
              assert.ok(bytes.length > 500);
              assert.ok(
                bytes
                  .toString("ascii", 0, 4)
                  .startsWith(format === "PDF" ? "%PDF" : "PK"),
              );
            }
          }
          await go();
          const tabs = root.locator("[data-tabs] button");
          await tabs.nth(2).click();
          await root.locator("[data-area=settings]").waitFor();
          await shot("areas");
          await root.locator("[data-area=settings]").click();
          await ready();
          await tabs.nth(1).click();
          await root
            .locator("[data-tabs] button[aria-pressed=true]")
            .nth(0)
            .waitFor();
          await root.locator("a[href*='/requests?']").first().waitFor();
          await shot("deviations");
          await tabs.first().click();
          await ready();
          const search = root.getByRole("searchbox");
          await search.fill("QA-NO-DOCUMENT-404");
          await search.press("Enter");
          await root.locator("input[value='QA-NO-DOCUMENT-404']").waitFor();
          assert.equal(await root.locator("[data-entry]").count(), 0);
          await shot("empty");
          if (lang === "ru" && theme === "light" && width === 390) {
            await go();
            for (const w of [320, 768])
              await inspect(page, root, "auditlist-ru-light", w, true);
            await ctx.setOffline(true);
            try {
              await root
                .getByText(ru.access.offline, { exact: true })
                .waitFor();
              assert.equal(await root.locator("[data-entry]").count(), 0);
              await shot("offline");
            } finally {
              await ctx.setOffline(false);
            }
            await ready();
          }
        }
    assert.deepEqual(errors, []);
    console.log(
      "Audit four roles, HTTPS, RU/KY, Light/Dark, axe, offline, Excel and PDF PASS",
    );
  } catch (error) {
    if (process.env.AUDIT_SHOTS)
      await page.screenshot({
        path: join(process.env.AUDIT_SHOTS, "failed.png"),
      });
    console.error("Audit failure", String(error).slice(0, 550));
    throw error;
  } finally {
    await page.close();
    await ctx.addCookies(saved);
  }
}
