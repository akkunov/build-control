import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { inspect } from "./role-materials-browser.mjs";

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const capture = async (page, name) => {
  if (process.env.COUNT_SHOTS)
    await page.screenshot({
      path: join(process.env.COUNT_SHOTS, name + ".png"),
    });
};

// Use a separate central warehouse after all other role scenarios.
async function prepare({ holderId, materialId, keeper, director, post }) {
  const write = (data, actor) => post("projects/storage/command", data, actor);
  const { id: warehouseId } = await write({
    kind: "WAREHOUSE",
    name: "Северный склад",
    projectId: null,
    holderId,
  });
  await post("access/assignment", {
    membershipId: holderId,
    role: "WH",
    kind: "warehouse",
    resourceId: warehouseId,
    active: true,
    reason: "Учебная смена",
    policies: [],
    expectedVersion: 0,
    generation: null,
  });
  const spots = [];
  for (const [type, name] of [
    ["ZONE", "Зона А · Цемент"],
    ["TEMP", "Зона Б · Приёмка"],
    ["QUARANTINE", "Зона В · Карантин"],
  ])
    spots.push(
      await write({
        kind: "LOCATION",
        type,
        name,
        warehouseId,
        holderId,
        brigadeId: null,
      }),
    );
  let version = 0;
  async function record(kind, fields = {}, actor = keeper) {
    const result = await write(
      {
        kind,
        warehouseId,
        expectedVersion: version,
        confirmed: true,
        document: "ИНВ-018",
        reason: "Первичная сверка склада",
        ...fields,
      },
      actor,
    );
    assert.equal(result.version, ++version);
  }
  await record(
    "PLAN_COUNT",
    { firstDue: "2026-12-01", intervalDays: 30 },
    director,
  );
  await record("START_COUNT", { mode: "OPENING" });
  for (const [i, { id: locationId }] of spots.entries()) {
    await record("LOCK_ZONE", { locationId });
    await record("COUNT_ZONE", {
      locationId,
      lines: i === 0 ? [{ materialId, assetId: null, actual: "8" }] : [],
    });
  }
  await record("CONFIRM_COUNT", {}, director);
  return warehouseId;
}
async function open(context, origin, url, id, errors) {
  const page = await context.newPage();
  await page.addInitScript({ path: axePath });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  const saved = (await context.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  const panel = page.locator('[data-supply][data-ready="true"]');
  const body = panel.locator("[data-inventory]");
  const dialog = page.locator("dialog[open]");
  const form = dialog.locator("[data-count-form]");
  const button = (name) => panel.getByRole("button", { name, exact: true });
  async function visit(lang = "ru", theme = "light") {
    await context.addCookies([
      { name: "bc-language", value: lang, url: origin },
      { name: "bc-theme", value: theme, url: origin },
    ]);
    await page.goto("about:blank");
    assert.equal((await page.goto(url))?.status(), 200);
    await body.waitFor();
    assert.equal(page.url(), url);
    assert.ok((await page.title()).trim());
    assert.equal(await panel.locator("h1").count(), 1);
    assert.equal(await page.locator("html").getAttribute("lang"), lang + "-KG");
    assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
    const picker = panel.locator('select:has(option[value="' + id + '"])');
    assert.equal(await picker.isVisible(), true);
    await picker.selectOption(id);
    assert.equal(await picker.inputValue(), id);
    assert.match(
      await picker.locator("option:checked").innerText(),
      /Северный склад/,
    );
  }
  async function submit(kind, document = "ИНВ-019") {
    console.log("ROLE-INVENTORY-06", kind, document);
    await form.waitFor();
    assert.equal(await form.getAttribute("data-count-form"), kind);
    await form.locator("[name=doc]").fill(document);
    await form.locator("[name=reason]").fill("Плановый обход склада");
    await form.locator("[name=confirmed]").check();
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/projects/storage/command") &&
        r.request().method() === "POST",
    );
    await form.locator("button[type=submit]").click();
    assert.equal((await response).status(), 200);
    await dialog.waitFor({ state: "hidden" });
    await body.waitFor();
  }
  async function tab(name) {
    await body.locator("[data-filter=" + name + "]").click();
    await panel.locator("[data-inventory=" + name + "]").waitFor();
  }
  async function close() {
    await page.close();
    for (const name of ["bc-language", "bc-theme"])
      await context.clearCookies({ name });
    await context.addCookies(saved);
  }
  async function sample(tag, width = 390) {
    return inspect(page, panel, tag + "-ru-light", width, true, capture);
  }
  async function escape() {
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
  }
  async function next() {
    await body.locator("[data-next-zone]").click();
    await form.waitFor();
  }
  return {
    page,
    panel,
    body,
    dialog,
    form,
    button,
    visit,
    submit,
    tab,
    close,
    sample,
    escape,
    next,
  };
}
async function matrix(screen, tabs) {
  const { visit, tab, page, panel } = screen;
  for (const lang of ["ru", "ky"])
    for (const theme of ["light", "dark"]) {
      await visit(lang, theme);
      for (const [key, name] of Object.entries(tabs)) {
        await tab(key);
        await page.mouse.move(0, 0);
        const tag = [name, lang, theme].join("-");
        for (const width of [390, 768, 1440]) {
          const layout = await inspect(
            page,
            panel,
            tag,
            width,
            width !== 768,
            capture,
          );
          if (name !== "director" && lang === "ru" && width !== 768) {
            const rects = {
              tabs: layout.find(([k]) => k === "[data-tabs]").slice(1),
              schedule: await screen.button("График").first().boundingBox(),
              action: await screen.body
                .locator("aside > button")
                .first()
                .boundingBox(),
              progress:
                name === "inventory"
                  ? await panel
                      .locator("[data-inventory-progress]")
                      .boundingBox()
                  : null,
              search: layout
                .find(([k]) => k.startsWith("div:has(>label"))
                ?.slice(1),
              group: layout.find(([k]) => k.startsWith("section >"))?.slice(1),
            };
            console.log(
              "Inventory bounds",
              tag + "-" + width,
              JSON.stringify(rects),
            );
            assert.deepEqual(
              rects.tabs,
              width === 390 ? [16, 196, 358, 52] : [256, 173, 686, 48],
            );
          }
        }
      }
    }
}
export async function checkInventory(options) {
  const { director, keeper, origin, tenantId, materialId } = options;
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  console.log("ROLE-INVENTORY-06 independent warehouse fixture");
  const id = await prepare(options);
  const errors = [],
    base = origin + "/storage?tenant=" + tenantId + "&view=";
  const wh = await open(keeper, origin, base + "inventory", id, errors);
  const dir = await open(
    director,
    origin,
    base + "warehouse#counts",
    id,
    errors,
  );
  try {
    await wh.visit();
    await wh.sample("empty");
    await wh.sample("compact", 320);
    await wh.button("График").click();
    await wh.dialog.waitFor();
    await wh.sample("schedule");
    await wh.escape();
    await wh.button("Начать проверку").click();
    await wh.form.waitFor();
    assert.equal(await wh.form.locator("option[value=OPENING]").count(), 0);
    await wh.sample("start");
    await wh.submit("START_COUNT");
    await wh.next();
    await wh.submit("LOCK_ZONE");
    await wh.next();
    const field = wh.form.locator("[name=quantity0]");
    assert.equal(await field.inputValue(), "");
    assert.match(await wh.form.innerText(), /По учёту скрыто/);
    assert.doesNotMatch(await wh.form.innerText(), /По учёту ·/);
    await wh.sample("blind");
    await wh.button("Сохранить черновик").click();
    await wh.dialog.waitFor({ state: "hidden" });
    await wh.button("Черновики").click();
    assert.match(await wh.dialog.innerText(), /Заполнено позиций · 0 из 1/);
    await wh.sample("draft-zero");
    await wh.escape();
    const { checkProfileSheet } = await import("./role-warehouse-profile.mjs");
    await checkProfileSheet(wh.page, origin, tenantId, id);
    await wh.visit();
    await wh.next();
    await field.fill("7");
    await wh.form.locator("[name=confirmed]").check();
    await keeper.setOffline(true);
    try {
      await wh.button("Сохранить черновик").click();
      await wh.dialog.waitFor({ state: "hidden" });
      await wh.button("Черновики").click();
      assert.match(await wh.dialog.innerText(), /Заполнено позиций · 1 из 1/);
      await wh.sample("draft-one");
      await wh.escape();
    } finally {
      await keeper.setOffline(false);
    }
    await wh.dialog.waitFor({ state: "hidden" });
    await wh.next();
    assert.equal(await field.inputValue(), "7");
    assert.equal(await wh.form.locator("[name=confirmed]").isChecked(), false);
    await wh.sample("draft");
    await wh.button("Добавить находку").click();
    await wh.form.locator("[name=material0]").selectOption(materialId);
    await wh.form.locator("[name=found0]").fill("1");
    await wh.form.locator("[name=doc]").fill("ИНВ-019");
    await wh.form.locator("[name=reason]").fill("Плановый обход");
    await wh.form.locator("[name=confirmed]").check();
    await wh.form.locator("button[type=submit]").click();
    await wh.form.getByRole("alert").waitFor();
    assert.match(await wh.form.innerText(), /уже в листе/);
    await wh.button("Убрать").click();
    await wh.sample("remove-finding");
    await wh.button("Убрать").click();
    // Lose the first request before the server, then drop the response after commit.
    // The two read-only probes must give different answers for the same command key.
    const endpoint = "**/projects/storage/command";
    const keys = [];
    const press = async () => {
      await wh.form.locator("[name=confirmed]").check();
      await wh.form.locator("button[type=submit]").click();
      await wh.dialog.locator("[data-count-receipt]").waitFor();
    };
    await wh.page.route(
      endpoint,
      async (route) => {
        keys.push(route.request().postDataJSON().commandKey);
        await route.abort();
      },
      { times: 1 },
    );
    await press();
    await wh.sample("uncertain");
    await wh.button("Проверить запись").click();
    await wh.form.getByRole("alert").waitFor();
    assert.match(await wh.form.innerText(), /Запись не найдена/);
    assert.equal(await wh.form.locator("[name=confirmed]").isChecked(), false);
    assert.equal(await field.inputValue(), "7");
    await wh.sample("not-recorded");
    // Use the browser's pinned TLS connection. Drop only the delivered response,
    // leaving a genuine server-side write and an independently observable 200.
    await wh.page.evaluate(() => {
      const send = window.fetch;
      window.fetch = async (...args) => {
        const url = args[0] instanceof Request ? args[0].url : String(args[0]);
        if (!url.endsWith("/projects/storage/command"))
          return send.apply(window, args);
        window.fetch = send;
        const result = await send.apply(window, args);
        await result.arrayBuffer();
        throw new TypeError("QA: response lost");
      };
    });
    const committed = wh.page.waitForResponse(
      (r) =>
        r.url().endsWith("/projects/storage/command") &&
        r.request().method() === "POST",
    );
    await press();
    const posted = await committed;
    assert.equal(posted.status(), 200);
    keys.push(posted.request().postDataJSON().commandKey);
    assert.equal(keys.length, 2);
    assert.equal(keys[0], keys[1]);
    await wh.button("Проверить запись").click();
    await wh.dialog.locator('[data-difference="-1"]').waitFor();
    assert.match(await wh.dialog.innerText(), /Запись найдена/);
    await wh.sample("recorded");
    await wh.dialog
      .getByRole("button", { name: "Обновить данные", exact: true })
      .click();
    await wh.dialog.waitFor({ state: "hidden" });
    await wh.body.waitFor();
    await wh.button("Сверить движения").click();
    await wh.dialog
      .getByText("Движения между снимками", { exact: true })
      .waitFor();
    await wh.sample("changes", 1440);
    await wh.escape();
    console.log(
      "ROLE-INVENTORY-15 HTTPS offline drafts, before and after commit response loss, same key, read-only verification PASS",
    );
    const first = wh.body.locator("summary").filter({ hasText: "Зона А" });
    await first.click();
    await wh.body.locator('[data-difference="-1"]').first().waitFor();
    await wh.sample("difference", 1440);
    await wh.button("Что мешает завершить").click();
    await wh.dialog.waitFor();
    await wh.sample("blockers");
    await wh.escape();
    await wh.next();
    await wh.submit("LOCK_ZONE", "ИНВ-019/2");
    await wh.next();
    assert.equal(await field.inputValue(), "");
    await field.fill("8");
    await wh.submit("COUNT_ZONE", "ИНВ-019/2");
    await matrix(wh, {
      plan: "inventory",
      places: "places",
      journal: "journal",
    });
    await dir.visit();
    assert.equal(await dir.button("Подтвердить результаты").count(), 0);
    assert.equal(await dir.body.locator("[data-next-zone]").count(), 0);
    await matrix(dir, { plan: "director" });
    await wh.visit();
    await wh.tab("places");
    await wh.button("Проверить новые места").click();
    await wh.panel.locator("[data-inventory=places]").waitFor();
    const search = wh.body.getByRole("searchbox");
    await search.fill("Зона А");
    assert.equal(await wh.body.locator("summary").count(), 1);
    await search.fill("");
    await wh.button("Фильтры").click();
    await wh.body.getByLabel("Все состояния").selectOption("COUNTED");
    assert.equal(await wh.body.locator("summary").count(), 1);
    await wh.sample("filters");
    await first.click();
    await wh.button("История замеров").click();
    await wh.dialog.waitFor();
    assert.equal(await wh.dialog.locator("[data-difference]").count(), 2);
    await wh.sample("attempts", 1440);
    await wh.escape();
    await wh.tab("journal");
    await wh.button("Документ, место или сотрудник").click();
    await search.fill("ИНВ-019/2");
    assert.equal(await wh.body.locator("summary").count(), 1);
    await wh.body.locator("summary").click();
    await wh.sample("document", 1440);
    await wh.tab("plan");
    for (const place of ["Зона Б", "Зона В"]) {
      assert.match(
        await wh.body.locator("[data-next-zone]").innerText(),
        new RegExp(place),
      );
      await wh.next();
      await wh.submit("LOCK_ZONE");
      await wh.next();
      assert.equal(await wh.form.locator("[name=quantity0]").count(), 0);
      await wh.submit("COUNT_ZONE");
    }
    await wh.sample("waiting");
    assert.equal(await wh.button("Подтвердить результаты").count(), 0);
    await dir.visit();
    await dir.sample("review", 1440);
    await dir.button("Подтвердить результаты").click();
    await dir.form.waitFor();
    await dir.sample("confirm");
    const review = dir.form.locator("[data-count-review]");
    await review.locator("summary").click();
    assert.equal(await review.locator(":scope > div").count(), 3);
    assert.equal(await review.locator('[data-difference="0"]').count(), 1);
    assert.equal(await review.locator('[data-difference="-1"]').count(), 0);
    await dir.sample("measurements", 1440);
    await dir.submit("CONFIRM_COUNT");
    await wh.visit();
    await wh.tab("journal");
    await wh.button("Документ, место или сотрудник").click();
    await search.fill("ИНВ-019");
    assert.match(await wh.body.innerText(), /Подтверждено/);
    await wh.sample("closed");
    await dir.visit();
    await dir.button("Настроить график").click();
    await dir.form.locator("[data-date=due]").fill("01.02.2027");
    await dir.form.locator("[name=interval]").fill("45");
    await dir.sample("planning", 1440);
    await dir.submit("PLAN_COUNT", "ИНВ-020");
    await wh.visit();
    await wh.button("График").click();
    await wh.dialog.waitFor();
    assert.match(await wh.dialog.innerText(), /45/);
    await wh.escape();
    await wh.button("Начать проверку").click();
    await wh.form.locator("[name=mode]").selectOption("DISPUTE");
    await wh.submit("START_COUNT", "ИНВ-021");
    await wh.next();
    await wh.submit("LOCK_ZONE", "ИНВ-021");
    await wh.next();
    await field.fill("0");
    await wh.button("Сохранить черновик").click();
    await wh.dialog.waitFor({ state: "hidden" });
    await wh.button("Прервать пересчёт").click();
    await wh.submit("INTERRUPT_ZONE", "ИНВ-021");
    await wh.button("Черновики").click();
    await wh.dialog.waitFor();
    assert.match(await wh.dialog.innerText(), /Черновик устарел/);
    await wh.sample("stale");
    await wh.button("Удалить черновик").click();
    await wh.button("Удалить черновик").click();
    await wh.dialog.waitFor({ state: "hidden" });
    await wh.button("Отменить проверку").click();
    await wh.submit("ABORT_COUNT", "ИНВ-021");
    await wh.tab("journal");
    assert.match(await wh.body.innerText(), /Отменена/);
    await wh.sample("aborted");
    await wh.tab("plan");
    await wh.button("Начать проверку").click();
    await wh.form.locator("[name=mode]").selectOption("DISPUTE");
    await wh.submit("START_COUNT", "ИНВ-022");
    await wh.next();
    await wh.submit("LOCK_ZONE", "ИНВ-022");
    await wh.next();
    await field.fill("9");
    await wh.submit("COUNT_ZONE", "ИНВ-022");
    await first.click();
    await wh.body.locator('[data-difference="1"]').first().waitFor();
    assert.match(await wh.body.innerText(), /Больше, чем по учёту/);
    await wh.body.locator("[data-report-difference]").first().click();
    const act = wh.dialog.locator("[data-inventory-act]");
    await act.locator("[name=document]").fill("АКТ-022");
    await act.locator("[name=reason]").fill("Контрольный замер");
    await act.locator("[name=evidence]").fill("Лист ИНВ-022");
    await act.locator("[name=confirmed]").check();
    await wh.sample("surplus-act");
    const sent = wh.page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        r.request().postData()?.includes("REPORT_CASE"),
    );
    await act.locator("button[type=submit]").click();
    assert.equal((await sent).status(), 200);
    await wh.dialog.waitFor({ state: "hidden" });
    await wh.body.waitFor();
    await wh.button("Что мешает завершить").click();
    await wh.dialog
      .getByText(/АКТ-022/)
      .first()
      .waitFor();
    await wh.sample("open-case", 1440);
    await wh.escape();
    await first.click();
    assert.equal(await wh.body.locator("[data-report-difference]").count(), 0);
    assert.match(await wh.body.innerText(), /Акт по замеру · АКТ-022/);
    await wh.sample("referred", 390);
    await wh.button("Отменить проверку").click();
    await wh.submit("ABORT_COUNT", "ИНВ-022");
    console.log(
      "ROLE-INVENTORY-15 HTTPS surplus act, source and open case PASS",
    );
    assert.deepEqual(errors, []);
    console.log(
      "ROLE-INVENTORY-06 WH/DIR blind draft, discrepancy, recount, journal, empty locations and independent confirmation PASS",
    );
  } catch (error) {
    for (const [name, screen] of Object.entries({ wh, dir })) {
      await capture(screen.page, "failed-" + name);
      console.log(
        name,
        (await screen.page.locator("body").innerText()).slice(-800),
      );
    }
    throw error;
  } finally {
    await wh.close();
    await dir.close();
  }
}
