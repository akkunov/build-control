import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { inspect } from "./role-materials-browser.mjs";

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const capture = async (page, name) => {
  if (process.env.REPORT_SHOTS)
    await page.screenshot({
      path: join(process.env.REPORT_SHOTS, name + ".png"),
    });
};
export async function checkRoleReports(contexts, origin, tenant) {
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  const base = origin + "/reports?tenant=" + tenant + "&role=";
  const failures = [];
  for (const [role, context] of Object.entries(contexts)) {
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400)
        console.log(
          "Reports response",
          role,
          r.status(),
          new URL(r.url()).pathname,
        );
    });
    page.setDefaultTimeout(12000);
    await page.addInitScript({ path: axePath });
    const panel = page.locator(
      '[data-reports="' + role + '"][data-ready="true"]',
    );
    const saved = (await context.cookies(origin)).filter((c) =>
      ["bc-language", "bc-theme"].includes(c.name),
    );
    const dir = role === "DIR",
      wh = role === "WH";
    const goBack = () => panel.locator("[data-back]:visible").first().click();
    const row = panel.locator("[data-report-row]").first();
    const withCode = (code) => panel.locator('[data-result="' + code + '"]');
    const view = (name) =>
      page.locator(
        '[data-reports="' +
          role +
          '"][data-ready="true"][data-view="' +
          name +
          '"]',
      );
    try {
      for (const language of ["ru", "ky"])
        for (const theme of ["light", "dark"]) {
          const main = language === "ru" && theme === "light";
          const sample = async (name) => {
            const tag = [role.toLowerCase(), name, language, theme].join("-");
            await page.evaluate(() => {
              document.activeElement?.blur();
              window.scrollTo(0, 0);
              document.querySelector("main")?.scrollTo(0, 0);
            });
            await page.mouse.move(0, 0);
            for (const width of [390, 768, 1440]) {
              await inspect(page, panel, tag, width, true, capture);
              if (language === "ru" && width !== 768) {
                const boxes = await panel.evaluate((el) =>
                  Object.fromEntries(
                    [
                      "[data-help]",
                      "section>div:nth-child(2)",
                      "[data-filters]",
                      "[data-rows]",
                      "[data-stock]",
                      "[data-report-overview]>div:first-child",
                      "[data-report-site]",
                      "[data-report-overview] input[type=search]",
                      "[data-result] input[type=search]",
                      "[data-report-row]",
                    ]
                      .map((k) => [
                        k,
                        el.querySelector(k)?.getBoundingClientRect(),
                      ])
                      .filter(([, b]) => b)
                      .map(([k, b]) => [
                        k,
                        [b.x, b.y, b.width, b.height].map(Math.round),
                      ]),
                  ),
                );
                console.log(
                  "Reports geometry",
                  tag + "-" + width,
                  JSON.stringify(boxes),
                );
              }
            }
          };
          await context.addCookies([
            { name: "bc-language", value: language, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          await page.goto("about:blank");
          const summary =
            dir && main
              ? page.waitForResponse(
                  (r) =>
                    r.url().endsWith("/projects/delivery") &&
                    r.request().postDataJSON()?.home === "DIR",
                )
              : null;
          assert.equal((await page.goto(base + role))?.status(), 200);
          await view("index").waitFor();
          await sample(dir ? "overview" : "index");
          if (summary) {
            const { home, items } = await (await summary).json();
            const checks = home.tasks.flatMap((t) => t.checks);
            const cards = await panel
              .locator("[data-report-overview]>div:first-child strong")
              .allTextContents();
            assert.deepEqual(cards, [
              home.tasks.length
                ? home.tasks.filter((t) => t.completed).length +
                  " из " +
                  home.tasks.length
                : "Пока нет заданий",
              String(checks.filter((c) => c.kind === "ACCEPT").length),
              String(home.tasks.reduce((sum, t) => sum + t.defects, 0)),
              String(
                items.filter((n) => !n.urgent && n.kind !== "RESOLVED").length +
                  checks.filter((c) => c.kind === "EXTRA").length,
              ),
            ]);
            console.log("Report overview matches server snapshot", cards);
            const search = panel.locator('input[type="search"]'),
              sites = panel.locator("[data-report-site]");
            const n = await sites.count();
            assert.ok(n > 0);
            await search.fill("qa-missing-site-xyz");
            assert.equal(await sites.count(), 0);
            await search.fill("");
            assert.equal(await sites.count(), n);
            const choose = panel.locator("select:not([name])");
            await choose.selectOption({ index: 1 });
            assert.equal(await sites.count(), 1);
            await choose.selectOption({ index: 0 });
            const metric = panel
              .locator("[data-report-overview]>div:first-child button")
              .first();
            await metric.click();
            assert.equal(await metric.getAttribute("aria-pressed"), "true");
            await metric.click();
            assert.equal(await sites.count(), n);
          }
          if (wh && main) {
            await panel.locator("[data-help]").click();
            await view("read").waitFor();
            await sample("guide");
            await goBack();
          }
          for (const code of dir || wh
            ? ["R01", "R02", "R03", "R04", "R05", "R06"]
            : [role === "BRG" ? "R02" : "R04"]) {
            const [r] = await Promise.all([
              page.waitForResponse(
                (r) =>
                  r.url().endsWith("/projects/reports/query") &&
                  r.request().postDataJSON().report === code,
              ),
              panel.locator('[data-code="' + code + '"]').click(),
            ]);
            assert.equal(r.status(), 200);
            assert.equal(r.request().postDataJSON().viewRole, role);
            const body = await r.json();
            assert.equal(body.director, dir);
            await withCode(code).waitFor();
            assert.equal(
              await panel.locator("[data-report-row]").count(),
              Math.min(dir ? 12 : 8, body.rows.length),
            );
            await sample(code);
            if ((dir || wh) && code === "R01") {
              assert.equal(new URL(page.url()).hash, "#R01");
              await panel.locator("[data-filters]").click();
              await view("filters").waitFor();
              await sample("filters");
              await goBack();
              assert.equal(new URL(page.url()).hash, "#R01");
              assert.ok(body.rows.length > 0);
              await row.click();
              await view("detail").waitFor();
              await panel.locator("summary").first().click();
              await panel.locator("details[open] li").first().waitFor();
              await sample("detail");
              await goBack();
              await panel.locator("[data-export]").click();
              await view("export").waitFor();
              await sample("export");
              await goBack();
              if (main) {
                if (wh) await panel.locator("button[aria-expanded]").click();
                const search = panel.locator('input[type="search"]');
                await search.fill("qa-no-material-xyz");
                assert.equal(await row.count(), 0);
                await sample("missing");
                await search.fill(body.rows[0].material);
                await row.click();
                await goBack();
                assert.equal(await search.inputValue(), body.rows[0].material);
                await search.fill("");
                const quick = panel.locator("[data-quick]");
                await quick.click();
                assert.equal(await quick.getAttribute("aria-pressed"), "true");
                await quick.click();
                await row.waitFor();
              }
            }
            if (main && wh && code === "R03") {
              await panel.locator("[data-filters]").click();
              await panel.locator('[data-date="from"]').fill("26.12.2026");
              await panel.locator('[data-date="through"]').fill("25.12.2026");
              await panel.getByRole("alert").waitFor();
              assert.ok(
                await panel.locator("form button[type=submit]").isDisabled(),
              );
              await panel.locator('[data-date="from"]').fill("");
              await panel.locator('[data-date="through"]').fill("");
              await panel
                .locator("select[name=movement]")
                .selectOption("TRANSIT");
              const [applied] = await Promise.all([
                page.waitForResponse((r) =>
                  r.url().endsWith("/projects/reports/query"),
                ),
                panel.locator("form button[type=submit]").click(),
              ]);
              assert.equal(
                applied.request().postDataJSON().movement,
                "TRANSIT",
              );
              assert.equal(applied.status(), 200);
              assert.ok(
                (await applied.json()).rows.every(
                  (x) => x.status === "TRANSIT",
                ),
              );
              await withCode(code).waitFor();
            }
            if (!dir) await goBack();
          }
          console.log("OPS-20 reports", role, language, theme, "PASS");
        }
      if (wh) {
        await page.goto(base + "WH&report=R05");
        await withCode("R05").waitFor();
        await page.goto(base + "DIR&report=R01");
        await page.locator("[data-reports] [role=alert]").waitFor();
        assert.equal(
          await page.locator("[data-report-row],[data-report-site]").count(),
          0,
        );
      }
      assert.deepEqual(errors, []);
    } catch (e) {
      await capture(page, "failed-" + role);
      console.error(
        "OPS-20",
        role,
        e,
        (await page.locator("main").innerText()).slice(0, 420),
      );
      failures.push(e);
    } finally {
      await page.close();
      for (const name of ["bc-language", "bc-theme"])
        await context.clearCookies({ name });
      await context.addCookies(saved);
    }
  }
  assert.equal(failures.length, 0, failures.map(String).join("\n"));
}
