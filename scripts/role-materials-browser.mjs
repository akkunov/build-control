import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const roles = {
  WH: ["stock", "catalog", "receipts", "reserve", "issue"],
  BRG: ["supplies"],
  ENG: ["materials", "expense"],
  DIR: ["warehouse"],
};
// [x, y, width, height] of the tab group in the RU light frames.
// Only the compact fixture has fixed title heights. Longer data can wrap.
const tabBounds = {
  stock: [
    [16, 246, 358, 52],
    [256, 217, 686, 48],
  ],
  catalog: [
    [16, 246, 358, 52],
    [256, 217, 686, 48],
  ],
  receipts: [
    [16, 246, 358, 52],
    [256, 217, 686, 48],
  ],
  reserve: [
    [16, 246, 358, 52],
    [256, 217, 686, 48],
  ],
  issue: [
    [16, 246, 358, 50],
    [256, 217, 686, 48],
  ],
  supplies: [
    [16, 196, 358, 50],
    [256, 173, 1152, 48],
  ],
  materials: [
    [16, 196, 358, 50],
    [256, 173, 1152, 48],
  ],
  expense: [
    [16, 140, 358, 50],
    [256, 173, 1152, 48],
  ],
  warehouse: [
    [16, 279, 358, 82],
    [256, 249, 1152, 47],
  ],
};
const shot = async (page, tag) => {
  if (process.env.SUPPLY_SHOTS)
    await page.screenshot({
      path: join(process.env.SUPPLY_SHOTS, tag + ".png"),
    });
};
export async function capturePage(page, name, directory) {
  if (!directory) return;
  const size = page.viewportSize();
  const more = await page.locator("main").evaluate((el) => {
    el.scrollTop = 0;
    document.activeElement?.blur();
    return Math.max(
      0,
      el.scrollHeight - el.clientHeight,
      document.documentElement.scrollHeight - innerHeight,
    );
  });
  try {
    if (more)
      await page.setViewportSize({ ...size, height: size.height + more });
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: join(directory, name + ".png"),
    });
  } finally {
    if (more) await page.setViewportSize(size);
  }
}
export async function inspect(page, panel, tag, width, deep, capture = shot) {
  await page.setViewportSize({ width, height: width === 390 ? 900 : 960 });
  const geometry = await panel.evaluate(async (el) => {
    await document.fonts.ready;
    const main = el.closest("main");
    return {
      overflow: [document.documentElement, main, el].map(
        (x) => x.scrollWidth - x.clientWidth,
      ),
      layout: [
        "h1",
        "[data-tabs]",
        "[data-transfer-cta]",
        "div:has(>label input[type=search]):has(>button)",
        "section > div:first-child:has(h2)",
        "input[type=search]",
        "article,summary,[data-stock-row]",
        "aside",
      ]
        .map((k) => {
          const b = el.querySelector(k)?.getBoundingClientRect();
          return b
            ? [k, ...[b.x, b.y, b.width, b.height].map(Math.round)]
            : null;
        })
        .filter(Boolean),
    };
  });
  const name = tag + "-" + width;
  await capture(page, name);
  if (tag.includes("ru-light"))
    console.log("Supply geometry", name, JSON.stringify(geometry));
  assert.ok(
    geometry.overflow.every((n) => n <= 1),
    name + " overflow " + JSON.stringify(geometry),
  );
  const view = tag.match(/^(\w+)-ru-light$/)?.[1];
  if (view && tabBounds[view] && width !== 768) {
    const expected = tabBounds[view][width === 390 ? 0 : 1];
    const actual = geometry.layout
      .find(([key]) => key === "[data-tabs]")
      .slice(1);
    assert.deepEqual(actual, expected, name + " tab bounds");
  }
  if (deep) {
    const violations = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
        })
      ).violations.map((v) => [
        v.id,
        v.nodes[0].target,
        v.nodes[0].failureSummary,
      ]),
    );
    assert.deepEqual(
      violations,
      [],
      name + " axe " + JSON.stringify(violations),
    );
  }
  return geometry.layout;
}
export async function checkSupply(contexts, origin, tenant) {
  const failures = [];
  for (const [role, views] of Object.entries(roles)) {
    const context = contexts[role],
      page = await context.newPage();
    const saved = (await context.cookies(origin)).filter((c) =>
      ["bc-language", "bc-theme"].includes(c.name),
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript({ path: axePath });
    page.setDefaultTimeout(20000);
    page.on("response", (r) => {
      if (r.status() >= 400)
        console.log("supply response", r.status(), new URL(r.url()).pathname);
    });
    try {
      for (const language of ["ru", "ky"])
        for (const theme of ["light", "dark"]) {
          await context.addCookies([
            { name: "bc-language", value: language, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          for (const view of views) {
            const url = origin + "/storage?tenant=" + tenant + "&view=" + view;
            const tag = [view, language, theme].join("-");
            console.log("ROLE-MATERIALS-04", tag);
            try {
              assert.equal((await page.goto(url))?.status(), 200);
              const panel = page.locator('[data-supply="' + view + '"]');
              await panel
                .locator("[data-tabs], [role=alert]")
                .first()
                .waitFor();
              assert.equal(
                await panel.getAttribute("data-ready"),
                "true",
                await panel.innerText(),
              );
              assert.equal(
                await page.locator("html").getAttribute("lang"),
                language + "-KG",
              );
              assert.equal(
                await page.locator("html").getAttribute("data-theme"),
                theme,
              );
              assert.ok((await panel.locator("[data-filter]").count()) >= 3);
              assert.equal(await panel.locator("h1").count(), 1);
              for (const width of [390, 768, 1440])
                await inspect(page, panel, tag, width, width !== 768);
              if (language === "ru" && theme === "light") {
                await testActions(page, panel, view, url);
              }
              assert.deepEqual(errors, []);
              console.log("ROLE-MATERIALS-04", tag, "390/768/1440 PASS");
            } catch (error) {
              await shot(page, "failed-" + tag);
              console.error(tag, error);
              failures.push(error);
            }
          }
        }
    } catch (error) {
      await shot(page, "failed-" + role);
      throw error;
    } finally {
      await page.close();
      await context.addCookies(saved);
    }
  }
  if (!failures.length) await verifyReserve(contexts.WH, origin, tenant);
  if (failures.length) throw new AggregateError(failures, "ROLE-MATERIALS-04");
}
async function testActions(page, panel, view) {
  const tab = (key) => panel.locator('[data-filter="' + key + '"]');
  const form = panel.locator("form[data-supply-form]");
  const search = panel.getByRole("searchbox");
  await search.fill("no-match-quantity");
  await search.fill("");
  for (const x of await panel.locator("[data-filter]").all()) {
    await x.click();
    assert.equal(await x.getAttribute("aria-pressed"), "true");
  }
  await panel.locator("[data-filter]").first().click();
  if (view === "stock") {
    await panel.getByRole("button", { name: "Только с резервом" }).click();
    await panel.getByRole("button", { name: "Выбрать дату" }).click();
    await panel.locator("input[type=date]").fill("2026-12-01");
  } else if (view === "catalog") {
    await panel.getByRole("button", { name: "Архив", exact: true }).click();
    await panel.getByRole("button", { name: "Активные позиции" }).click();
  } else if (view === "receipts") {
    await panel
      .getByRole("button", { name: "Новый приход", exact: true })
      .first()
      .click();
    await form.locator("[name=supplier]").fill("QA-черновик");
    await form.getByRole("button", { name: "Сохранить черновик" }).click();
    await page.reload();
    await tab("drafts").click();
    await panel
      .locator("details")
      .filter({ hasText: "QA-черновик" })
      .locator("summary")
      .click();
    await panel.locator("details[open] button").first().click();
    assert.equal(
      await form.locator("[name=supplier]").inputValue(),
      "QA-черновик",
    );
    assert.equal(await form.locator("[name=confirmed]").isChecked(), false);
  } else if (["warehouse", "materials", "supplies"].includes(view)) {
    if (view === "warehouse") {
      const balance = panel.getByRole("combobox", { name: "Все остатки" });
      await balance.selectOption("held");
      assert.ok(await panel.locator("[data-stock-row]").count());
      await balance.selectOption("");
      const store = panel.getByRole("combobox", { name: "Все склады" });
      await store.selectOption({ index: 1 });
      await store.selectOption("");
    }
    await panel
      .getByRole("button", {
        name: view === "supplies" ? "Запросить материал" : "Новая заявка",
        exact: true,
      })
      .click();
    await form.waitFor();
    assert.ok(
      (await form.locator("select[name=need] option").count()) > 1,
      "material choices for " + view,
    );
    await form.locator("[name=need]").selectOption({ index: 1 });
    assert.ok((await form.locator("[name=warehouse] option").count()) > 1);
  } else if (view === "reserve" || view === "issue") {
    if (view === "reserve") await tab("history").click();
  } else if (view === "expense") {
    await panel
      .getByRole("button", { name: /Проверить расход/ })
      .first()
      .click();
    await panel.locator("dialog #consumption[open]").waitFor();
  }
  if (await panel.locator("dialog[open]").count()) {
    await inspect(page, panel, view + "-dialog-ru-light", 390, true);
    await page.keyboard.press("Escape");
    await panel.locator("dialog[open]").waitFor({ state: "hidden" });
  }
}

// Independent disposable employee session. A release restores the original free amount.
async function verifyReserve(context, origin, tenant) {
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  const saved = (await context.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  const page = await context.newPage();
  const base = origin + "/storage?tenant=" + tenant + "&view=";
  try {
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(base + "expense");
    await page.locator("[data-supply] [role=alert]").waitFor();
    assert.equal(
      await page
        .locator("[data-supply] form,[data-supply] [data-filter]")
        .count(),
      0,
    );
    await page.goto(base + "stock");
    await page.locator('[data-supply="stock"] [data-tabs]').waitFor();
    await page.locator("nav:visible summary").click();
    await page
      .locator('nav:visible a[href*="view=reserve"]:visible')
      .first()
      .click();
    const area = page.locator('[data-supply="reserve"][data-ready="true"]');
    const form = area.locator("form[data-supply-form]");
    async function change(kind) {
      const row = area
        .locator("details")
        .filter({ has: page.locator('[data-command="' + kind + '"]') })
        .filter({ hasText: "Цемент М400" })
        .first();
      await row.locator("summary").click();
      await row
        .locator('[data-command="' + kind + '"]')
        .first()
        .click();
      if (kind === "RESERVE") {
        await form
          .locator('[name="location"]')
          .selectOption({ label: "Основная зона" });
        const tomorrow = new Date(Date.now() + 86400000)
          .toISOString()
          .slice(0, 10);
        await form.locator('[name="expires"]').fill(tomorrow + "T23:00");
      } else
        await form.locator('[name="reason"]').fill("Проверка снятия резерва");
      await form.locator('[name="quantity"]').fill("1");
      await form.locator('[name="confirmed"]').check();
      await shot(page, kind + "-ru-light-390");
      const [response] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url() === origin + "/api/v1/auth/projects/reservations/command",
        ),
        form.locator('button[type="submit"]').click(),
      ]);
      assert.equal(response.status(), 200, kind);
      const result = await response.json();
      assert.equal(result.quantity, "1");
      await form.waitFor({ state: "detached" });
      await area.locator("[data-tabs]").waitFor();
      return result;
    }
    const first = await change("RESERVE");
    const released = await change("RELEASE");
    assert.equal(released.holdId, first.holdId);
    assert.equal(released.version, first.version + 1);
    console.log(
      "ROLE-MATERIALS-04 HTTPS mobile reserve and release, warehouse expense denied PASS",
    );
  } catch (error) {
    await shot(page, "failed-hold");
    throw error;
  } finally {
    await page.close();
    await context.addCookies(saved);
  }
}
