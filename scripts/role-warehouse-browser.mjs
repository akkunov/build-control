import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { subtractVolume } from "../apps/web/src/app/projects/progress.ts";
import { inspect } from "./role-materials-browser.mjs";

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
async function capture(page, name, folder) {
  if (!folder) return;
  const size = page.viewportSize();
  const dialog = page.locator("dialog[open]");
  const extra = (await dialog.count())
    ? await dialog.evaluate((el) =>
        Math.max(0, Math.ceil((el.scrollHeight + 4) / 0.88) - innerHeight),
      )
    : await page
        .locator("main")
        .evaluate((el) =>
          Math.min(2000, Math.max(0, el.scrollHeight - el.clientHeight)),
        );
  try {
    if (extra)
      await page.setViewportSize({ ...size, height: size.height + extra });
    await page.screenshot({ path: join(folder, name + ".png") });
  } finally {
    if (extra) await page.setViewportSize(size);
  }
}
export async function exercise(ctx, origin, tenant, run, quarantine = false) {
  const folder =
    quarantine === "equipment"
      ? process.env.EQUIPMENT_SHOTS
      : quarantine
        ? process.env.QUARANTINE_SHOTS
        : process.env.WH_SHOTS;
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  const saved = (await ctx.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  const page = await ctx.newPage(),
    errors = [],
    warnings = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (["error", "warning"].includes(msg.type()))
      warnings.push(msg.text().slice(0, 150));
  });
  await page.addInitScript({ path: axePath });
  page.setDefaultTimeout(16000);
  const panel = page.locator("[data-supply][data-ready=true]");
  const url = origin + "/storage?tenant=" + tenant + "&view=";
  const open = async (view, lang = "ru", theme = "light") => {
    await ctx.addCookies([
      { name: "bc-language", value: lang, url: origin },
      { name: "bc-theme", value: theme, url: origin },
    ]);
    await page.setViewportSize({ width: 390, height: 900 });
    assert.equal((await page.goto(url + view))?.status(), 200);
    await panel.waitFor();
    assert.equal(page.url(), url + view);
    assert.ok(await page.title());
    assert.ok(await panel.locator("h1").innerText());
    assert.equal(await page.locator("html").getAttribute("lang"), lang + "-KG");
    assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
    if (lang === "ky") {
      const subtitle = await panel.locator("h1 + p").innerText();
      assert.match(subtitle, /[0-9]{4}-ж\./);
      assert.match(subtitle, /[0-9]{2}:[0-9]{2}$/);
    }
    assert.equal(
      await page.locator("nextjs-portal [data-nextjs-dialog-overlay]").count(),
      0,
    );
  };
  const shot = async (name, widths = [390, 1440]) => {
    console.log(
      quarantine === "equipment"
        ? "ROLE-EQUIPMENT-14"
        : quarantine
          ? "ROLE-QUARANTINE-13"
          : "ROLE-WAREHOUSE-12",
      name,
    );
    for (const width of widths)
      await inspect(page, panel, name, width, true, (p, tag) =>
        capture(p, tag, folder),
      );
  };
  try {
    const result = await run({ page, panel, open, shot });
    assert.deepEqual(errors, []);
    const unexpected = warnings.filter(
      (s) =>
        !/net::ERR_FAILED|Failed to load resource: net::ERR_ABORTED/.test(s),
    );
    if (unexpected.length)
      console.log("Warehouse browser console", unexpected.slice(0, 4));
    assert.deepEqual(unexpected, []);
    return result;
  } catch (e) {
    console.error(
      "Warehouse failed",
      page.url().split("?")[0],
      e.message.slice(0, 840),
    );
    await capture(page, "failed-" + run.name, folder);
    throw e;
  } finally {
    await page.close();
    await ctx.addCookies(saved);
  }
}
export const field = (form, key) => form.locator('[name="' + key + '"]');
export async function commit(page, form, kind) {
  await field(form, "confirmed").check();
  const [response] = await Promise.all([
    page.waitForResponse((r) =>
      r.url().endsWith("/projects/transfers/command"),
    ),
    form.locator("button[type=submit]").click(),
  ]);
  assert.equal(response.status(), 200, kind);
  const doc = await response.json();
  assert.equal(doc.outcome, kind);
  await form.waitFor({ state: "detached" });
  return doc;
}
export async function dispatch(ctx, origin, tenant, line, held, transit) {
  return exercise(
    ctx,
    origin,
    tenant,
    async function send({ page, panel, open, shot }) {
      await open("issue");
      await panel.locator("[data-reservation]").waitFor();
      await shot("issue");
      await panel.locator("[data-assemble]").click();
      const form = panel.locator("[data-supply-form=DISPATCH]");
      await form.waitFor();
      await field(form, "location").selectOption(transit.id);
      await field(form, "quantity").fill("41");
      await form.getByRole("alert").waitFor();
      assert.ok(await form.locator("button[type=submit]").isDisabled());
      await shot("dispatch-excess");
      await field(form, "quantity").fill("8");
      await field(form, "document").fill("QA-OUT");
      assert.match(await form.locator("[data-preview]").innerText(), /32/);
      await field(form, "confirmed").check();
      await shot("dispatch-part");
      await form.getByRole("button", { name: "Сохранить черновик" }).click();
      await page.reload();
      await panel
        .getByRole("button", { name: "Черновики", exact: true })
        .click();
      await shot("drafts");
      await panel
        .locator("dialog")
        .getByRole("button", { name: /QA-OUT/ })
        .first()
        .click();
      assert.equal(await field(form, "quantity").inputValue(), "8");
      assert.equal(await field(form, "confirmed").isChecked(), false);
      await field(form, "quantity").fill("40");
      await shot("dispatch-full");
      const path = origin + "/api/v1/auth/projects/transfers/command";
      let sent;
      await page.route(
        path,
        (route) => {
          sent = route.request().postDataJSON();
          return route.abort();
        },
        { times: 1 },
      );
      await field(form, "confirmed").check();
      await form.locator("button[type=submit]").click();
      await form.getByRole("button", { name: "Проверить результат" }).waitFor();
      await shot("dispatch-retry");
      const request = page.waitForRequest(path);
      const result = await commit(page, form, "DISPATCH");
      assert.deepEqual((await request).postDataJSON(), sent);
      assert.equal(sent.lineId, line.id);
      assert.equal(sent.holdId, held.holdId);
      assert.equal(sent.expectedVersion, held.version);
      await panel.locator('[data-filter="transit"]').click();
      await panel
        .locator("details")
        .filter({ hasText: "QA-OUT" })
        .first()
        .locator("summary")
        .click();
      await shot("transit");
      await open("transfers#travel");
      await panel.locator("[data-filter=travel][aria-pressed=true]").waitFor();
      await panel.getByRole("searchbox").fill("QA-OUT");
      const doc = panel
        .locator("details")
        .filter({ hasText: "QA-OUT" })
        .first();
      await doc.locator("summary").click();
      assert.match(await doc.innerText(), /40/);
      assert.equal(await doc.locator("[data-command]").count(), 0);
      await shot("outgoing-movement");
      console.log(
        "ROLE-WAREHOUSE-12 dispatch: quantity, draft, confirmation, same key retry and transit PASS",
      );
      return result;
    },
  );
}
export async function receive(ctx, origin, tenant, quarantine, version) {
  return exercise(
    ctx,
    origin,
    tenant,
    async function split({ page, panel, open, shot }) {
      await open("transfers");
      const review = panel
        .locator("aside button")
        .filter({ hasText: "QA-RETURN-302" });
      await review.click();
      await panel
        .locator("dialog[open]")
        .getByRole("heading", { level: 2 })
        .filter({ hasText: "QA-RETURN-302" })
        .waitFor();
      await shot("review");
      await page.keyboard.press("Escape");
      await open("issue#receive");
      await panel.locator("[data-filter=receive][aria-pressed=true]").waitFor();
      const row = panel
        .locator("details")
        .filter({ hasText: "QA-RETURN-302" })
        .first();
      await row.locator("summary").click();
      await shot("incoming");
      await row.locator("[data-command=ACCEPT]").click();
      const form = panel.locator("[data-transfer-form=ACCEPT]");
      await field(form, "quantity").fill("3");
      await form.getByRole("alert").waitFor();
      assert.ok(await form.locator("button[type=submit]").isDisabled());
      await field(form, "quantity").fill("2");
      await field(form, "damaged").fill("3");
      await form.getByRole("alert").waitFor();
      await field(form, "damaged").fill("1");
      await field(form, "document").fill("QA-ACCEPT-302");
      await field(form, "reason").fill("Сверка по документу");
      await form.locator("[data-receipt-split]").waitFor();
      await shot("split");
      await field(form, "confirmed").check();
      await ctx.setOffline(true);
      try {
        await form.locator("button[type=submit]").click();
        await form.getByRole("alert").waitFor();
        await shot("offline-draft");
        await form.getByRole("button", { name: "Сохранить черновик" }).click();
      } finally {
        await ctx.setOffline(false);
      }
      await page.reload();
      await panel
        .getByRole("button", { name: "Черновики", exact: true })
        .click();
      await panel
        .locator("dialog")
        .getByRole("button", { name: /QA-ACCEPT-302/ })
        .first()
        .click();
      assert.equal(await field(form, "damaged").inputValue(), "1");
      assert.equal(await field(form, "confirmed").isChecked(), false);
      const accepted = await commit(page, form, "ACCEPT");
      assert.equal(accepted.version, version + 1);
      const second = panel.locator("[data-transfer-form=ISOLATE]");
      await second.waitFor();
      assert.equal(await field(second, "quantity").inputValue(), "1");
      assert.equal(await field(second, "confirmed").isChecked(), false);
      await field(second, "target").selectOption(quarantine);
      await field(second, "document").fill("QA-ISOLATE-302");
      await field(second, "reason").fill("Повреждена упаковка");
      await shot("isolate");
      const isolated = await commit(page, second, "ISOLATE");
      assert.equal(isolated.version, accepted.version + 1);
      await panel.getByRole("link", { name: "Архив передач" }).click();
      await row.locator("summary").click();
      assert.match(await row.innerText(), /QA-ISOLATE-302/);
      assert.equal(await row.locator("[data-command]").count(), 0);
      await shot("received");
      console.log(
        "ROLE-WAREHOUSE-12 received 2: separately accepted 1, quarantined 1, no repeat action PASS",
      );
    },
  );
}
export async function checkWarehouse(ctx, origin, tenant) {
  return exercise(
    ctx,
    origin,
    tenant,
    async function filters({ panel, open, shot }) {
      for (const lang of ["ru", "ky"])
        for (const theme of ["light", "dark"]) {
          await open("issue", lang, theme);
          await panel.getByRole("searchbox").fill("qa-no-entry-123");
          await panel.getByRole("status").first().waitFor();
          await shot("empty-" + lang + "-" + theme);
          await panel.getByRole("searchbox").fill("");
          await panel.locator("button[aria-expanded]").first().click();
          const f = panel.locator("[data-issue-filters]");
          await f.waitFor();
          await f.locator("input[type=date]").first().fill("2099-01-01");
          await f.locator("input[type=date]").last().fill("2098-01-01");
          await f.getByRole("alert").waitFor();
          assert.equal(await panel.locator("details").count(), 0);
          await shot("period-" + lang + "-" + theme);
          await f.locator("button").last().click();
          await panel.locator('a[href="#archive"]').click();
          const search = panel.getByRole("searchbox");
          await search.fill("QA-ISOLATE-302");
          await panel
            .locator("details")
            .filter({ hasText: "QA-RETURN-302" })
            .first()
            .locator("summary")
            .click();
          await shot("archive-" + lang + "-" + theme);
          await open("transfers", lang, theme);
          await shot("moves-" + lang + "-" + theme);
          await search.fill("QA-ISOLATE-302");
          await panel
            .locator("details")
            .filter({ hasText: "QA-RETURN-302" })
            .first()
            .locator("summary")
            .click();
          await shot("history-" + lang + "-" + theme);
          if (lang === "ru" && theme === "light") {
            await shot("history-compact", [320, 768]);
            await search.fill("");
            await panel
              .getByRole("button", { name: "Фильтры", exact: true })
              .click();
            const direction = panel.getByLabel("Вид перемещения");
            await direction.selectOption("RETURN");
            await shot("direction");
            assert.match(await panel.innerText(), /QA-RETURN-302/);
          }
        }
      console.log(
        "ROLE-WAREHOUSE-12 RU/KY, themes, date and direction filters, document event search PASS",
      );
    },
  );
}

export async function prepareMovement({
  keeper,
  origin,
  tenantId,
  post,
  recipient,
  location,
  material,
  transit,
}) {
  assert.ok(recipient);
  const { id: warehouseId } = await post("projects/storage/command", {
    kind: "WAREHOUSE",
    projectId: null,
    name: "Восточный склад",
    holderId: recipient.id,
  });
  await post("access/assignment", {
    membershipId: recipient.id,
    role: "WH",
    kind: "warehouse",
    resourceId: warehouseId,
    active: true,
    reason: "Учебная смена",
    policies: [],
    expectedVersion: 0,
    generation: null,
  });
  const target = await post("projects/storage/command", {
    kind: "LOCATION",
    type: "ZONE",
    name: "Зона разгрузки",
    warehouseId,
    holderId: recipient.id,
    brigadeId: null,
  });
  const state = () =>
    post("projects/transfers/query", { routing: true, viewRole: "WH" }, keeper);
  const position = (d) =>
    d.stockOptions.find(
      (p) =>
        p.locationId === location && p.materialId === material && !p.assetId,
    );
  const before = position(await state());
  assert.ok(before?.targets.some((x) => x.id === target.id));
  await exercise(
    keeper,
    origin,
    tenantId,
    async function prepare({ page, panel, open, shot }) {
      await open("transfers");
      await panel.locator("[data-transfer-cta]").click();
      const prep = panel.locator("[data-transfer-form=PREPARE]");
      await field(prep, "source").selectOption(
        [location, material, ""].join("/"),
      );
      await field(prep, "target").selectOption(target.id + "/");
      await field(prep, "transit").selectOption(transit);
      await field(prep, "quantity").fill("0");
      await prep.getByRole("alert").waitFor();
      assert.ok(await prep.locator("button[type=submit]").isDisabled());
      await field(prep, "quantity").fill("9999999999999999999");
      await prep.getByRole("alert").filter({ hasText: "Больше" }).waitFor();
      await field(prep, "quantity").fill("1");
      await prep.locator("[data-preview]").waitFor();
      await field(prep, "document").fill("QA-MOVE-12");
      await field(prep, "reason").fill("Пополнение запаса");
      await shot("prepare");
      const result = await commit(page, prep, "PREPARE");
      const after = await state();
      const move = after.movements.find((x) => x.id === result.id);
      assert.equal(move.direction, "STORES");
      assert.equal(move.shipped, false);
      assert.equal(move.canReceive, false);
      assert.equal(before.physical, position(after).physical);
      assert.equal(
        subtractVolume(before.available, position(after).available),
        "1",
      );
      assert.equal(move.warehouseIds.length, 1);
      await open("issue#journal");
      await panel.getByRole("searchbox").fill("QA-MOVE-12");
      const prepared = panel
        .locator("details")
        .filter({ hasText: "QA-MOVE-12" });
      await prepared.waitFor();
      await panel.getByRole("button", { name: "Фильтры", exact: true }).click();
      const store = panel.getByLabel("Все склады", { exact: true });
      await store.selectOption({ label: "Северный склад" });
      await prepared.waitFor({ state: "detached" });
      await store.selectOption(move.warehouseIds[0]);
      await prepared.waitFor();
      await shot("journal");
      console.log(
        "ROLE-WAREHOUSE-12 WH preparation: route, available, hold without shipping PASS",
      );
    },
  );
}
