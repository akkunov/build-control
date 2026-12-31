import assert from "node:assert/strict";
import { exerciseProfile, profilePage } from "./role-profiles-browser.mjs";
import { labels } from "../apps/web/src/app/profile/labels.ts";

// Work with a real sheet saved by the inventory screen. Change only the
// local row identities to simulate an old draft that still has a valid stamp.
export async function checkProfileSheet(page, origin, tenant, warehouse) {
  const { open, panel, row, ready, shot } = profilePage(
    page,
    origin,
    tenant,
    "WH",
  );
  const openDraft = async () => {
    await open();
    await row("Черновики", "drafts");
    await panel
      .getByText(/^Инвентаризация · \d+$/)
      .first()
      .click();
    await ready("draft");
  };
  await openDraft();
  await panel.getByText(labels.ru.draftWarn, { exact: true }).waitFor();
  await shot("valid-sheet", 390);
  const link = panel.getByRole("link", {
    name: labels.ru.continue,
    exact: true,
  });
  const destination = new URL(await link.getAttribute("href"), origin);
  assert.equal(destination.searchParams.get("document"), warehouse);
  await link.click();
  const inventory = page.locator(
    '[data-supply="inventory"][data-ready="true"]',
  );
  await inventory.locator("[data-inventory]").waitFor();
  assert.equal(
    await inventory
      .locator('select:has(option[value="' + warehouse + '"])')
      .inputValue(),
    warehouse,
  );
  await page.evaluate((id) => {
    const key = Object.keys(sessionStorage).find((k) =>
      k.endsWith(":" + id + ":sheet"),
    );
    if (!key) throw Error("Expected an inventory form");
    const draft = JSON.parse(sessionStorage.getItem(key));
    if (!draft.rows.length) throw Error("Expected inventory rows");
    sessionStorage.setItem(
      key,
      JSON.stringify({ ...draft, rows: ["old-line"] }),
    );
  }, warehouse);
  await openDraft();
  await panel.getByText(labels.ru.draftConflict, { exact: true }).waitFor();
  assert.equal(
    await panel
      .getByRole("link", { name: labels.ru.continue, exact: true })
      .count(),
    0,
  );
  await shot("conflict-sheet", 390);
  await row("Удалить черновик", "delete");
  await row(labels.ru.remove, "drafts");
  assert.ok(
    await page.evaluate(
      (id) =>
        !Object.keys(sessionStorage).some((k) =>
          k.endsWith(":" + id + ":sheet"),
        ),
      warehouse,
    ),
  );
  console.log(
    "ROLE-PROFILE-18 saved inventory sheet, scoped continuation, changed rows and local deletion PASS",
  );
}

// The shared warehouse fixture has a partial delivery, an open case and a
// blocked tool. A read receipt must not hide any of them from the profile.
export async function checkWarehouseProfile(context, origin, tenant) {
  await exerciseProfile(
    context,
    "WH",
    origin,
    tenant,
    async (
      page,
      { panel, open, ready, press, row, shot, url },
      preferences,
    ) => {
      const issues = [];
      page.on("console", (m) => {
        if (["warning", "error"].includes(m.type())) issues.push(m.type());
      });
      const l = labels.ru;
      const shift = async () => {
        await open();
        await row(l.openShift, "shift");
      };
      const noOverlay = async () => {
        assert.equal(
          await page
            .locator("nextjs-portal [data-nextjs-dialog],vite-error-overlay")
            .count(),
          0,
        );
      };
      const shiftLinks = panel.locator('a[href*="&document="]');
      const selected = panel.locator('[data-scope="warehouse"]');
      const project = panel.locator('[data-scope="project"]');
      const search = panel.getByRole("searchbox");
      await page.goto(origin + "/home?tenant=" + tenant + "&role=WH");
      await page
        .locator('header a[href^="/profile?"][href$="#quick"]:visible')
        .click();
      await ready("quick");
      assert.equal(new URL(page.url()).pathname, "/profile");
      assert.match(await page.title(), /BUILD CONTROL/i);
      await shot("brief");
      await press(l.full, "overview");
      assert.match(await panel.innerText(), /QA WH/);
      await noOverlay();
      await shot("active", 1440);
      await panel.locator("header").first().waitFor();
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/v1/auth/projects/delivery") &&
          r.request().postDataJSON().action === "PROFILE",
      );
      await page.reload();
      const profile = await (await response).json();
      assert.equal(profile.action, "PROFILE");
      assert.equal(profile.tenantId, tenant);
      assert.equal(profile.home.role, "WH");
      assert.equal(profile.unread, 0);
      assert.ok(profile.warehouseEvents.length >= 4);
      assert.ok(profile.warehouseEvents.every((n) => n.read));
      const permit = new Set(profile.home.resources.map((w) => w.id));
      const events = new Map(profile.warehouseEvents.map((n) => [n.kind, n]));
      for (const key of ["RESERVE", "DISPATCH", "ESCALATED", "SAFETY"])
        assert.ok(permit.has(events.get(key)?.warehouseId), key);
      await open();
      const bell = page.locator(
        'header a[href*="/inbox"][href$="#quick"]:visible',
      );
      assert.equal(await bell.getAttribute("data-unread"), "false");
      await bell.click();
      await page.locator('[data-feed="quick"]').waitFor();
      for (const tab of ["action", "read", "unread"]) {
        await open();
        await row("Уведомления", "notifications");
        if (tab === "action") await shot("counts", 390);
        const link = panel.locator('a[href$="#' + tab + '"]');
        const number = Number((await link.innerText()).match(/\d+/)?.[0]);
        assert.equal(
          number,
          tab === "unread"
            ? 0
            : tab === "read"
              ? profile.warehouseEvents.length
              : 2,
        );
        await link.click();
        const feed = page.locator('[data-feed="list"][aria-busy="false"]');
        await feed
          .locator('[data-tab="' + tab + '"][aria-pressed="true"]')
          .waitFor();
        assert.equal(await feed.locator("[data-event]").count(), number);
        if (tab === "action")
          assert.ok(await feed.locator('[data-urgent="true"]').count());
      }
      for (const lang of ["ru", "ky"])
        for (const theme of ["light", "dark"]) {
          await preferences(lang, theme);
          await open();
          await row(labels[lang].openShift, "shift");
          assert.equal(
            await page.locator("html").getAttribute("lang"),
            lang + "-KG",
          );
          assert.equal(
            await page.locator("html").getAttribute("data-theme"),
            theme,
          );
          for (const width of [390, 768, 1440, 320]) {
            await shot("documents", width, lang, theme);
            assert.ok((await shiftLinks.count()) >= 4);
            assert.match(await panel.innerText(), /INS-0101/);
            assert.match(await panel.innerText(), /QA-CASE-401/);
            assert.match(await panel.innerText(), /QA-OUT/);
            await noOverlay();
          }
          console.log(
            "ROLE-PROFILE-18 scoped shift, axe",
            lang,
            theme,
            "320/390/768/1440 PASS",
          );
        }
      await preferences("ru", "light");
      await shift();
      const reserve = events.get("RESERVE");
      await selected.selectOption(reserve.warehouseId);
      await project.selectOption(reserve.projectId);
      assert.equal(await selected.inputValue(), reserve.warehouseId);
      assert.equal(await project.inputValue(), reserve.projectId);
      assert.ok((await shiftLinks.count()) >= 2);
      await shot("scoped", 1440);
      await search.fill("missing_12345");
      assert.equal(await shiftLinks.count(), 0);
      await panel.getByText(l.noMatches, { exact: true }).waitFor();
      await shot("missing");
      await panel.locator("[data-reset]").click();
      assert.equal(await selected.inputValue(), "");
      assert.equal(await project.inputValue(), "");
      assert.equal(await search.inputValue(), "");
      await search.fill("ins-0101");
      assert.equal(await shiftLinks.count(), 1);
      await shot("tool", 390);
      await panel.locator("[data-reset]").click();
      await panel.getByRole("button", { name: /К выдаче/ }).click();
      assert.equal(await shiftLinks.count(), 1);
      assert.match(await panel.innerText(), /Нужно обеспечить/);
      await shot("reserve", 1440);
      await panel.locator("[data-reset]").click();
      for (const [event, view] of [
        ["RESERVE", "reserve"],
        ["DISPATCH", "issue"],
        ["ESCALATED", "quarantine"],
        ["SAFETY", "equipment"],
      ]) {
        const record = events.get(event);
        const link = panel.locator(
          'a[href*="&document=' + record.caseId + '"]',
        );
        const target = new URL(await link.getAttribute("href"), origin);
        assert.equal(target.searchParams.get("tenant"), tenant);
        assert.equal(target.searchParams.get("view"), view);
        const reference =
          event === "SAFETY"
            ? "INS-0101"
            : event === "RESERVE"
              ? record.subject.match(/№ ([a-f0-9]{8})$/)?.[1]
              : record.context.document;
        assert.ok(reference);
        await link.focus();
        await page.keyboard.press("Enter");
        await page
          .locator('[data-supply="' + view + '"][data-ready="true"]')
          .waitFor();
        await page.waitForFunction(
          (value) =>
            [
              ...document.querySelectorAll("[data-supply] input[type=search]"),
            ].some((x) => x.value === value),
          reference,
        );
        await noOverlay();
        console.log("ROLE-PROFILE-18 source PASS", event, view);
        await shift();
      }
      await open();
      await row(l.powers, "powers");
      await row(l.handover, "handover");
      await panel.getByText(l.beforeHandover, { exact: true }).waitFor();
      await shot("review", 1440);
      await shot("review", 390);
      const source = panel
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: l.beforeHandover }) });
      await source.getByRole("button").first().click();
      await ready("resource");
      await shot("location");
      assert.equal(new URL(page.url()).pathname, new URL(url).pathname);
      assert.deepEqual(issues, []);
      console.log(
        "ROLE-PROFILE-18 profile, notification counts, controls, warehouse selection, handover, deep links, no console issues PASS",
      );
    },
  );
}
