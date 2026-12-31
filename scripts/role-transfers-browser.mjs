import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { inspect } from "./role-materials-browser.mjs";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const views = {
  WH: ["transfers", "quarantine", "equipment"],
  BRG: ["tools"],
  ENG: ["materials#movements"],
  DIR: ["warehouse#tools", "warehouse#movements"],
};
const capture = async (page, name) => {
  if (process.env.TRANSFER_SHOTS)
    await page.screenshot({
      path: join(process.env.TRANSFER_SHOTS, name + ".png"),
    });
};
function bounds(view, mobile) {
  if (view === "tools")
    return mobile ? [16, 196, 358, 50] : [256, 173, 1152, 48];
  return mobile
    ? [16, 246, 358, view === "transfers" ? 50 : 52]
    : [256, 217, 686, 48];
}
async function exercise(page, panel, view, section) {
  const search = panel.getByRole("searchbox");
  await search.fill("qa-does-not-exist");
  await search.fill("");
  const buttons = section ? "[data-journal-tab]" : "[data-filter]";
  for (const toggle of await panel.locator(buttons).all()) {
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  }
  await panel.locator(buttons).first().click();
  if (section) {
    assert.equal(
      await panel
        .locator(
          "[data-journal] [data-command=SHIP],[data-journal] [data-command=ACCEPT]",
        )
        .count(),
      0,
    );
    return;
  }
  await panel.getByRole("button", { name: "Фильтры", exact: true }).click();
  const filters = panel.locator("[data-desk-filters]");
  await filters.waitFor();
  if (view === "transfers") {
    await filters.locator("input[type=date]").first().fill("2099-01-01");
    await filters.locator("input[type=date]").last().fill("2098-01-01");
    await filters.getByRole("alert").waitFor();
    assert.equal(await panel.locator("section details").count(), 0);
    await filters.locator("input[type=date]").first().fill("");
    await filters.locator("input[type=date]").last().fill("");
    await filters.getByLabel("Все направления").selectOption({ index: 1 });
    await capture(page, "filter-route-1440");
  } else if (view === "equipment") {
    await filters.getByLabel("Способ учёта").selectOption("grouped");
    assert.match(await panel.innerText(), /Стойки опалубки/);
    await filters.getByLabel("Способ учёта").selectOption("numbered");
    assert.doesNotMatch(await panel.innerText(), /Стойки опалубки/);
  } else if (view === "quarantine") {
    await filters.getByLabel("Все виды расхождений").selectOption("SURPLUS");
    assert.match(await panel.innerText(), /QA-CASE-401/);
  } else {
    await filters.getByLabel("Способ учёта").selectOption("numbered");
    assert.match(await panel.innerText(), /INS-0101/);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await inspect(page, panel, view + "-filters", 390, true, capture);
  await panel.getByRole("button", { name: "Требуют действия" }).click();
  await panel.getByRole("button", { name: "Сбросить", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 900 });
  const cta = panel.locator("[data-transfer-cta]");
  await cta.click();
  if (view === "equipment")
    await panel.locator("[data-equipment-receipt]").click();
  const dialog = panel.locator("dialog[open]"),
    form = dialog.locator("form");
  await form.waitFor();
  await inspect(page, panel, view + "-dialog-ru-light", 390, true, capture);
  if (view === "quarantine") {
    const doc = form.locator("[name=document]");
    await doc.fill("QA-DRAFT-05");
    await form.locator("[name=confirmed]").check();
    await form.locator("button[type=button]").last().click();
    await dialog.waitFor({ state: "hidden" });
    await cta.click();
    assert.equal(await doc.inputValue(), "QA-DRAFT-05");
    assert.equal(await form.locator("[name=confirmed]").isChecked(), false);
  }
  if (view === "equipment") {
    const options = await form.locator("select[name=material]").innerText();
    assert.doesNotMatch(options, /Цемент М400/);
  }
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  if (view === "quarantine") {
    await panel.getByRole("button", { name: "Черновики", exact: true }).click();
    const remove = dialog.getByRole("button", { name: /^Удалить черновик ·/ });
    await remove.click();
    await dialog.getByRole("button", { name: "Отмена" }).click();
    await remove.click();
    await capture(page, "draft-delete-390");
    await dialog
      .getByRole("button", { name: "Удалить черновик", exact: true })
      .click();
    await dialog.getByRole("status").waitFor();
    assert.doesNotMatch(await dialog.innerText(), /QA-DRAFT-05/);
    await page.keyboard.press("Escape");
    await cta.click();
    assert.equal(await form.locator("[name=document]").inputValue(), "");
    await page.keyboard.press("Escape");
  }
  if (view === "equipment" || view === "transfers") {
    const side = panel.locator("aside");
    if (view === "equipment")
      assert.match(
        await side
          .getByRole("link", { name: "Отчёт по оборудованию" })
          .getAttribute("href"),
        /report=R06$/,
      );
    await side
      .getByRole("button", {
        name: view === "equipment" ? "История" : "История перемещений",
        exact: true,
      })
      .click();
    await panel
      .getByRole("heading", {
        name:
          view === "equipment" ? "История инструментов" : "История перемещений",
        exact: true,
      })
      .waitFor();
    assert.equal(new URL(page.url()).hash, "#history");
    await capture(page, view + "-history-390");
    await panel
      .getByRole("button", { name: /К списку|В журнал/ })
      .first()
      .click();
    await panel.locator("[data-tabs]").waitFor();
  }
  if (view === "tools") {
    await panel.locator("[data-sort-tools]").click();
    await panel.getByRole("button", { name: "По названию" }).click();
    await panel.locator("[data-filter=handover]").click();
    const moved = panel
      .locator("details")
      .filter({ hasText: "QA-RETURN-302" })
      .first();
    await moved.locator("summary").click();
    assert.match(await moved.innerText(), /QA-ISOLATE-302/);
    await capture(page, "tools-handover-ru-light-390");
  }
}
export async function checkTransfers(contexts, origin, tenant) {
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  const base = origin + "/storage?tenant=" + tenant + "&view=";
  const failures = [];
  for (const [role, routes] of Object.entries(views)) {
    const context = contexts[role],
      page = await context.newPage();
    const saved = (await context.cookies(origin)).filter((c) =>
      ["bc-language", "bc-theme"].includes(c.name),
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript({ path: axePath });
    page.setDefaultTimeout(12000);
    try {
      for (const language of ["ru", "ky"])
        for (const theme of ["light", "dark"]) {
          await context.addCookies([
            { name: "bc-language", value: language, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          for (const route of routes) {
            const [view, section] = route.split("#"),
              tag = [route.replace("#", "-"), language, theme].join("-");
            console.log("ROLE-TRANSFERS-05", tag);
            try {
              if (section) await page.goto("about:blank");
              assert.equal((await page.goto(base + route))?.status(), 200);
              assert.equal(page.url(), base + route);
              assert.ok((await page.title()).trim());
              assert.equal(
                await page
                  .locator("nextjs-portal [data-nextjs-dialog-overlay]")
                  .count(),
                0,
              );
              const panel = page.locator('[data-supply="' + view + '"]');
              await panel.locator("[data-tabs],[role=alert]").first().waitFor();
              assert.equal(
                await panel.getAttribute("data-ready"),
                "true",
                await panel.innerText(),
              );
              if (section)
                await panel
                  .locator(
                    '[data-journal="' +
                      (section === "tools" ? "assets" : "moves") +
                      '"]',
                  )
                  .waitFor();
              assert.equal(
                await page.locator("html").getAttribute("lang"),
                language + "-KG",
              );
              assert.equal(
                await page.locator("html").getAttribute("data-theme"),
                theme,
              );
              assert.equal(await panel.locator("h1").count(), 1);
              const layout = [];
              for (const width of [390, 768, 1440]) {
                const geom = await inspect(
                  page,
                  panel,
                  tag,
                  width,
                  width !== 768,
                  capture,
                );
                if (role === "DIR" && width !== 1440) {
                  const sizes = await panel
                    .locator("[data-journal] section details summary")
                    .evaluateAll((rows) =>
                      rows.map((row) =>
                        Array.from(row.children)
                          .slice(2, 4)
                          .map((cell) => cell.getBoundingClientRect().width),
                      ),
                    );
                  assert.ok(
                    sizes.length > 0 &&
                      sizes.every(
                        (pair) =>
                          pair.length === 2 && pair.every((w) => w >= 95),
                      ),
                    tag +
                      " quantity and status columns " +
                      JSON.stringify(sizes),
                  );
                  if (language === "ru")
                    assert.equal(
                      await panel.locator("h1").innerText(),
                      "Склад",
                    );
                  console.log(
                    "Register mobile cells",
                    tag,
                    width,
                    JSON.stringify(sizes[0]),
                  );
                }
                if (!section && language === "ru" && width !== 768)
                  layout.push([
                    geom.find(([k]) => k === "[data-tabs]").slice(1),
                    bounds(view, width === 390),
                  ]);
              }
              if (language === "ru" && theme === "light")
                await exercise(page, panel, view, section);
              for (const [actual, expected] of layout)
                assert.deepEqual(actual, expected, tag + " tabs");
              assert.deepEqual(errors, []);
              console.log("ROLE-TRANSFERS-05", tag, "390/768/1440 PASS");
            } catch (e) {
              await capture(page, "failed-" + tag);
              console.error(tag, e);
              failures.push(e);
            }
          }
        }
      if (role === "WH" || role === "BRG") {
        await page.setViewportSize({ width: 390, height: 900 });
        await page.goto(base + (role === "WH" ? "tools" : "quarantine"));
        await page.locator("[data-supply] [role=alert]").waitFor();
        assert.equal(
          await page.locator("[data-transfer-cta],[data-supply] form").count(),
          0,
        );
        if (role === "WH") {
          await page.goto(base + "stock");
          await page.locator("[data-supply] [data-tabs]").waitFor();
          await page.locator("nav:visible summary").click();
          await page
            .locator('nav:visible a[href*="view=transfers"]:visible')
            .first()
            .click();
          await page
            .locator("[data-supply=transfers][data-ready=true]")
            .waitFor();
        }
      }
    } catch (e) {
      await capture(page, "failed-transfers-" + role);
      console.error(role, e);
      failures.push(e);
    } finally {
      await page.close();
      await context.addCookies(saved);
    }
  }
  if (failures.length) throw new AggregateError(failures, "ROLE-TRANSFERS-05");
  console.log(
    "ROLE-TRANSFERS-05 84 viewports, scoped access, draft, journal and dialogs PASS",
  );
}

export async function checkExtension({
  crew,
  reviewer,
  origin,
  tenantId,
  due,
  previous,
  loanId,
}) {
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  const base = origin + "/storage?tenant=" + tenantId + "&view=";
  const source = await crew.newPage(),
    approver = await reviewer.newPage();
  const errors = [];
  const saved = new Map();
  for (const page of [source, approver]) {
    page.setDefaultTimeout(18000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (["warning", "error"].includes(msg.type()))
        errors.push(msg.text().slice(0, 180));
    });
    const ctx = page.context();
    saved.set(
      ctx,
      (await ctx.cookies(origin)).filter((c) =>
        ["bc-language", "bc-theme"].includes(c.name),
      ),
    );
    await ctx.addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    await page.setViewportSize(
      page === source
        ? { width: 390, height: 900 }
        : { width: 1440, height: 960 },
    );
    await page.addInitScript({ path: axePath });
  }
  const area = (page) => page.locator('[data-supply][data-ready="true"]');
  async function load(page, route) {
    const url = base + route;
    const response =
      page.url() === url ? await page.reload() : await page.goto(url);
    assert.equal(response?.status(), 200);
    await area(page).locator("h1").waitFor();
    assert.ok((await page.title()).trim());
    assert.equal(page.url(), url);
    assert.equal(
      await page.locator("nextjs-portal [data-nextjs-dialog-overlay]").count(),
      0,
    );
  }
  async function commit(page, kind) {
    const form = area(page).locator('form[data-transfer-form="' + kind + '"]');
    await form.locator("[name=confirmed]").check();
    const width = page.viewportSize().width;
    await inspect(page, area(page), "loan-" + kind, width, true, capture);
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === origin + "/api/v1/auth/projects/transfers/command",
      ),
      form.locator("[type=submit]").click(),
    ]);
    assert.equal(response.status(), 200, kind);
    const receipt = await response.json();
    assert.equal(receipt.outcome, kind);
    await form.waitFor({ state: "detached" });
    await area(page).locator("h1").waitFor();
    return receipt;
  }
  async function request(save) {
    await area(source)
      .locator("aside")
      .getByRole("button", { name: "Попросить продление" })
      .click();
    if (save) {
      await source
        .getByRole("dialog")
        .getByRole("button", { name: /INS-0101/ })
        .waitFor();
      await capture(source, "loan-choose-390");
    }
    await source
      .getByRole("dialog")
      .getByRole("button", { name: /INS-0101/ })
      .click();
    const form = source.locator("[data-transfer-form=REQUEST_EXTENSION]");
    if (save) {
      await form.locator("[name=due]").fill(previous);
      await form.locator("[name=reason]").fill("Проверка срока возврата");
      await form.locator("[name=confirmed]").check();
      await form.locator("[type=submit]").click();
      await form.getByRole("alert").waitFor();
    }
    await form.locator("[name=due]").fill(due);
    assert.equal(await form.locator("[name=confirmed]").isChecked(), false);
    await form.locator("[name=reason]").fill("Проверка стен до конца монтажа");
    if (save) {
      await form.locator("[name=confirmed]").check();
      await form.getByRole("button", { name: "Сохранить черновик" }).click();
      await area(source)
        .getByRole("button", { name: "Черновики", exact: true })
        .click();
      await source
        .getByRole("dialog")
        .getByRole("button", { name: /^Попросить продление/ })
        .click();
      assert.equal(await form.locator("[name=due]").inputValue(), due);
      assert.equal(await form.locator("[name=confirmed]").isChecked(), false);
    }
    const receipt = await commit(source, "REQUEST_EXTENSION");
    assert.equal(receipt.version, 2);
    await area(source)
      .getByRole("heading", { level: 1, name: "Запросы на продление" })
      .waitFor();
    assert.equal(new URL(source.url()).hash, "#extensions");
    assert.match(
      await area(source).locator("h1 + p").innerText(),
      /^Все бригады ·/,
    );
    const row = area(source)
      .locator("details")
      .filter({ has: source.locator("[data-review=PENDING]") })
      .first();
    await row.locator("summary").click();
    assert.equal(
      await row
        .locator(
          "[data-command=REQUEST_EXTENSION],[data-command=APPROVE_EXTENSION]",
        )
        .count(),
      0,
    );
    if (save) {
      await capture(source, "loan-pending-390");
      await area(source)
        .getByRole("button", { name: /К списку/ })
        .click();
      await area(source).locator("[data-filter=own]").waitFor();
      await area(source)
        .locator("aside")
        .getByRole("button", { name: "Запросы на продление" })
        .click();
      await area(source)
        .locator("[data-review=PENDING]")
        .waitFor({ state: "attached" });
    }
  }
  async function decide(kind, reason) {
    await load(approver, "materials#movements");
    const inbox = area(approver).locator("[data-journal-tab=extensions]");
    assert.match(await inbox.innerText(), /Запросы на продление · 1/);
    if (kind === "REJECT_EXTENSION") await capture(approver, "loan-inbox-1440");
    await inbox.click();
    const row = area(approver)
      .locator("details")
      .filter({ has: approver.locator("[data-review=PENDING]") })
      .first();
    await row.locator("summary").click();
    assert.match(await row.innerText(), /Проверка стен до конца монтажа/);
    assert.equal(await row.locator("[data-command=EXTEND_LOAN]").count(), 0);
    await row.locator('[data-command="' + kind + '"]').click();
    await approver.locator("dialog[open] [name=reason]").fill(reason);
    const receipt = await commit(approver, kind);
    assert.equal(await inbox.count(), 0);
    await area(approver).locator("[data-journal-tab=loans]").click();
    assert.equal(
      await area(approver).locator("[data-review=PENDING]").count(),
      0,
    );
    return receipt;
  }
  async function verify(status, expected, reason) {
    const query = source.waitForResponse(
      (r) => r.url() === origin + "/api/v1/auth/projects/transfers/query",
    );
    await source.reload();
    const state = (await (await query).json()).loans.find(
      (x) => x.id === loanId,
    );
    assert.equal(state.due, expected);
    assert.equal(state.requests[0].status, status);
    assert.equal(state.requests[0].decisionReason, reason);
    if (status === "APPROVED")
      assert.equal(state.requests[1].status, "REJECTED");
    await area(source)
      .getByRole("heading", { level: 1, name: "Запросы на продление" })
      .waitFor();
    const row = area(source)
      .locator("details")
      .filter({ has: source.locator('[data-review="' + status + '"]') })
      .first();
    await row.locator("summary").click();
    assert.ok((await row.innerText()).includes(reason));
    if (status === "APPROVED") {
      const history = row.locator("[data-review]");
      assert.deepEqual(
        await history.evaluateAll((events) =>
          events.map((event) => event.dataset.review),
        ),
        ["APPROVED", "REJECTED"],
      );
      await row.evaluate((element) =>
        element.scrollIntoView({ block: "center", behavior: "instant" }),
      );
    }
    await capture(source, "loan-" + status + "-390");
  }
  try {
    await load(source, "tools");
    await request(true);
    const no = "Нужен на другом объекте";
    assert.equal((await decide("REJECT_EXTENSION", no)).version, 2);
    await verify("REJECTED", previous, no);
    await request(false);
    const yes = "Срок монтажа согласован";
    assert.equal((await decide("APPROVE_EXTENSION", yes)).version, 3);
    await verify("APPROVED", due, yes);
    assert.deepEqual(errors, []);
    console.log(
      "ROLE-TRANSFERS-05 extension draft, request, refusal, unchanged due, resubmission, approval and history HTTPS PASS",
      origin,
    );
  } catch (error) {
    await capture(source, "failed-extension-brg");
    await capture(approver, "failed-extension-eng");
    throw error;
  } finally {
    for (const page of [source, approver]) {
      await page.close();
      await page.context().addCookies(saved.get(page.context()));
    }
  }
}

// Mutate the isolated QA dataset only after the existing report and closure checks.
export async function checkFaultReturn({
  crew,
  warehouseUser,
  origin,
  tenantId,
  assetId,
  location,
  transit,
  quarantine,
}) {
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  const base = origin + "/storage?tenant=" + tenantId + "&view=";
  const source = await crew.newPage(),
    recipient = await warehouseUser.newPage();
  for (const page of [source, recipient]) {
    await page.context().addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    await page.setViewportSize({ width: 390, height: 900 });
    page.setDefaultTimeout(14000);
  }
  const area = (page) => page.locator('[data-supply][data-ready="true"]');
  async function commit(page, kind) {
    const form = area(page).locator('form[data-transfer-form="' + kind + '"]');
    if (kind === "PREPARE") {
      assert.ok(
        (await form.locator("[name=source]").inputValue()).endsWith(
          "/" + assetId,
        ),
      );
      assert.ok(await form.locator("[name=loan]").inputValue());
      await form.locator("[name=target]").selectOption(location + "/");
      await form.locator("[name=transit]").selectOption(transit);
    }
    if (kind === "ISOLATE") {
      await form.locator("[name=target]").selectOption(quarantine);
      await form.locator("[name=observed]").fill("INS-0101");
      await form.locator("[name=kitComplete]").check();
    }
    if (kind === "PREPARE" || kind === "ISOLATE")
      await form.locator("[name=quantity]").fill("1");
    await form.locator("[name=document]").fill("QA-TOOL-" + kind);
    await form
      .locator("[name=reason]")
      .fill("Возврат после выявления неисправности");
    await form.locator("[name=confirmed]").check();
    await capture(page, "fault-" + kind + "-390");
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === origin + "/api/v1/auth/projects/transfers/command",
      ),
      form.locator('button[type="submit"]').click(),
    ]);
    assert.equal(response.status(), 200, kind);
    const receipt = await response.json();
    await form.waitFor({ state: "detached" });
    await area(page).locator("[data-tabs]").waitFor();
    console.log("ROLE-TRANSFERS-05", kind, receipt.version, "HTTPS PASS");
    return receipt;
  }
  async function step(page, kind) {
    const row = area(page)
      .locator("details")
      .filter({ hasText: "QA-TOOL-PREPARE" })
      .filter({ has: page.locator('[data-command="' + kind + '"]') })
      .first();
    await row.locator("summary").click();
    if (kind === "ISOLATE")
      assert.equal(await row.locator("[data-command=ACCEPT]").count(), 0);
    await row.locator('[data-command="' + kind + '"]').click();
    return commit(page, kind);
  }
  try {
    await source.goto(base + "tools");
    const tool = area(source)
      .locator("details")
      .filter({ hasText: "INS-0101" })
      .filter({ has: source.locator("[data-command=PREPARE]") })
      .first();
    await tool.locator("summary").click();
    await tool.locator("[data-command=PREPARE]").click();
    const prepared = await commit(source, "PREPARE");
    await area(source).locator("[data-filter=handover]").click();
    const sent = await step(source, "SHIP");
    assert.equal(sent.version, prepared.version + 1);
    const { checkReturn } = await import("./role-equipment-browser.mjs");
    await checkReturn(warehouseUser, origin, tenantId, quarantine);
    await recipient.goto(base + "transfers#mine");
    const received = await step(recipient, "ISOLATE");
    assert.equal(received.version, sent.version + 1);
    await recipient.goto(base + "quarantine#stock");
    await area(recipient)
      .locator("details")
      .filter({ hasText: "INS-0101" })
      .first()
      .waitFor();
    await capture(recipient, "fault-received-390");
    // The completed handover retains the scanned number and both checks.
    // The source tab is still showing the pre-receipt snapshot. Changing a
    // hash alone does not fetch the other user's write.
    await source.reload();
    await area(source).locator("[data-filter=history]").click();
    await area(source)
      .locator("[data-filter=history][aria-pressed=true]")
      .waitFor();
    const movement = area(source)
      .locator("details")
      .filter({ hasText: "QA-TOOL-PREPARE" })
      .filter({ hasText: "QA-CHECK-NUMBER" })
      .first();
    await movement.locator("summary").click();
    assert.match(await movement.innerText(), /INS-9999/);
    assert.match(await movement.innerText(), /INS-0101/);
    assert.match(await movement.innerText(), /QA-TOOL-ISOLATE/);
    assert.equal(await movement.locator("[data-command]").count(), 0);
    await area(source).locator("[data-filter=own]").click();
    await area(source)
      .locator("[data-filter=own][aria-pressed=true]")
      .waitFor();
    assert.equal(
      await area(source)
        .locator("details")
        .filter({ hasText: "INS-0101" })
        .count(),
      0,
    );
    console.log(
      "ROLE-TRANSFERS-05 faulty tool return through transit to quarantine, no ordinary acceptance PASS",
    );
  } catch (error) {
    await capture(source, "failed-fault-crew");
    await capture(recipient, "failed-fault-wh");
    throw error;
  } finally {
    await source.close();
    await recipient.close();
  }
}
