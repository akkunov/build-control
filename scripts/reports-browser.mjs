import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
export async function testReports(page, origin) {
  const main = page.getByRole("main");
  const dir = process.env.STORAGE_SCREENSHOTS;
  for (const language of ["ru", "ky"])
    for (const theme of ["light", "dark"]) {
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.goto(origin + "/reports");
      await main.getByRole("heading", { name: /^R01/ }).waitFor();
      await page.addScriptTag({ path: axe });
      const date = main.locator('[data-date="through"]');
      assert.equal(
        await date.getAttribute("placeholder"),
        language === "ru" ? "ДД.ММ.ГГГГ" : "КК.АА.ЖЖЖЖ",
      );
      await date.fill("29.02.2025");
      await main.getByRole("alert").first().waitFor();
      assert.equal(await date.evaluate((n) => n.checkValidity()), false);
      await date.fill("29.02.2024");
      assert.equal(await date.inputValue(), "29.02.2024");
      assert.equal(
        await main.locator('input[name="through"]').inputValue(),
        "2024-02-29",
      );
      assert.equal(await date.evaluate((n) => n.checkValidity()), true);
      const submit = main.locator('form button[type="submit"]').first();
      const applied = page.waitForResponse(
        (r) =>
          r.url().endsWith("/projects/reports/query") &&
          r.request().method() === "POST",
      );
      await submit.click();
      const response = await applied;
      assert.ok(response.ok());
      assert.equal(response.request().postDataJSON().through, "2024-02-29");
      await date.fill("");
      await submit.click();
      console.log("AT-48 production report date", language, theme, "PASS");
      const detail = main.locator("summary").first();
      await detail.click();
      await main.locator("details[open] li").first().waitFor();
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        await page.evaluate(() =>
          document.fonts.ready.then(() => window.scrollTo(0, 0)),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(
          await main.evaluate(async (node) =>
            (
              await window.axe.run(node, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          ),
          [],
        );
        const key = ["OPS-20", language, theme, width].join("-");
        if (dir) await page.screenshot({ path: join(dir, key + ".png") });
        console.log(key, "PASS");
      }
      if (language === "ru" && theme === "light") {
        for (const format of ["XLSX", "PDF"]) {
          const [download] = await Promise.all([
            page.waitForEvent("download", { timeout: 95000 }),
            main.getByRole("button", { name: format, exact: true }).click(),
          ]);
          const bytes = await readFile(await download.path());
          assert.equal(
            bytes.subarray(0, 2).toString(),
            format === "XLSX" ? "PK" : "%P",
          );
          if (dir)
            await download.saveAs(join(dir, "R01." + format.toLowerCase()));
          console.log("OPS-20", format, bytes.length, "PASS");
        }
        for (const report of ["R02", "R03", "R04", "R05", "R06"]) {
          await main.locator("select[name=report]").selectOption(report);
          const [response] = await Promise.all([
            page.waitForResponse((r) =>
              r.url().endsWith("/projects/reports/query"),
            ),
            main.getByRole("button", { name: "Сформировать" }).click(),
          ]);
          assert.equal(response.status(), 200);
          await main
            .getByRole("heading", { name: new RegExp("^" + report) })
            .waitFor();
        }
        await main
          .getByText(/INS-0101/)
          .first()
          .waitFor();
        console.log("OPS-20 HTTPS R01-R06, source documents, XLSX, PDF PASS");
      }
      await page.locator('header a[href="/inbox"]').click();
      await main
        .getByText(/INS-0101/)
        .first()
        .waitFor();
      if (language === "ru" && theme === "light") {
        const row = main
          .locator("p")
          .filter({ hasText: "INS-0101" })
          .first()
          .locator("../..");
        await row.getByRole("button", { name: "Отметить прочитанным" }).click();
        await row.getByText("Прочитано", { exact: true }).waitFor();
        await page.reload();
        await row.getByText("Прочитано", { exact: true }).waitFor();
        await main
          .getByRole("heading", { name: /Эксплуатация запрещена/ })
          .waitFor();
      }
      await page.addScriptTag({ path: axe });
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        await page.evaluate(() =>
          document.fonts.ready.then(() => window.scrollTo(0, 0)),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(
          await main.evaluate(async (node) =>
            (
              await window.axe.run(node, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          ),
          [],
        );
        const key = ["OPS-21", language, theme, width].join("-");
        if (dir) await page.screenshot({ path: join(dir, key + ".png") });
        console.log(key, "PASS");
      }
      await page.goto(origin + "/home");
      const home = main.locator('[data-overview="DIR"]');
      const project = home.locator('a[href*="&project="]').first();
      await project.waitFor();
      for (const width of [390, 1440]) {
        await page.setViewportSize({
          width,
          height: width === 390 ? 900 : 960,
        });
        await page.evaluate(() =>
          document.fonts.ready.then(() => window.scrollTo(0, 0)),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        const key = ["OPS-01", language, theme, width].join("-");
        if (dir) await page.screenshot({ path: join(dir, key + ".png") });
        console.log(key, "PASS");
      }
      await project.click();
      await main.locator("[data-closure-tab]").waitFor();
    }
}
