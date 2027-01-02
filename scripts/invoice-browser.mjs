import { testPartners } from "./partners-browser.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

async function prepare({ post, work, plaster, primer, wh, central }) {
  const { projectId } = await post("projects/command", {
    kind: "CREATE",
    name: "QA Запад",
    address: "Бишкек",
    foremanId: null,
    layout: { blocks: 1, floors: 1, numbering: { start: 1, skipZero: true } },
  });
  const { nodes } = await post("projects/query", { projectId });
  const { nodeId: zoneId } = await post("projects/command", {
    projectId,
    kind: "ADD_NODE",
    level: "ZONE",
    label: "Холл",
    parentId: nodes.find((x) => x.level === "FLOOR").id,
    expectedVersion: 1,
  });
  await post("projects/command", {
    projectId,
    kind: "ACTIVATE",
    expectedVersion: 2,
  });
  const { id: lineId } = await post("projects/plans/command", {
    projectId,
    workTypeId: work.workId,
    kind: "APPROVE",
    zoneId,
    quantity: "10",
    deadline: "2099-01-01",
    note: null,
  });

  for (const [material, quantity] of [
    [plaster, "20"],
    [primer, "15.5"],
  ]) {
    await post("projects/norms/command", {
      kind: "MANUAL",
      materialId: material.materialId,
      quantity,
      projectId,
      lineId,
      planRevision: 1,
      reason: "QA 32",
    });
  }
  const { version, snapshot } = await post("projects/norms/consolidated");
  const saved = await post("projects/norms/consolidated/command", {
    kind: "DRAFT",
    version,
    snapshot,
    materialIds: [plaster.materialId, primer.materialId],
  });
  const { warehouseId } = (
    await post("projects/storage/query", { viewRole: "WH" }, wh)
  ).locations.find((x) => x.id === central);
  await post("projects/norms/fulfillment/start", {
    commandKey: randomUUID(),
    revisionId: saved.id,
    version: saved.version,
    warehouseId,
  });
  return async () =>
    (
      await post("projects/norms/fulfillment", { filter: "ALL", page: 0 })
    ).orders.find((o) => o.id === saved.id);
}
async function upload(wh, record, file) {
  await record.locator("input[type=file]").setInputFiles(file);
  const attach = record.locator("[data-attach-evidence]");
  const [r] = await Promise.all([
    wh.waitForResponse(
      (r) =>
        r.url().includes("/attachments/") && r.request().method() === "POST",
    ),
    attach.click(),
  ]);
  assert.equal(r.status(), 200);
  assert.equal((await r.json()).state, "available");
  await attach.waitFor({ state: "detached" });
}
export async function testInvoices(params) {
  const { page, wh, origin, tenantId, axe, matrix, plaster, primer, central } =
    params;
  const read = await prepare(params);
  const initial = await read();
  assert.equal(initial.state, "OPEN");
  assert.equal(initial.items.length, 2);
  const field = (root, name) => root.locator('[name="' + name + '"]');
  const doc = wh.locator("[data-invoice-editor]");
  const posted = doc.locator("[data-invoice-posted]");
  const submit = doc.locator('[type="submit"]');
  const row = (id) => doc.locator('[data-invoice-line="' + id + '"]');
  const note = "Недостающую часть привезут отдельно";
  const supplier = "Поставка 32";
  const route = "/storage?tenant=" + tenantId + "&view=receipts";
  const open = async (p, lang, theme, path) => {
    await p.context().addCookies([
      { name: "bc-language", value: lang, url: origin },
      { name: "bc-theme", value: theme, url: origin },
    ]);
    await p.goto(origin + path);
    await p.addScriptTag({ path: axe });
  };
  async function newInvoice(number) {
    await wh.locator("[data-invoices] button").first().click();
    await field(doc, "supplier").fill(supplier);
    await field(doc, "document").fill(number);
    await field(doc, "reason").fill("QA 32");
  }
  const errors = [];
  wh.on("pageerror", (e) => errors.push(e.name));
  for (const lang of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      await open(wh, lang, theme, route);
      await newInvoice("QA32-1");
      await field(doc, "revisionId").selectOption(initial.id);
      await row(primer.materialId).waitFor();
      if (lang === "ru" && theme === "light")
        await matrix(lang, theme, "invoiceHeader", doc.locator("h2"));
      assert.equal(await field(doc, "location").inputValue(), central);
      for (const item of initial.items) {
        const line = row(item.materialId);
        assert.equal(
          await field(line, "declared").inputValue(),
          item.remaining.replace(".", ","),
        );
        assert.equal(await field(line, "actual").inputValue(), "");
        await line.getByRole("button").first().click();
      }
      const line = row(plaster.materialId);
      assert.equal(await field(line, "actual").inputValue(), "20");
      await field(line, "actual").fill("7,25");
      await line.getByRole("status").filter({ hasText: "12,75" }).waitFor();
      assert.ok(await field(doc, "confirmed").isDisabled());
      await field(line, "note").fill(note);
      await field(doc, "confirmed").check();
      await matrix(lang, theme, "invoiceEntry", line);
    }
  const sent = [];
  wh.on("request", (r) => {
    if (r.url().endsWith("/invoices/receive")) sent.push(r.postDataJSON());
  });
  await wh.context().setOffline(true);
  try {
    await submit.click();
    await doc.getByRole("alert").waitFor();
    assert.equal(sent.length, 0);
  } finally {
    await wh.context().setOffline(false);
  }
  await wh.evaluate(() => {
    const fetch = window.fetch;
    window.fetch = async (...args) => {
      const r = await fetch(...args);
      if (r.ok && r.url.endsWith("/invoices/receive")) {
        window.fetch = fetch;
        await r.arrayBuffer();
        throw new TypeError("Failed to fetch");
      }
      return r;
    };
  });
  await submit.click();
  const retry = doc.getByRole("button", { name: "Повторить", exact: true });
  await retry.waitFor();
  await matrix("ru", "light", "invoiceRetry", doc.getByRole("alert"));
  await retry.click();
  await posted.waitFor();
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
  const partial = await read();
  assert.equal(partial.state, "PARTIAL");
  assert.equal(
    partial.items.find((x) => x.materialId === plaster.materialId).remaining,
    "12.75",
  );
  assert.equal(
    partial.items.find((x) => x.materialId === primer.materialId).remaining,
    "0",
  );
  assert.deepEqual(
    partial.items.flatMap((x) => x.receipts.map((r) => r.document)),
    ["QA32-1", "QA32-1"],
  );
  console.log(
    "Stage 32 HTTPS prefill, mandatory discrepancy, offline, replay and partial receipt PASS",
  );
  await upload(wh, posted, {
    name: "Поставка.png",
    mimeType: "image/png",
    buffer: await wh.screenshot({
      clip: { x: 0, y: 0, width: 210, height: 110 },
    }),
  });
  await upload(wh, posted, {
    name: "Накладная.pdf",
    mimeType: "application/pdf",
    buffer: await wh.pdf({ width: "390px", height: "600px", pageRanges: "1" }),
  });
  await matrix("ru", "light", "invoiceFiles", posted);
  const done = posted.getByRole("button", { name: "Готово", exact: true });
  await done.click();
  await doc.waitFor({ state: "detached" });
  await newInvoice("QA32-2");
  await field(doc, "revisionId").selectOption(initial.id);
  const remaining = row(plaster.materialId);
  await remaining.waitFor();
  assert.equal(await doc.locator("[data-invoice-line]").count(), 1);
  assert.equal(await field(remaining, "declared").inputValue(), "12,75");
  await remaining.getByRole("button").first().click();
  await matrix("ru", "light", "invoiceRemaining", remaining);
  await field(doc, "confirmed").check();
  await submit.click();
  await done.click();
  await doc.waitFor({ state: "detached" });
  assert.equal((await read()).state, "CLOSED");
  await newInvoice("QA32-3");
  await field(doc, "location").selectOption(central);
  for (const item of initial.items) {
    await field(doc, "material").selectOption(item.materialId);
    const line = row(item.materialId);
    await field(line, "declared").fill("1");
    await field(line, "actual").fill(
      item.materialId === primer.materialId ? "0" : "1.5",
    );
    await field(line, "note").fill(
      item.materialId === primer.materialId
        ? "Не привезли"
        : "Дополнительная упаковка",
    );
  }
  await field(doc, "confirmed").check();
  await matrix("ru", "light", "invoiceManual", row(primer.materialId));
  await submit.click();
  await done.click();
  await doc.waitFor({ state: "detached" });
  assert.equal((await read()).state, "CLOSED");
  async function history(p) {
    await p.locator("[data-invoices] button[aria-expanded]").click();
    const box = p.locator("[data-invoice-history]");
    const records = box.locator("[data-invoice-record]");
    await records.first().waitFor();
    await field(box, "supplier").fill("поставка 32");
    const response = p.waitForResponse((r) =>
      r.url().endsWith("/transfers/invoices"),
    );
    await box.locator('[type="submit"]').click();
    assert.equal((await response).status(), 200);
    const record = records.filter({ hasText: "QA32-1" });
    await record.locator(":scope > summary").click();
    assert.equal(await records.count(), 3);
    assert.equal(await record.locator("[data-invoice-item]").count(), 2);
    assert.equal(await record.locator("[data-download-evidence]").count(), 2);
    assert.ok((await record.innerText()).includes(note));
    return record;
  }
  await open(wh, "ru", "light", route);
  const stored = await history(wh);
  await matrix("ru", "light", "invoiceStored", stored);
  assert.equal(await stored.locator("input[type=file]").count(), 1);
  for (const lang of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      await open(page, lang, theme, "/projects");
      await page
        .getByRole("button", {
          name: lang === "ru" ? "Контроль поставок" : "Жеткирүүнү көзөмөлдөө",
          exact: true,
        })
        .click();
      const record = await history(page);
      assert.equal(await record.locator("input[type=file]").count(), 0);
      await matrix(lang, theme, "invoiceHistory", record);
    }
  const downloaded = [];
  for (const link of await page
    .locator("[data-invoice-record][open] [data-download-evidence]")
    .all()) {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      link.click(),
    ]);
    assert.equal(await file.failure(), null);
    downloaded.push(file.suggestedFilename().split(".").at(-1));
  }
  assert.deepEqual(downloaded.sort(), ["pdf", "png"]);
  await testPartners(params);
  assert.deepEqual(errors, []);
  console.log(
    "Stage 32 HTTPS final receipt, manual zero and excess, supplier history, private PNG + PDF and director downloads PASS",
  );
}
