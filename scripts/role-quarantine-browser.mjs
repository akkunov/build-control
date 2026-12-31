import assert from "node:assert/strict";
import { subtractVolume } from "../apps/web/src/app/projects/progress.ts";
import { exercise, field, commit } from "./role-warehouse-browser.mjs";

async function upload(page, row, file, shot) {
  await row.locator("input[type=file]").setInputFiles(file);
  if (shot) {
    await page.context().setOffline(true);
    try {
      await row.locator("[data-attach-evidence]").click();
      await row.getByRole("alert").waitFor();
      await shot("file-offline");
    } finally {
      await page.context().setOffline(false);
    }
  }
  const [r] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes("/attachments/") &&
        response.request().method() === "POST",
    ),
    row.locator("[data-attach-evidence]").click(),
  ]);
  assert.equal(r.status(), 200, file.name);
  const saved = await r.json();
  assert.equal(saved.state, "available");
  await row.locator("[data-attach-evidence]").waitFor({ state: "detached" });
  return r.url() + "/" + saved.id;
}
async function describe(form, document, reason, evidence) {
  if (evidence) await field(form, "evidence").fill(evidence);
  await field(form, "document").fill(document);
  await field(form, "reason").fill(reason);
}

export async function checkQuarantine({
  keeper,
  worker,
  director,
  origin,
  tenantId,
  post,
  location,
  material,
  zone,
}) {
  const ledger = () =>
    post("projects/transfers/query", { viewRole: "WH", routing: true }, keeper);
  const at = (data, id) =>
    data.stockOptions.find(
      (x) => x.locationId === id && x.materialId === material && !x.assetId,
    );
  const doc = "QA-K-013";
  return exercise(
    keeper,
    origin,
    tenantId,
    async function quarantine({ page, panel, open, shot }) {
      const tab = (key) => panel.locator("[data-filter=" + key + "]").click();
      const search = panel.getByRole("searchbox");
      const form = (kind) => panel.locator("[data-transfer-form=" + kind + "]");
      const entry = async (text = doc) => {
        const row = panel.locator("details").filter({ hasText: text }).first();
        await row.waitFor();
        if ((await row.getAttribute("open")) === null)
          await row.locator("summary").click();
        return row;
      };
      const action = async (kind) => {
        const row = await entry();
        await row.locator("[data-command=" + kind + "]").click();
        return form(kind);
      };
      for (const lang of ["ru", "ky"])
        for (const theme of ["light", "dark"]) {
          await open("quarantine", lang, theme);
          const suffix = "-" + lang + "-" + theme;
          await shot("control" + suffix);
          await tab("stock");
          await shot("stock" + suffix);
          await tab("history");
          await shot("history" + suffix);
          await search.fill("QA-no-such-act");
          await panel.getByRole("status").first().waitFor();
          await shot("empty" + suffix);
        }
      await open("quarantine");
      await shot("control-compact", [320, 768]);
      await tab("stock");
      await search.fill("QA-ISOLATE-302");
      await entry("QA-RETURN-302");
      await shot("receipt");
      await open("quarantine");
      await panel.getByRole("button", { name: "Фильтры", exact: true }).click();
      const filters = panel.locator("[data-desk-filters]");
      const dates = filters.locator("input[type=date]");
      await dates.first().fill("2099-01-02");
      await dates.last().fill("2099-01-01");
      await filters.getByRole("alert").waitFor();
      await shot("dates");

      await open("quarantine");
      const before = await ledger();
      assert.ok(at(before, location).isolation.some((x) => x.id === zone));
      const start = panel.locator("[data-transfer-cta]");
      await start.click();
      const report = form("REPORT_CASE");
      await field(report, "source").selectOption(
        [location, material, ""].join("/"),
      );
      await field(report, "zone").selectOption(zone);
      await field(report, "quantity").fill("9999999");
      await report.getByRole("alert").first().waitFor();
      assert.ok(await report.locator("button[type=submit]").isDisabled());
      await shot("excess");
      await field(report, "quantity").fill("1");
      await describe(
        report,
        doc,
        "Разрыв заводской упаковки",
        "Осмотр тары на складе",
      );
      await shot("isolation");
      await field(report, "confirmed").check();
      await keeper.setOffline(true);
      try {
        await report.locator("button[type=submit]").click();
        await report.getByRole("alert").first().waitFor();
        await shot("offline");
        await report.locator("button[type=button]").last().click();
        await report.waitFor({ state: "detached" });
      } finally {
        await keeper.setOffline(false);
      }
      await page.reload();
      await start.click();
      assert.equal(await field(report, "document").inputValue(), doc);
      assert.equal(await field(report, "confirmed").isChecked(), false);
      const route = origin + "/api/v1/auth/projects/transfers/command";
      let interrupted;
      await page.route(
        route,
        (request) => {
          interrupted = request.request().postDataJSON();
          return request.abort();
        },
        { times: 1 },
      );
      await field(report, "confirmed").check();
      await report.locator("button[type=submit]").click();
      await report
        .getByRole("button", { name: "Проверить результат" })
        .waitFor();
      await shot("retry");
      const retry = page.waitForRequest(route);
      const created = await commit(page, report, "REPORT_CASE");
      assert.deepEqual((await retry).postDataJSON(), interrupted);
      const record = (data) => data.cases.find((x) => x.id === created.id);
      function isolated(data) {
        assert.equal(
          subtractVolume(
            at(before, location).physical,
            at(data, location).physical,
          ),
          "1",
        );
        for (const key of ["physical", "held"])
          assert.equal(
            subtractVolume(at(data, zone)[key], at(before, zone)[key]),
            "1",
          );
      }
      const current = await ledger();
      isolated(current);
      assert.equal(record(current).stage, "OPEN");
      assert.ok(record(current).canAttach);
      await search.fill(doc);
      const row = await entry();
      await shot("act");
      async function verifyMaterials() {
        const png = {
          name: "Осмотр.png",
          mimeType: "image/png",
          buffer: await page.screenshot({
            clip: { x: 0, y: 0, width: 200, height: 100 },
          }),
        };
        const url = await upload(page, row, png, shot);
        const pdf = {
          name: "Акт.pdf",
          mimeType: "application/pdf",
          buffer: await page.pdf({
            width: "390px",
            height: "600px",
            pageRanges: "1",
          }),
        };
        await upload(page, row, pdf);
        assert.equal(await row.locator("[data-download-evidence]").count(), 2);
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          row.locator("[data-download-evidence]").first().click(),
        ]);
        assert.equal(await download.failure(), null);
        const opts = { ignoreHTTPSErrors: true };
        const own = await keeper.request.get(url, opts);
        assert.equal(own.status(), 200);
        assert.deepEqual(await own.body(), png.buffer);
        assert.ok(
          [403, 404].includes((await worker.request.get(url, opts)).status()),
        );
        await shot("files");
        await tab("history");
        const history = await entry();
        assert.equal(
          await history.locator("[data-download-evidence]").count(),
          2,
        );
        await tab("control");
        assert.equal(record(await ledger()).attachments.length, 2);
      }
      // A transfer error should not prevent checking the separate decision and ledger flow.
      const evidenceError = await verifyMaterials().catch((error) => {
        console.error(
          "Quarantine evidence failed",
          error.message.slice(0, 210),
        );
        return error;
      });
      await page.reload();
      const inv = await action("INVESTIGATE");
      await field(inv, "resolution").selectOption("RELOCATE");
      await field(inv, "target").selectOption(location);
      await describe(
        inv,
        "QA-K-014",
        "После замены упаковки партия пригодна",
        "Повторный осмотр выполнен",
      );
      await shot("decision");
      const step = await commit(page, inv, "INVESTIGATE");
      const requested = await ledger();
      isolated(requested);
      assert.equal(record(requested).canApprove, false);
      assert.equal(record(requested).canAttach, false);
      await post(
        "projects/transfers/command",
        {
          kind: "DECIDE_CASE",
          caseId: created.id,
          expectedVersion: step.version,
          document: "QA-K-015",
          reason: "Заключение проверено",
          approve: true,
          confirmed: true,
        },
        director,
      );
      const approved = await ledger();
      isolated(approved);
      assert.equal(record(approved).stage, "RESOLUTION_APPROVED");
      await page.reload();
      await search.fill(doc);
      await entry();
      await shot("approved");
      const release = await action("POST_CASE");
      await describe(release, "QA-K-016", "Выпуск в основную зону");
      await shot("release");
      await commit(page, release, "POST_CASE");
      const released = await ledger();
      assert.equal(record(released).stage, "RESOLVED");
      for (const id of [location, zone])
        for (const key of ["physical", "held"])
          assert.equal(at(released, id)[key], at(before, id)[key]);
      const close = await action("CLOSE_CASE");
      await describe(close, "QA-K-017", "Остатки проверены");
      await commit(page, close, "CLOSE_CASE");
      await tab("history");
      await search.fill("QA-K-017");
      const closed = await entry();
      if (evidenceError) throw evidenceError;
      assert.equal(await closed.locator("[data-download-evidence]").count(), 2);
      assert.equal(record(await ledger()).stage, "CLOSED");
      await shot("closed");
      console.log(
        "ROLE-QUARANTINE-13 RU/KY, filters, draft, isolation, photo/PDF, scoped download, approval, release, close HTTPS PASS",
      );
    },
    true,
  );
}
