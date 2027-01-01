import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

function checkWorkbook(bytes, lang, expected, combined) {
  let offset = 0;
  const entries = new Map();
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const start = offset + 30 + bytes.readUInt16LE(offset + 26);
    const name = bytes.toString("utf8", offset + 30, start);
    offset = start + bytes.readUInt32LE(offset + 18);
    entries.set(name, inflateRawSync(bytes.subarray(start, offset)).toString());
  }
  assert.ok(entries.has("xl/styles.xml"));
  const sheet = entries.get("xl/worksheets/sheet1.xml");
  assert.ok(sheet);
  assert.match(sheet, /autoFilter ref="A5:D\d+"/);
  assert.doesNotMatch(sheet, /<f>|[0-9a-f]{8}-[0-9a-f]{4}-|@example\.invalid/);
  assert.equal(sheet.includes("QA Norms"), !combined);
  assert.ok(
    sheet.includes(
      lang === "ru" ? "Заявка на поставку" : "Материалдарды жеткирүүгө",
    ),
  );
  const numeric = [...sheet.matchAll(/<v>([0-9.]+)<\/v>/g)]
    .map((m) => m[1])
    .sort();
  assert.deepEqual(numeric, expected);
}

export async function testSupplier({
  page,
  draft,
  lang,
  theme,
  matrix,
  combined,
}) {
  const panel = draft.locator("[data-supplier]");
  await panel.waitFor();
  const button = (name) => panel.getByRole("button", { name, exact: true });
  const scope = combined ? "consolidated" : "project";
  await matrix(
    lang,
    theme,
    combined ? "supplierAll" : "supplierProject",
    panel,
  );
  if ((lang === "ru") !== (theme === "light")) return;
  const folder = process.env.BC_NEEDS_SHOTS;
  const save = async (suffix, bytes) => {
    if (!folder) return;
    const destination = join(folder, "documents");
    await mkdir(destination, { recursive: true });
    await writeFile(join(destination, scope + "-" + lang + suffix), bytes);
  };
  const expected = (await draft.locator("strong").allInnerTexts())
    .map((s) => s.split(" ")[0].replace(",", "."))
    .sort();
  assert.equal(expected.length, combined ? 2 : 1);
  const retry = combined && lang === "ru",
    requests = [];
  const sent = (req) => {
    if (!req.url().endsWith("/projects/delivery")) return;
    const payload = req.postDataJSON();
    if (payload.action === "EXPORT") requests.push(payload);
  };
  page.on("request", sent);
  try {
    if (retry) {
      // Lose only the acknowledgement, once the actual server has queued the job.
      await page.evaluate(() => {
        const fetch = window.fetch;
        window.fetch = async (...args) => {
          const response = await fetch(...args);
          if (
            response.ok &&
            response.url.endsWith("/projects/delivery") &&
            JSON.parse(args[1]?.body || "{}").action === "EXPORT"
          ) {
            window.fetch = fetch;
            await response.arrayBuffer();
            throw new TypeError("Failed to fetch");
          }
          return response;
        };
      });
      await button("Excel").click();
      await button("Повторить").waitFor();
      await matrix("ru", "light", "supplierRetry", panel);
    }
    for (const format of ["xlsx", "pdf"]) {
      const download = page.waitForEvent("download", { timeout: 44000 });
      await button(
        format === "pdf" ? "PDF" : retry ? "Повторить" : "Excel",
      ).click();
      const result = await download;
      assert.equal(
        result.suggestedFilename(),
        (combined
          ? lang === "ru"
            ? "Сводная-заявка"
            : "Жыйынтык-өтүнмө"
          : (lang === "ru" ? "Заявка" : "Өтүнмө") + "-QA-Norms") +
          "-v1." +
          format,
      );
      assert.equal(await result.failure(), null);
      const bytes = await readFile(await result.path());
      if (format === "pdf")
        assert.equal(bytes.toString("ascii", 0, 5), "%PDF-");
      else checkWorkbook(bytes, lang, expected, combined);
      await save("." + format, bytes);
    }
    if (retry) assert.deepEqual(requests[0], requests[1]);
    // Headless Chromium cannot control a physical printer. Render the exact
    // print media after the page has called print, before afterprint cleanup.
    await page.evaluate(() => {
      window.print = () => {
        document.documentElement.dataset.printCalled = "1";
      };
    });
    await button(lang === "ru" ? "Печать" : "Басып чыгаруу").click();
    await page.waitForFunction(
      () => document.documentElement.dataset.printCalled === "1",
      null,
      { timeout: 44000 },
    );
    await page.emulateMedia({ media: "print" });
    try {
      const paper = page.locator("[data-supplier-print]");
      await paper.waitFor();
      assert.equal(await page.getByRole("main").isVisible(), false);
      assert.equal(
        await paper.locator("tbody tr td:nth-child(3)").count(),
        expected.length,
      );
      assert.deepEqual(
        (await paper.locator("tbody tr td:nth-child(3)").allInnerTexts())
          .map((v) => v.replace(",", "."))
          .sort(),
        expected,
      );
      assert.equal((await paper.innerText()).includes("QA Norms"), !combined);
      assert.ok((await paper.locator("tbody th").count()) > 0);
      await save(
        "-print.pdf",
        await page.pdf({
          format: "A4",
          margin: { top: "14mm", bottom: "14mm", right: "12mm", left: "12mm" },
        }),
      );
    } finally {
      await page.emulateMedia({ media: "screen" });
      await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    }
    await page.locator("[data-supplier-print]").waitFor({ state: "detached" });
    assert.equal(requests.length, retry ? 4 : 3);
    for (const r of requests) {
      assert.equal(r.query.document, "REPLENISHMENT");
      assert.equal(r.query.projectId === null, combined);
      assert.equal(r.query.version, 1);
      assert.deepEqual(Object.keys(r.query).sort(), [
        "document",
        "projectId",
        "snapshot",
        "tenantId",
        "version",
      ]);
    }
    console.log(
      "Stage 30 HTTPS",
      scope,
      lang,
      "verified saved selection, private XLSX, PDF and print media PASS",
    );
  } finally {
    page.off("request", sent);
  }
}
