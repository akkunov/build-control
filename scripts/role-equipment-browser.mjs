import assert from "node:assert/strict";
import { exercise, field, commit } from "./role-warehouse-browser.mjs";

const tab = (panel, name) =>
  panel.locator('[data-filter="' + name + '"]').click();
const formFor = (panel, kind) =>
  panel.locator('form[data-transfer-form="' + kind + '"]');
async function reveal(panel, text, kind) {
  let row = panel.locator("details").filter({ hasText: text });
  if (kind)
    row = row.filter({
      has: panel.page().locator('[data-command="' + kind + '"]'),
    });
  const first = row.first();
  const summary = first.locator("summary").first();
  await summary.waitFor();
  if ((await first.getAttribute("open")) === null) await summary.click();
  return first;
}

export async function checkEquipment({
  keeper,
  worker,
  origin,
  tenantId,
  post,
  assetId,
  siteId,
  holderId,
}) {
  const loanFor = async (actor, viewRole) =>
    (await post("projects/transfers/query", { viewRole }, actor)).loans.find(
      (l) => l.assetId === assetId,
    );
  // Give this QA keeper the project warehouse as well as the central store.
  if (!(await loanFor(keeper, "WH"))) {
    await post("access/assignment", {
      role: "WH",
      kind: "warehouse",
      membershipId: holderId,
      resourceId: siteId,
      active: true,
      reason: "Выдачи на учебной площадке",
      policies: [],
      expectedVersion: 0,
      generation: null,
    });
  }
  const before = await loanFor(keeper, "WH");
  assert.ok(before?.canRequestReturn && before.kit && before.crew);
  const by = new Date(Date.parse(before.today) + 86400000)
    .toISOString()
    .slice(0, 10);
  assert.ok(by < before.due);
  const reason = "Инструмент нужен второй бригаде";
  await exercise(
    keeper,
    origin,
    tenantId,
    async function equipment({ page, panel, open, shot }) {
      for (const language of ["ru", "ky"])
        for (const mode of ["light", "dark"]) {
          const key = "-" + language + "-" + mode;
          await open("equipment", language, mode);
          await shot("register" + key);
          await tab(panel, "loans");
          await shot("loans" + key);
          await tab(panel, "inspections");
          await shot("inspections" + key);
        }
      await open("equipment");
      await shot("register-compact", [320, 768]);
      const cta = panel.locator("[data-transfer-cta]");
      const search = panel.getByRole("searchbox");
      await search.fill("INS-0101");
      await reveal(panel, "INS-0101", "REQUEST_RETURN");
      await shot("card");
      await search.fill("missing-equipment-qa");
      await shot("empty");
      await search.fill("");
      await cta.click();
      const chooser = panel.locator("[data-equipment-chooser=choose]");
      await chooser.waitFor();
      await shot("choose");
      await chooser.locator("[data-equipment-group]").click();
      const grouped = await reveal(panel, "Стойки опалубки");
      assert.match(await grouped.innerText(), /Всего в доступных местах/);
      await shot("grouped");
      await tab(panel, "inspections");
      await cta.click();
      await panel.locator("[data-equipment-chooser=fault]").waitFor();
      await shot("fault-choice");
      await page.keyboard.press("Escape");
      const side = panel.locator("aside");
      await side
        .getByRole("button", { name: "Сроки проверок", exact: true })
        .click();
      await shot("schedule");
      await tab(panel, "loans");
      await side
        .getByRole("button", { name: "По ответственному", exact: true })
        .click();
      await shot("by-holder");
      await side
        .getByRole("button", { name: "По объекту", exact: true })
        .click();
      await shot("by-project");
      await side
        .getByRole("button", { name: "Показать просроченные", exact: true })
        .click();
      await shot("overdue");
      await tab(panel, "assets");
      const request = async () => {
        await tab(panel, "loans");
        const row = await reveal(panel, "INS-0101", "REQUEST_RETURN");
        await row.locator("[data-command=REQUEST_RETURN]").click();
        return formFor(panel, "REQUEST_RETURN");
      };
      const form = await request();
      await field(form, "due").fill(before.due);
      await field(form, "reason").fill(reason);
      assert.equal(
        await form.locator("button[type=submit]").isDisabled(),
        true,
      );
      await shot("early-invalid");
      await field(form, "due").fill(by);
      await field(form, "confirmed").check();
      await shot("early");
      await shot("early-compact", [320, 768]);
      const close = form.locator("button[type=button]").first();
      await page.setViewportSize({ width: 320, height: 900 });
      assert.ok(
        await close.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            getComputedStyle(el).whiteSpace === "nowrap",
        ),
      );
      await page.setViewportSize({ width: 390, height: 900 });
      await keeper.setOffline(true);
      try {
        await form.locator("button[type=submit]").click();
        await form.getByRole("alert").waitFor();
        await shot("offline");
        await form.locator("button[type=button]").last().click();
        await form.waitFor({ state: "detached" });
      } finally {
        await keeper.setOffline(false);
      }
      assert.deepEqual((await loanFor(keeper, "WH")).earlyReturns, []);
      await open("equipment");
      await panel
        .locator("aside")
        .getByRole("button", { name: "Черновики", exact: true })
        .click();
      await panel
        .locator("dialog[open]")
        .getByText(reason, { exact: false })
        .first()
        .waitFor();
      await shot("draft");
      await page.keyboard.press("Escape");
      await page.goto(origin + "/profile?tenant=" + tenantId + "&role=WH");
      await page
        .locator('[data-profile-view="overview"]')
        .getByText("Черновики", { exact: true })
        .first()
        .click();
      await page
        .locator('[data-profile-view="drafts"]')
        .getByText(/^Инструменты · \d+$/)
        .first()
        .click();
      await page
        .locator('[data-profile-view="draft"]')
        .getByText("Продолжить", { exact: true })
        .click();
      const queue = panel.locator("dialog[open]");
      await queue.getByText(reason, { exact: false }).first().waitFor();
      assert.equal(new URL(page.url()).searchParams.get("view"), "equipment");
      await page.keyboard.press("Escape");
      await queue.waitFor({ state: "hidden" });
      assert.deepEqual((await loanFor(keeper, "WH")).earlyReturns, []);
      console.log(
        "ROLE-EQUIPMENT-14 profile resumes local queue without posting PASS",
      );
      const restored = await request();
      assert.equal(await field(restored, "due").inputValue(), by);
      assert.equal(await field(restored, "reason").inputValue(), reason);
      assert.equal(await field(restored, "confirmed").isChecked(), false);
      await commit(page, restored, "REQUEST_RETURN");
      await open("equipment");
      await tab(panel, "loans");
      await reveal(panel, "INS-0101");
      await panel
        .locator("details[open] [data-early-return=active]")
        .first()
        .waitFor();
      assert.equal(
        await panel.locator("[data-command=REQUEST_RETURN]").count(),
        0,
      );
      await shot("requested");
      await panel
        .locator("aside")
        .getByRole("button", { name: "История", exact: true })
        .click();
      await shot("history");
    },
    "equipment",
  );
  const after = await loanFor(worker, "BRG");
  assert.equal(after.due, before.due);
  assert.equal(after.version, before.version);
  assert.deepEqual(
    after.earlyReturns.map((r) => [r.current, r.requested, r.reason]),
    [[true, by, reason]],
  );
  await exercise(
    worker,
    origin,
    tenantId,
    async function borrower({ panel, open, shot }) {
      await open("tools");
      const row = await reveal(panel, "INS-0101", "PREPARE");
      assert.ok((await row.innerText()).includes(reason));
      await shot("borrower");
    },
    "equipment",
  );
  console.log(
    "ROLE-EQUIPMENT-14 WH/BRG real loan, offline draft, immutable term and live request PASS",
  );
}

export async function checkReturn(keeper, origin, tenantId, quarantine) {
  await exercise(
    keeper,
    origin,
    tenantId,
    async function reconcile({ page, panel, open, shot }) {
      await open("equipment");
      await tab(panel, "loans");
      const entry = await reveal(panel, "QA-TOOL-PREPARE", "REPORT_MISMATCH");
      assert.equal(await entry.locator("[data-command=ACCEPT]").count(), 0);
      await shot("return");
      await entry.locator("[data-command=REPORT_MISMATCH]").click();
      const form = formFor(panel, "REPORT_MISMATCH");
      await field(form, "observed").fill("INS-0101");
      await field(form, "issue").selectOption("NUMBER");
      assert.ok(await form.locator("button[type=submit]").isDisabled());
      await field(form, "issue").selectOption("KIT");
      await field(form, "reason").fill("В кейсе нет бура");
      await shot("kit");
      await field(form, "issue").selectOption("NUMBER");
      await field(form, "observed").fill("INS-9999");
      await field(form, "reason").fill(
        "Номер на корпусе не совпадает с накладной",
      );
      await field(form, "document").fill("QA-CHECK-NUMBER");
      await shot("mismatch");
      await commit(page, form, "REPORT_MISMATCH");
      await open("equipment");
      await tab(panel, "loans");
      const pending = await reveal(panel, "QA-TOOL-PREPARE", "ISOLATE");
      assert.match(await pending.innerText(), /INS-9999/);
      await shot("recheck");
      await pending.locator("[data-command=ISOLATE]").click();
      const isolate = formFor(panel, "ISOLATE");
      await field(isolate, "target").selectOption(quarantine);
      await field(isolate, "quantity").fill("1");
      await field(isolate, "observed").fill("INS-9999");
      await field(isolate, "kitComplete").check();
      assert.ok(await isolate.locator("button[type=submit]").isDisabled());
      await field(isolate, "observed").fill("INS-0101");
      await field(isolate, "document").fill("QA-TOOL-ISOLATE");
      await field(isolate, "reason").fill("Повреждён кабель");
      assert.ok(await isolate.locator("button[type=submit]").isEnabled());
      await shot("verified");
    },
    "equipment",
  );
  console.log(
    "ROLE-EQUIPMENT-14 mismatch keeps transfer open for a verified quarantine receipt PASS",
  );
}

export async function checkIntake({
  keeper,
  origin,
  tenantId,
  location,
  post,
}) {
  await exercise(
    keeper,
    origin,
    tenantId,
    async function intake({ page, panel, open, shot }) {
      await open("equipment");
      const cta = panel.locator("[data-transfer-cta]"),
        chooser = panel.locator("[data-equipment-chooser=choose]");
      await cta.click();
      await chooser.locator("[data-equipment-receipt]").click();
      const external = panel.locator("dialog[open] form");
      assert.doesNotMatch(
        await field(external, "material").innerText(),
        /Цемент М400/,
      );
      await field(external, "supplier").fill("Снабжение");
      await field(external, "material").selectOption({ label: "Перфоратор" });
      await field(external, "inventory").fill("ИНВ-0411");
      await field(external, "kit").fill("Кейс, ключ и рукоятка");
      await external.locator("[data-receipt-add]").click();
      await field(external, "inventory2").fill(" инв-0411 ");
      await field(external, "kit2").fill("Кейс и кабель");
      await external.getByRole("alert").waitFor();
      assert.ok(await external.locator("button[type=submit]").isDisabled());
      await shot("duplicate");
      await field(external, "inventory2").fill("ИНВ-0412");
      await field(external, "document").fill("П-020");
      await field(external, "reason").fill("Накладная № 484");
      assert.ok(await external.locator("button[type=submit]").isEnabled());
      await field(external, "location").selectOption(location);
      await shot("receipt");

      const receipt = await commit(page, external, "EXTERNAL");
      assert.equal(receipt.quantity, "2");
      const stock = (
        await post("projects/transfers/query", { viewRole: "WH" }, keeper)
      ).equipment.filter((x) => x.history.some((e) => e.document === "П-020"));
      assert.deepEqual(stock.map((x) => x.number).sort(), [
        "ИНВ-0411",
        "ИНВ-0412",
      ]);
      assert.ok(
        stock.every((x) => x.physical === "1" && x.locationId === location),
      );
      await open("equipment");
      await panel.getByRole("searchbox").fill("П-020");
      const first = await reveal(panel, "ИНВ-0411");
      assert.match(await first.innerText(), /П-020/);
      assert.match(await panel.innerText(), /ИНВ-0412/);
      await shot("booked");
      console.log(
        "ROLE-EQUIPMENT-14 grouped invoice with two distinct numbered tools HTTPS PASS",
      );
    },
    "equipment",
  );
}
