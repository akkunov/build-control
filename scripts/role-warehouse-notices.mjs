import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { inspect } from "./role-materials-browser.mjs";

const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const shot = async (page, name) => {
  if (process.env.ALERT_SHOTS)
    await page.screenshot({
      path: join(process.env.ALERT_SHOTS, name + ".png"),
    });
};
const endpoint = "/api/v1/auth/projects/delivery";

// All receipts, including the deliberately lost response, go to the actual server.
export async function checkWarehouseNotices(context, origin, tenant, fixture) {
  const page = await context.newPage(),
    errors = [],
    issues = [];
  const saved = (await context.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  page.setDefaultTimeout(16000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (["warning", "error"].includes(msg.type()))
      issues.push(
        msg
          .text()
          .replace(/https?:\/\/\S+/g, "[URL]")
          .slice(0, 110),
      );
  });
  await page.addInitScript({ path: axe });
  const panel = page.locator('[data-notices="WH"]');
  const at = (name) =>
    panel.locator('[data-feed="' + name + '"][aria-busy="false"]');
  const list = at("list"),
    detail = at("detail"),
    dialog = at("confirm");
  const base = origin + "/inbox?tenant=" + tenant + "&role=WH";
  const request = (action) =>
    page.waitForResponse(
      (r) =>
        r.url().endsWith(endpoint) &&
        r.request().postDataJSON().action === action,
    );
  const ready = async () => {
    await list.waitFor();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelector("main")?.scrollTo(0, 0);
    });
  };
  const tab = (name) => list.locator('[data-tab="' + name + '"]');
  const rows = list.locator("[data-event]");
  const reverse = () => panel.locator("[data-back]").first().click();
  const capture = async (name, width = 390) => {
    await panel.locator('[data-feed][aria-busy="false"]').waitFor();
    await page.evaluate(() => {
      document.querySelector("main")?.scrollTo(0, 0);
      window.scrollTo(0, 0);
    });
    await page.mouse.move(0, 0);
    await inspect(page, panel, "wh-" + name + "-ru-light", width, true, shot);
  };
  const inbox = async () => {
    const [result] = await Promise.all([request("INBOX"), page.goto(base)]);
    assert.equal(result.status(), 200);
    const body = await result.json();
    assert.equal(body.action, "INBOX");
    await ready();
    return body.items;
  };
  try {
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    await page.goto(origin + "/home?tenant=" + tenant + "&role=WH");
    const bell = page.locator(
      'header a[href*="/inbox"][href$="#quick"]:visible',
    );
    await bell.first().click();
    await at("quick").waitFor();
    assert.equal(new URL(page.url()).pathname, "/inbox");
    assert.match(await page.title(), /BUILD CONTROL/i);
    await capture("quick");
    await at("quick").locator("[data-full]").click();
    await ready();
    assert.equal(await tab("all").getAttribute("aria-pressed"), "true");
    await capture("compact", 320);
    const before = await inbox();
    const fresh = before.filter((n) => !n.read);
    assert.ok(fresh.length >= 2, "expected distinct unread versions");
    if (!fixture)
      assert.ok(fresh.length >= 3, "batch must contain multiple notifications");
    assert.equal(await rows.count(), Math.min(before.length, 12));
    await tab("unread").click();
    await capture("new");
    assert.equal(await rows.count(), Math.min(fresh.length, 12));
    await tab("action").click();
    await capture("work");
    const workCount = await rows.count();
    await tab("all").click();
    await list.locator("[data-help]").click();
    await capture("help", 1440);
    await list.locator("[data-help]").click();
    await list.locator("[data-filter]").click();
    const search = list.getByRole("searchbox");
    await search.fill("not-a-real-notice-999");
    await list.locator("[data-empty]").waitFor();
    assert.equal(await rows.count(), 0);
    await capture("missing");
    await search.fill("");
    const choose = list.locator("[data-select=warehouse]");
    const warehouse = before.find((n) => n.warehouseId);
    assert.ok(warehouse);
    await choose.selectOption(warehouse.warehouseId);
    assert.equal(
      await rows.count(),
      Math.min(
        12,
        before.filter((n) => n.warehouseId === warehouse.warehouseId).length,
      ),
    );
    await capture("filters", 1440);
    await list.locator("[data-clear]").click();
    for (const [field, key] of [
      ["project", "projectId"],
      ["kind", "kind"],
    ]) {
      const choice = before.find((n) => n[key]);
      if (!choice && fixture && field === "project") continue;
      assert.ok(choice, "expected a " + field + " in the warehouse feed");
      await list
        .locator('[data-select="' + field + '"]')
        .selectOption(choice[key]);
      assert.equal(
        await rows.count(),
        Math.min(12, before.filter((n) => n[key] === choice[key]).length),
      );
      await capture(field, 1440);
      await list.locator("[data-clear]").click();
    }
    const specific = before.find((n) => n.urgent) ?? fresh[0];
    await search.fill(specific.urgent ? "INS-0101" : specific.subject);
    assert.ok(await rows.count());
    await capture("match");
    await list.locator("[data-clear]").click();
    await list.locator("[data-filter]").click();
    await list.locator("[data-batch]").click();
    await dialog.waitFor();
    await capture("confirm", 1440);
    await dialog.locator("[data-cancel]").click();
    await ready();
    // Use the actual links and check the authorized register's search value.
    if (!fixture) {
      for (const [kind, view] of [
        ["RESERVE", "reserve"],
        ["DISPATCH", "issue"],
        ["ESCALATED", "quarantine"],
      ]) {
        const item = before.find((n) => n.kind === kind);
        assert.ok(item, kind);
        const reference =
          kind === "RESERVE"
            ? item.subject.match(/№ ([a-f0-9]{8})$/)?.[1]
            : item.context?.document;
        assert.ok(reference, kind);
        await list
          .locator('[data-event="' + kind + '"]')
          .first()
          .click();
        const link = detail.locator("[data-target]");
        const route = new URL(await link.getAttribute("href"), origin);
        assert.equal(route.searchParams.get("document"), item.caseId);
        assert.equal(route.searchParams.get("view"), view);
        await link.click();
        const source = page.locator(
          '[data-supply="' + view + '"][data-ready="true"]',
        );
        await source.waitFor();
        await page.waitForFunction(
          (expected) =>
            [
              ...document.querySelectorAll("[data-supply] input[type=search]"),
            ].some((node) => node.value === expected),
          reference,
        );
        await shot(page, "wh-" + view + "-ru-light-1440");
        await page.goBack();
        await detail.waitFor();
        if (kind === "ESCALATED") {
          // Move focus as soon as the list reappears, before the next paint.
          await panel.evaluate((root, event) => {
            const observer = new MutationObserver(() => {
              const row = root.querySelector(
                '[data-feed="list"] [data-event="' + event + '"]',
              );
              if (!row) return;
              observer.disconnect();
              row.focus();
            });
            observer.observe(root, {
              subtree: true,
              childList: true,
              attributes: true,
            });
          }, specific.kind);
        }
        await reverse();
        await ready();
        console.log("ROLE-NOTIFICATIONS-17 register and back PASS", kind);
      }
    }
    const selected = list
      .locator('[data-event="' + specific.kind + '"]')
      .first();
    if (fixture) await selected.focus();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(true)),
          ),
        ),
    );
    assert.ok(await selected.evaluate((row) => row === document.activeElement));
    assert.equal(new URL(page.url()).pathname, "/inbox");
    assert.ok((await page.title()).trim());
    assert.deepEqual(issues, []);
    await page.keyboard.press("Enter");
    await detail.waitFor();
    assert.match(new URL(page.url()).hash, /^#notice-/);
    if (specific.urgent) assert.match(await detail.innerText(), /ИНВ|INS-0101/);
    await capture("detail");
    await capture("detail", 1440);
    const dest = detail.locator("[data-target]");
    const target = new URL(await dest.getAttribute("href"), origin);
    assert.equal(target.pathname, "/storage");
    assert.equal(target.searchParams.get("document"), specific.caseId);
    assert.equal(target.searchParams.get("tenant"), tenant);
    if (specific.urgent || fixture) {
      await dest.click();
      await page.locator('[data-supply][data-ready="true"]').waitFor();
      console.log(
        "ROLE-NOTIFICATIONS-17 register opened",
        target.searchParams.get("view"),
      );
      if (specific.urgent)
        await page
          .getByRole("main")
          .getByText(/INS-0101/)
          .first()
          .waitFor();
      await shot(page, "wh-target-ru-light-1440");
      await page.goBack();
      await detail.waitFor();
      console.log(
        "ROLE-NOTIFICATIONS-17 register and back PASS",
        specific.kind,
      );
    }
    const chosen = specific.read ? fresh[0] : specific;
    if (specific.read) {
      await page.goto(base + "#notice-" + chosen.kind + chosen.caseId);
      await detail.waitFor();
    }
    const [single] = await Promise.all([
      request("READ"),
      detail.locator("[data-mark]").click(),
    ]);
    assert.equal(single.status(), 200);
    assert.equal(single.request().postDataJSON().caseId, chosen.caseId);
    await detail.locator("[data-read]").waitFor();
    await capture("marked");
    await reverse();
    const after = await inbox();
    assert.ok(
      after.find((n) => n.kind === chosen.kind && n.caseId === chosen.caseId)
        ?.read,
    );
    assert.ok(after.some((n) => !n.read));
    await tab("read").click();
    await capture("read");
    await tab("action").click();
    assert.equal(await rows.count(), workCount);
    await tab("all").click();
    await capture("one");
    assert.deepEqual(errors, []);
    console.log(
      "ROLE-NOTIFICATIONS-17 WH /inbox, quick list, keyboard, search, filters, cancel and personal receipt PASS",
      "console warnings/errors",
      issues.length,
      issues,
    );
    issues.length = 0;
    if (fixture) {
      const item = after.find((n) => !n.read && n.kind === "COUNT");
      assert.ok(item);
      await list.locator("[data-batch]").click();
      await dialog.waitFor();
      await fixture.post(
        "projects/storage/command",
        {
          kind: "START_COUNT",
          warehouseId: item.caseId,
          expectedVersion: item.version,
          confirmed: true,
          document: "ИНВ-027",
          mode: "PERIODIC",
          reason: "Периодическая проверка",
        },
        context,
      );
      const [rejected] = await Promise.all([
        request("READ"),
        dialog.locator("[data-confirm]").click(),
      ]);
      assert.equal(rejected.status(), 403);
      await list.getByText(/Событие изменилось/).waitFor();
      await list.locator('[data-event="COUNT_ACTIVE"]').waitFor();
      await capture("changed");
      console.log(
        "ROLE-NOTIFICATIONS-17 changed count while confirmation open PASS",
      );
    }
    await list.locator("[data-batch]").click();
    await dialog.waitFor();
    await capture("rest");
    // Preserve the browser's pinned QA TLS connection. Drop only the first
    // successful READ response, after the real server has committed it.
    await page.evaluate((path) => {
      const send = window.fetch;
      window.fetch = async (...args) => {
        const response = await send(...args);
        if (
          response.url.endsWith(path) &&
          response.ok &&
          typeof args[1]?.body === "string" &&
          JSON.parse(args[1].body).action === "READ"
        ) {
          window.fetch = send;
          await response.arrayBuffer();
          window.receiptLost = true;
          throw new TypeError("Simulated response loss");
        }
        return response;
      };
    }, endpoint);
    let receiptAttempts = 0;
    page.on("request", (r) => {
      if (r.url().endsWith(endpoint) && r.postDataJSON().action === "READ")
        receiptAttempts++;
    });
    const written = request("READ");
    await dialog.locator("[data-confirm]").click();
    await list.locator("[data-batch]:disabled").waitFor();
    assert.equal(await page.evaluate(() => window.receiptLost), true);
    const lost = (await written).request().postDataJSON();
    assert.ok(lost?.commandKey);
    if (!fixture)
      assert.equal(
        (lost.additional?.length ?? 0) + 1,
        after.filter((n) => !n.read).length,
      );
    assert.equal(lost.viewAs, "WH");
    const final = await inbox();
    assert.ok(final.length && final.every((n) => n.read));
    const urgentIds = (items) =>
      items
        .filter((n) => n.urgent)
        .map((n) => n.caseId)
        .sort();
    assert.equal(final.length, before.length);
    assert.deepEqual(urgentIds(final), urgentIds(before));
    if (!fixture) assert.ok(urgentIds(final).length > 0);
    await capture("all-read");
    await tab("unread").click();
    await list.locator("[data-empty]").waitFor();
    assert.equal(await rows.count(), 0);
    await capture("no-new");
    await tab("action").click();
    if (!fixture) assert.equal(await rows.count(), workCount);
    await capture("still-open", 1440);
    await tab("all").click();
    await context.setOffline(true);
    try {
      // The feed must disappear on disconnect, before any user interaction.
      const offline = page.locator('[data-cabinet="offline"]');
      await offline.getByText(/Нет подключения/).waitFor();
      assert.equal(await page.locator("[data-event]").count(), 0);
      await offline.getByRole("button", { name: "Обновить" }).click();
      await offline.getByText(/Нет подключения/).waitFor();
      assert.equal(await page.locator("[data-event]").count(), 0);
      await shot(page, "wh-offline-ru-light-1440");
    } finally {
      await context.setOffline(false);
    }
    await ready();
    assert.equal(await list.locator("[data-batch]").isDisabled(), true);
    assert.equal(receiptAttempts, 1);
    await page.goto(base + "#notice-COUNT00000000-0000-4000-a000-000000000000");
    await detail
      .getByText(/Событие изменилось/)
      .first()
      .waitFor();
    assert.equal(await detail.locator("[data-mark],[data-target]").count(), 0);
    await capture("gone");
    assert.equal(
      await page
        .locator("nextjs-portal [data-nextjs-dialog],vite-error-overlay")
        .count(),
      0,
    );
    assert.deepEqual(errors, []);
    console.log(
      "ROLE-NOTIFICATIONS-17 HTTPS loss after commit, no duplicate, reconnect, stale link, read does not close PASS",
      before.length,
      "items",
      workCount,
      "actions",
      "intentional fault diagnostics",
      issues.length,
      issues,
    );
  } catch (e) {
    await shot(page, "failed-warehouse");
    console.log(
      "WH notification state",
      new URL(page.url()).pathname,
      (await page.locator("body").innerText()).slice(0, 430),
      issues,
      errors,
    );
    throw e;
  } finally {
    for (const name of ["bc-language", "bc-theme"])
      await context.clearCookies({ name });
    if (saved.length) await context.addCookies(saved);
    await page.close();
  }
}
