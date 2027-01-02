// Validate the offline intake document without sending any data to the application.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ offline: true, acceptDownloads: true });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  await page.goto(new URL("./object.html", import.meta.url).href);
  const field = (name, index = 0) =>
    page.locator('[name="' + name + '"]').nth(index);
  const check = async (...expected) => {
    await page.locator("#check").click();
    const el = page.locator("#status");
    assert.equal(
      await el.getAttribute("data-problem"),
      String(expected.length > 0),
    );
    const msg = await el.textContent();
    for (const text of expected)
      assert.ok(msg.includes(text), text + " / " + msg);
  };
  const open = async (data) => {
    await page.locator("#file").setInputFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
    await page.waitForFunction(
      () => document.querySelector("#file").files.length === 0,
    );
  };
  await check("Организация", "Кто проверяет");
  const pilot = JSON.parse(
    await readFile(
      new URL("../../scripts/pilot/kok-zhar.json", import.meta.url),
      "utf8",
    ),
  );
  await open(pilot);
  await check();
  assert.equal(await field("house_project").inputValue(), "ЖК «Көк-Жар»");
  assert.equal(await field("stock_amount").inputValue(), "75");
  assert.equal(await field("stock_serial", 1).inputValue(), "KJ-0001");
  await page.locator("#sample").click();
  await check();
  assert.equal(await field("stock_amount").inputValue(), "1000");
  assert.equal(await field("stock_serial", 1).inputValue(), "INV-00128");
  await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const issues = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
        })
      ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    );
    assert.deepEqual(issues, []);
  }
  console.log(
    "Empty form, training object, overflow and axe at 320, 390, 768, 1440 PASS",
  );
  await field("staff_receiver").fill(" к-01 ");
  await field("inventory_checker").fill("К-01");
  await field("works_block").fill("2");
  await field("works_level").fill("0");
  await field("stock_amount", 1).fill("2");
  await field("stock_amount").fill("1e2");
  await check(
    "другой сотрудник",
    "независимого",
    "такого блока нет",
    "пропуском нулевого",
    "одна единица",
    "положительное число",
  );
  page.on("dialog", (d) => d.accept());
  await page.locator("#sample").click();
  await field("house_start").fill("-1");
  await field("works_level").fill("2");
  await field("works_volume").fill("0,015");
  await field("stock_serial", 1).fill("0000128");
  await page.locator("#addStock").click();
  await field("stock_location", 2).fill("Участок 2");
  await field("stock_kind", 2).selectOption({ label: "Номерной инструмент" });
  await field("stock_item", 2).fill("Дрель");
  await field("stock_unit", 2).fill("шт.");
  await field("stock_amount", 2).fill("0,5");
  await field("stock_serial", 2).fill("0000128");
  await check("номер уже указан", "целым");
  await field("stock_kind", 2).selectOption({ label: "Материал" });
  await field("stock_item", 2).fill("Штукатурка");
  await field("stock_serial", 2).fill("");
  await field("stock_unit", 2).fill("кг");
  await field("stock_amount", 2).fill("7,250");
  await field("notes_memo").fill("<b>Сверить</b>");
  await check();
  await page.locator("#addWork").click();
  await check("Работа 2");
  await page.locator("#works fieldset").nth(1).locator("button").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#save").click(),
  ]);
  const saved = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(saved.stock[2].amount, "7,250");
  assert.equal(saved.stock[1].serial, "0000128");
  assert.equal(saved.works[0].volume, "0,015");
  assert.equal(saved.mode, "demo");
  await page.locator("#blank").click();
  assert.equal(await field("house_project").inputValue(), "");
  await open(saved);
  await field("stock_item", 2).waitFor();
  assert.equal(await field("stock_amount", 2).inputValue(), "7,250");
  assert.equal(await field("stock_serial", 1).inputValue(), "0000128");
  await check();
  await open({ ...saved, stock: [{ name: "wrong" }] });
  await page.getByText(/Не удалось прочитать черновик/).waitFor();
  assert.equal(await field("stock_amount", 2).inputValue(), "7,250");
  assert.equal(await field("house_project").inputValue(), "ЖК «Ала-Тоо»");
  await check();
  await page.emulateMedia({ media: "print" });
  const pdf = await page.pdf({ preferCSSPageSize: true });
  assert.ok(pdf.length > 10000);
  assert.deepEqual(
    await page.evaluate(() =>
      Array.from(document.querySelectorAll("[data-key]"))
        .filter(
          (f) => f.nextElementSibling.textContent.trim() !== f.value.trim(),
        )
        .map((f) => f.name),
    ),
    [],
  );
  assert.equal(await page.locator(".printval b").count(), 0);
  await page.emulateMedia({ media: "screen" });
  for (let i = 0; i < 3; i++)
    await page.locator("#stock fieldset").last().locator("button").click();
  await check("нулевой остаток");
  await field("inventory_empty").fill("Акт сверки");
  await check();
  assert.deepEqual(errors, []);
  console.log(
    "Rooms, independent receiving and checking, serials, decimals, JSON, print, empty inventory and no network PASS",
  );
} finally {
  await browser.close();
}
