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
  await panel.getByRole("button", { name: "Требуют действия" }).click();
  await panel.getByRole("button", { name: "Сбросить", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 900 });
  const cta = panel.locator("[data-transfer-cta]");
  await cta.click();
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
  if (view === "tools") {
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
    if (kind === "ISOLATE")
      await form.locator("[name=target]").selectOption(quarantine);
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
    await source.reload();
    await area(source).locator("[data-tabs]").waitFor();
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
