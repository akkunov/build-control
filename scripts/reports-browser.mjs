import { captureDirector } from "./director-capture.mjs";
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
      const overview = main.locator("[data-report-overview]");
      await overview.waitFor();
      await page.setViewportSize({ width: 1440, height: 960 });
      const result = (code) =>
        main.locator('[data-ready="true"] [data-result="' + code + '"]');
      const tab = (code) => main.locator('[data-code="' + code + '"]');
      await tab("R01").click();
      await result("R01").locator("[data-filters]").click();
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
      assert.equal(response.request().postDataJSON().viewRole, "DIR");
      await result("R01").locator("[data-filters]").click();
      await date.fill("");
      await submit.click();
      console.log("AT-48 production report date", language, theme, "PASS");
      await result("R01").locator("[data-report-row]").first().click();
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
      await main.locator("[data-back]").click();
      await result("R01").waitFor();
      if (language === "ru" && theme === "light") {
        await main.locator("[data-export]").click();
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
          await main.locator("[data-again]").click();
        }
        await main.locator("[data-back]").click();
        await result("R01").waitFor();
        await captureDirector(page, "R01");
        for (const report of ["R02", "R03", "R04", "R05", "R06"]) {
          const [response] = await Promise.all([
            page.waitForResponse((r) =>
              r.url().endsWith("/projects/reports/query"),
            ),
            tab(report).click(),
          ]);
          assert.equal(response.status(), 200);
          assert.equal(response.request().postDataJSON().report, report);
          await result(report).getByRole("heading").waitFor();
          await captureDirector(page, report);
        }
        await main
          .getByRole("button", { name: /INS-0101/ })
          .first()
          .click();
        await main
          .locator("#report-detail")
          .getByText(/INS-0101/)
          .first()
          .waitFor();
        await main.locator("[data-back]").click();
        await tab("R01").click();
        await result("R01").getByRole("heading").waitFor();
        console.log("OPS-20 HTTPS R01-R06, source documents, XLSX, PDF PASS");
      }
      const bell = page.locator('header a[href^="/inbox"]:visible');
      assert.equal(await bell.count(), 1);
      await bell.click();
      await main
        .getByRole("button", { name: /INS-0101/ })
        .first()
        .click();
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
      if (
        process.env.DIRECTOR_CAPTURES &&
        language === "ru" &&
        theme === "light"
      ) {
        const toggle = main.getByRole("button", {
          name: "Исключения",
          exact: true,
        });
        await toggle.click();
        const h = main.getByRole("heading", { name: "Очередь исключений" });
        await h.waitFor();
        await captureDirector(page, "exceptions", h);
        await toggle.click();
      }
      const delivery = page.waitForResponse(
        (r) =>
          r.url().endsWith("/projects/delivery") &&
          r.request().postDataJSON()?.home === "DIR",
      );
      await page.goto(origin + "/home");
      const { home: snapshot } = await (await delivery).json();
      const tasks = snapshot.tasks;
      // The operational scenarios add assignments alongside the ten demo projects.
      assert.ok(tasks.length >= 100);
      const done = tasks.filter((t) => t.completed).length;
      const awaiting = tasks
        .flatMap((t) => t.checks)
        .filter((c) => c.kind === "ACCEPT").length;
      const defects = tasks.reduce((n, t) => n + t.defects, 0);
      assert.ok(awaiting >= 10 && defects >= 10 && done >= 10);
      console.log("OPS-01 totals", tasks.length, done, awaiting, defects);
      const home = main.locator('[data-overview="DIR"]');
      const project = home
        .locator('[data-group="side"] a[href^="/projects?"][href*="&project="]')
        .first();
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
        const tools = page.locator("[data-director-tools]");
        const actions = home.locator("nav");
        const mobile = width === 390;
        assert.equal(await tools.isVisible(), mobile);
        const quick = actions.locator(":scope > a");
        assert.equal(await quick.count(), 3);
        const positions = await quick.evaluateAll((nodes) =>
          nodes.map((n) => n.getBoundingClientRect().top),
        );
        assert.equal(new Set(positions).size, 3);
        const [left, right] = await Promise.all(
          ["main", "side"].map((g) =>
            home.locator('[data-group="' + g + '"]').boundingBox(),
          ),
        );
        assert.ok(left && right);
        if (mobile) assert.ok(right.y > left.y && right.x === left.x);
        else
          assert.ok(
            left.width > right.width &&
              right.x > left.x &&
              Math.abs(left.y - right.y) < 1,
          );
        const counts = await home.locator("dd > span").allTextContents();
        assert.deepEqual(counts.slice(1), [
          String(awaiting),
          String(defects),
          language === "ru"
            ? done + " из " + tasks.length
            : tasks.length + " " + "ичинен" + " " + done,
        ]);
        assert.equal(await actions.locator("summary").isVisible(), !mobile);
        if (mobile) {
          assert.equal(await tools.locator("a").count(), 2);
          await tools.locator("summary").click();
        }
        const search = page.locator('header input[type="search"]:visible');
        await search.fill("QA-no-project-xyz");
        assert.equal(
          await home
            .locator(
              '[data-group="side"] a[href^="/projects?"][href*="&project="]',
            )
            .count(),
          0,
        );
        await home.getByRole("status").waitFor();
        await search.fill("");
        await project.waitFor();
        await search.press("Escape");
        if (mobile) {
          await tools
            .locator("input[type=search]")
            .waitFor({ state: "hidden" });
          const more = page.locator("main + nav summary");
          await more.click();
          await page
            .locator('main + nav a[href^="/brigades"]:visible')
            .first()
            .waitFor();
          const mobileNav = page.locator("main + nav");
          assert.deepEqual(
            await mobileNav
              .locator(":scope > a")
              .evaluateAll((links) => links.map((a) => a.pathname)),
            ["/home", "/projects", "/requests"],
          );
          for (const path of ["/reports", "/access", "/catalog", "/login"])
            assert.ok(
              (await mobileNav
                .locator('a[href^="' + path + '"]:visible')
                .count()) > 0,
            );
          if (dir)
            await page.screenshot({
              path: join(
                dir,
                ["More", language, theme, width].join("-") + ".png",
              ),
            });
          await more.press("Escape");
        } else {
          await actions.locator("summary").click();
          await actions
            .locator('a[href^="/reports"]:visible')
            .first()
            .waitFor();
          assert.equal(await actions.locator("details article").count(), 2);
          if (dir)
            await page.screenshot({
              path: join(
                dir,
                ["More", language, theme, width].join("-") + ".png",
              ),
            });
          await actions.locator("summary").press("Escape");
        }
        await page.evaluate(() => {
          document.activeElement?.blur();
          window.scrollTo(0, 0);
        });
        await page.mouse.move(0, 0);
        if (process.env.HOME_SHOTS)
          await page.screenshot({
            path: join(
              process.env.HOME_SHOTS,
              ["director", language, theme, width].join("-") + ".png",
            ),
          });
        const key = ["OPS-01", language, theme, width].join("-");
        if (dir) await page.screenshot({ path: join(dir, key + ".png") });
        console.log(key, "PASS");
      }
      const documentState = () =>
        page.evaluate(() => [
          performance.timeOrigin,
          document.documentElement.dataset.theme,
        ]);
      const initialDocument = await documentState();
      const side = page.locator("[data-director] > aside");
      const bottom = page.locator("main + nav");
      const panels = await page.evaluateHandle(() => [
        document.querySelector("[data-director] > aside"),
        document.querySelector("main + nav"),
      ]);
      const checkPanels = async () => {
        assert.deepEqual(await documentState(), initialDocument);
        assert.ok(
          await panels.evaluate(
            ([left, lower]) =>
              left &&
              lower &&
              left === document.querySelector("[data-director] > aside") &&
              lower === document.querySelector("main + nav"),
          ),
        );
      };
      const collapse = side.locator(":scope > button[aria-expanded]");
      await collapse.click();
      const homeTenant = new URL(
        await project.evaluate((a) => a.href),
      ).searchParams.get("tenant");
      assert.ok(homeTenant);
      await side
        .locator('a[href="/projects?tenant=' + homeTenant + '"]')
        .click();
      await main.locator("[data-project-card]").first().waitFor();
      await checkPanels();
      assert.equal(await collapse.getAttribute("aria-expanded"), "false");
      await collapse.click();
      await side.locator('a[href="/home?tenant=' + homeTenant + '"]').click();
      await project.waitFor();
      await checkPanels();
      await page.setViewportSize({ width: 390, height: 900 });
      await bottom.locator(':scope > a[href^="/projects"]').click();
      await main.locator("[data-project-card]").first().waitFor();
      await checkPanels();
      await bottom.locator("summary").click();
      await bottom.locator('a[href^="/reports"]').first().click();
      await overview.waitFor();
      await main.locator('select[name="report"]').selectOption("R01");
      await result("R01").getByRole("heading").waitFor();
      await checkPanels();
      assert.equal(await bottom.locator("details[open]").count(), 0);
      await bottom.locator(':scope > a[href^="/home"]').click();
      await project.waitFor();
      await checkPanels();
      await panels.dispose();
      await page.setViewportSize({ width: 1440, height: 960 });
      const notice = home.locator('a[href*="#notice-"]').first();
      const target = new URL(await notice.getAttribute("href"), origin);
      assert.match(target.hash, /^#notice-[A-Z_]+[a-f0-9-]+$/i);
      await notice.click();
      await page.waitForURL(target.href);
      const selectedNotice = main.locator("#notice-detail > div");
      await selectedNotice.waitFor();
      assert.equal(
        await selectedNotice.getAttribute("id"),
        target.hash.slice(1),
      );
      assert.ok(await selectedNotice.locator("p").innerText());
      assert.equal(
        await main.locator('button[aria-pressed="true"]').count(),
        1,
      );
      assert.deepEqual(await documentState(), initialDocument);
      await page.goBack();
      await project.waitFor();
      await page.goForward();
      await selectedNotice.waitFor();
      assert.deepEqual(await documentState(), initialDocument);
      await page.goBack();
      await project.waitFor();
      assert.deepEqual(await documentState(), initialDocument);
      await page.setViewportSize({ width: 390, height: 900 });
      const projectUrl = new URL(await project.getAttribute("href"), origin);
      await project.click();
      await page.waitForURL(projectUrl.href);
      await main.locator("[data-closure-tab]").waitFor();
      assert.deepEqual(await documentState(), initialDocument);
    }
}
