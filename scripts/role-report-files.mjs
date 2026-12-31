import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { inspect } from "./role-materials-browser.mjs";

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const capture = async (page, name) => {
  if (process.env.REPORT_SHOTS)
    await page.screenshot({
      path: join(process.env.REPORT_SHOTS, name + ".png"),
    });
};

// Runs after the keeper and director have recorded independent measurements.
export async function checkWarehouseFiles(context, origin, tenant) {
  const page = await context.newPage();
  const errors = [],
    issues = [];
  const saved = (await context.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      issues.push(
        m
          .text()
          .replace(/https?:\/\/\S+/g, "[URL]")
          .slice(0, 110),
      );
  });
  page.setDefaultTimeout(18000);
  await page.addInitScript({ path: axePath });
  const view = (name) =>
    page.locator(
      '[data-reports="WH"][data-ready="true"][data-view="' + name + '"]',
    );
  const result = view("result"),
    files = view("export"),
    detail = view("detail");
  const query = () =>
    page.waitForResponse((r) => r.url().endsWith("/projects/reports/query"));
  const shot = async (el, name, width = 390) => {
    await el.waitFor();
    await el.evaluate((node) => {
      node.closest("main")?.scrollTo(0, 0);
      window.scrollTo(0, 0);
    });
    await page.mouse.move(0, 0);
    await inspect(page, el, "wh-" + name + "-ru-light", width, true, capture);
  };
  const back = (el) => el.locator("[data-back]:visible").first().click();
  const codes = [];
  try {
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    const base = origin + "/reports?tenant=" + tenant + "&role=WH";
    await page.goto(base);
    await view("index").waitFor();
    assert.equal(new URL(page.url()).pathname, "/reports");
    assert.match(await page.title(), /BUILD CONTROL/i);
    assert.equal(await view("index").locator("[data-code]").count(), 6);
    await shot(view("index"), "compact", 320);
    for (const code of ["R01", "R02", "R03", "R04", "R05", "R06"]) {
      // Returning to the catalog issues its own R01 query.
      await view("index").waitFor();
      const [response] = await Promise.all([
        query(),
        view("index")
          .locator('[data-code="' + code + '"]')
          .click(),
      ]);
      const body = await response.json();
      assert.equal(response.status(), 200);
      assert.equal(body.report, code);
      assert.match(body.snapshot, /^[\da-f]{64}$/);
      await result.waitFor();
      if (!body.rows.length) {
        assert.ok(await result.locator("[data-export]").isDisabled());
        assert.ok(
          !["R01", "R03", "R05"].includes(code),
          code + " fixture missing",
        );
        console.log("ROLE-REPORTS-16", code, "empty state, no export PASS");
        await back(result);
        continue;
      }
      codes.push(code);
      if (code === "R01") {
        await result.locator("[data-filters]").click();
        const form = view("filters");
        await form.locator('[data-date="through"]').fill("29.02.2020");
        await form.locator('input[name="throughTime"]').fill("15:41:20");
        await shot(form, "cutoff");
        const [at] = await Promise.all([
          query(),
          form.locator('button[type="submit"]').click(),
        ]);
        assert.equal((await at.json()).asOf, "2020-02-29T09:41:20.999999Z");
        await result
          .getByText(/29\.02\.2020 15:41:20/)
          .first()
          .waitFor();
        assert.ok(await result.locator("[data-export]").isDisabled());
        await shot(result, "empty-date");
        await back(result);
        await view("index").locator('[data-code="R01"]').click();
        await result.locator("button[aria-expanded]").click();
        const search = result.locator("input[type=search]");
        await search.fill("Северный склад");
        assert.equal(await result.locator("[data-report-row]").count(), 1);
        await shot(result, "selected");
      }
      const [proof] = await Promise.all([
        query(),
        result.locator("[data-report-row]").first().click(),
      ]);
      assert.equal(proof.status(), 200);
      const verified = await proof.json();
      assert.equal(verified.rows.length, 1);
      assert.deepEqual(proof.request().postDataJSON().selection.length, 1);
      await detail.waitFor();
      await detail.locator("summary").first().click();
      await detail.locator("details[open] li").first().waitFor();
      await shot(detail, code + "-source", 1440);
      await back(detail);
      await result.locator("[data-export]").click();
      await shot(files, code + "-format");
      if (code === "R01") {
        assert.match(await files.innerText(), /Северный склад/);
        await context.setOffline(true);
        try {
          await files.getByRole("button", { name: "PDF", exact: true }).click();
          await files
            .getByRole("alert")
            .filter({ hasText: /Нет подключения/ })
            .waitFor();
          await capture(page, "wh-offline-ru-light-390");
        } finally {
          await context.setOffline(false);
        }
      }
      for (const kind of ["PDF", "XLSX"]) {
        const [download, preflight] = await Promise.all([
          page.waitForEvent("download", { timeout: 95000 }),
          query(),
          files.getByRole("button", { name: kind, exact: true }).click(),
        ]);
        assert.equal(preflight.status(), 200);
        const sent = preflight.request().postDataJSON();
        assert.equal(sent.asOf, verified.asOf);
        assert.equal(sent.snapshot, verified.snapshot);
        const prepared = await preflight.json();
        assert.deepEqual(prepared.rows[0], verified.rows[0]);
        if (code === "R01") assert.equal(prepared.rows.length, 1);
        const bytes = await readFile(await download.path());
        assert.equal(
          bytes.subarray(0, 2).toString(),
          kind === "PDF" ? "%P" : "PK",
        );
        const name = code + "." + kind.toLowerCase();
        assert.equal(download.suggestedFilename(), name);
        if (process.env.REPORT_SHOTS)
          await download.saveAs(join(process.env.REPORT_SHOTS, name));
        await files.locator("[data-again]").waitFor();
        await shot(
          files,
          code + "-" + kind.toLowerCase(),
          kind === "PDF" ? 390 : 1440,
        );
        console.log(
          "ROLE-REPORTS-16",
          code,
          kind,
          prepared.rows.length,
          "rows",
          bytes.length,
          "bytes PASS",
        );
        await files.locator("[data-again]").click();
      }
      await back(files);
      await result.waitFor();
      if (code === "R01")
        assert.equal(
          await result.locator("input[type=search]").inputValue(),
          "Северный склад",
        );
      await back(result);
    }
    await view("index").waitFor();
    assert.equal(
      await page
        .locator("nextjs-portal [data-nextjs-dialog],vite-error-overlay")
        .count(),
      0,
    );
    assert.deepEqual(errors, []);
    console.log(
      "ROLE-REPORTS-16 HTTPS /reports, title, 6 options, document proof, offline recovery, filtered downloads and return PASS",
      codes.join(","),
      "console warnings/errors",
      issues.length,
      issues,
    );
  } catch (e) {
    await capture(page, "failed-files");
    console.log(
      "Reports state",
      (await page.locator("main").innerText()).slice(0, 400),
    );
    throw e;
  } finally {
    await page.close();
    for (const name of ["bc-language", "bc-theme"])
      await context.clearCookies({ name });
    await context.addCookies(saved);
  }
}
