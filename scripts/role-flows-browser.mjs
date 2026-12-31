import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { summaryLabels } from "../apps/web/src/app/inbox/home-copy.ts";
import { capturePage, inspect } from "./role-materials-browser.mjs";

const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const views = {
  BRG: ["supplies", "deliveries"],
  ENG: ["materials", "dispatch"],
  WH: ["issue", "transit"],
  DIR: ["warehouse", "movements"],
};
const capture = (page, tag) => capturePage(page, tag, process.env.FLOW_SHOTS);

async function followDispatch(page, origin, tenant, role, language) {
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/projects/delivery") &&
      r.request().postDataJSON()?.home === role,
  );
  await page.goto(origin + "/home?tenant=" + tenant + "&role=" + role);
  const { home } = await (await response).json();
  assert.equal(home.role, role);
  const row = home.supply.find(
    (s) => s.source === "DISPATCH" && s.document === "QA-OUT",
  );
  assert.equal(row?.kind, "TRANSIT");
  assert.equal(row.quantity, "12");
  const overview = page.locator('[data-overview="' + role + '"]');
  if (role === "ENG") {
    await overview
      .locator("nav")
      .getByRole("button", {
        name: summaryLabels[language].check,
      })
      .click();
  } else {
    await overview
      .locator("dt button")
      .nth(role === "BRG" ? 3 : 2)
      .click();
  }
  const link = overview.locator(
    '[data-expanded] a[href*="document=' + row.id + '"]',
  );
  const [view, tab] = views[role];
  assert.equal(
    await link.getAttribute("href"),
    "/storage?tenant=" +
      tenant +
      "&view=" +
      view +
      "&document=" +
      row.id +
      "#" +
      tab,
  );
  await link.press("Enter");
  if (role === "BRG") {
    assert.ok(row.detail);
    const supply = page.locator('[data-supply="supplies"][data-ready=true]');
    await supply
      .locator('[data-shipment="' + row.id + '"]')
      .waitFor({ state: "attached" });
    assert.ok(
      (await supply.locator("h1 + p").first().innerText()).includes(row.detail),
    );
  }
  return row.id;
}

async function checkDispatch(
  page,
  origin,
  tenant,
  role,
  language,
  theme,
  expectedId,
) {
  const [view] = views[role];
  const area = page.locator('[data-supply="' + view + '"][data-ready=true]');
  let id = expectedId;
  if (role === "DIR") {
    assert.ok(id);
    await page.goto(
      origin + "/storage?tenant=" + tenant + "&view=warehouse#movements",
    );
    const register = area.locator("[data-journal=moves]");
    await register.getByRole("searchbox").fill("QA-IN");
    const state = register.locator('select:has(option[value="accepted"])');
    const shipment = register.locator('[data-shipment="' + id + '"]');
    await shipment.waitFor({ state: "attached" });
    await state.selectOption("accepted");
    await shipment.waitFor({ state: "detached" });
    await state.selectOption("travel");
  } else {
    id = await followDispatch(page, origin, tenant, role, language);
    if (expectedId) assert.equal(id, expectedId);
  }
  const shipment = area.locator('[data-shipment="' + id + '"]');
  const card = area.locator('details:has([data-shipment="' + id + '"])');
  const summary = card.locator("summary").first();
  await summary.waitFor();
  assert.match(await summary.innerText(), /QA-OUT\b/);
  assert.equal(await area.locator("[data-shipment]").count(), 1);
  await summary.press("Enter");
  await shipment.waitFor();
  const amounts = await shipment.locator("dd").allTextContents();
  assert.deepEqual(
    amounts.map((v) => v.replace(/\s+/g, " ").trim()),
    ["40 г", "28 г", "0 г", "12 г", "0 г", "28 г"],
  );
  assert.equal(
    await card.locator("[data-command=GOOD]").count(),
    role === "BRG" ? 1 : 0,
  );
  assert.ok((await page.title()).trim());
  assert.equal(
    await page.locator("nextjs-portal [data-nextjs-dialog-overlay]").count(),
    0,
  );
  assert.equal(
    await page.locator("html").getAttribute("lang"),
    language + "-KG",
  );
  assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
  const tag = [role, "dispatch", language, theme].join("-");
  for (const width of [320, 390, 768, 1440]) {
    await inspect(
      page,
      area,
      tag,
      width,
      width === 390 || width === 1440,
      capture,
    );
    assert.ok(await shipment.isVisible());
    if (role !== "DIR" && width < 768) {
      const label = summary.locator(":scope > span:nth-child(2)");
      assert.ok(
        await label.evaluate((el) => el.clientWidth >= 120),
        tag + " cramped label at " + width,
      );
    }
  }
  if (role === "BRG" && language === "ru" && theme === "light") {
    const missing = randomUUID();
    await page.goto(page.url().replace(id, missing));
    const search = area.getByRole("searchbox");
    await page.waitForFunction(
      (prefix) =>
        Array.from(document.querySelectorAll("input[type=search]")).some(
          (input) => input.value.includes(prefix),
        ),
      missing.slice(0, 8),
    );
    assert.equal(await area.locator("[data-shipment]").count(), 0);
    await search.fill("");
    await shipment.waitFor({ state: "attached" });
    console.log(
      "ROLE-FLOWS-19 unknown dispatch selects no other shipment, clear restores journal PASS",
    );
  }
  console.log(
    "ROLE-FLOWS-19",
    tag,
    "QA-OUT sent 40 good 28 transit 12, keyboard and axe PASS",
  );
  return id;
}

// All logins read the same movement after partial receipt, with independent scopes.
export async function checkRoleFlows(contexts, origin, tenant) {
  let id;
  for (const role of Object.keys(views)) {
    const context = contexts[role];
    const preferences = ["bc-language", "bc-theme"];
    const saved = (await context.cookies(origin)).filter((c) =>
      preferences.includes(c.name),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.name));
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning")
        errors.push(m.type() + " " + m.text().slice(0, 100));
    });
    try {
      await page.addInitScript({ path: axe });
      for (const language of ["ru", "ky"])
        for (const theme of ["light", "dark"]) {
          // Reopening the same fragment can reuse the previous HTML document.
          await page.goto("about:blank");
          await context.addCookies([
            { name: "bc-language", value: language, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          id = await checkDispatch(
            page,
            origin,
            tenant,
            role,
            language,
            theme,
            id,
          );
        }
      assert.deepEqual(errors, []);
    } catch (error) {
      await capture(page, "failed-" + role);
      throw error;
    } finally {
      await page.close();
      for (const name of preferences) await context.clearCookies({ name });
      if (saved.length) await context.addCookies(saved);
    }
  }
  console.log(
    "ROLE-FLOWS-19 same dispatch across BRG ENG WH DIR, filters and receipt permissions, console clean PASS",
  );
}
