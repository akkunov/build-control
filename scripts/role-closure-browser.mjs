import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { inspect } from "./role-materials-browser.mjs";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const instrumented = new WeakSet();
const dir = process.env.CLOSURE_SHOTS;
const shot = async (page, name) => {
  if (!dir) return;
  const size = page.viewportSize();
  const more = await page
    .getByRole("main")
    .evaluate((el) => Math.max(0, el.scrollHeight - el.clientHeight));
  // Extend the viewport for the saved image only. Test the original height with axe.
  if (more) await page.setViewportSize({ ...size, height: size.height + more });
  await page.screenshot({ path: join(dir, name + ".png") });
  if (more) await page.setViewportSize(size);
};
async function command(page, action) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/projects/command"), {
      timeout: 15000,
    }),
    action.click(),
  ]);
  assert.ok(response.ok(), "Closure command HTTP " + response.status());
}
async function matrix(page, origin, route, show) {
  if (!instrumented.has(page)) {
    await page.addInitScript({ path: axe });
    instrumented.add(page);
  }
  const variants = dir
    ? [
        ["ky", "light"],
        ["ky", "dark"],
        ["ru", "dark"],
        ["ru", "light"],
      ]
    : [["ru", "light"]];
  for (const [lang, theme] of variants) {
    await page.context().addCookies([
      { name: "bc-language", value: lang, url: origin },
      { name: "bc-theme", value: theme, url: origin },
    ]);
    await page.goto("about:blank");
    await page.goto(origin + route);
    assert.equal(await page.locator("html").getAttribute("lang"), lang + "-KG");
    assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
    const capture = async (tag, selector = "[data-closure]") => {
      const panel = page.locator(selector);
      await panel.waitFor();
      for (const width of dir ? [390, 768, 1440] : [390]) {
        await page.setViewportSize({
          width,
          height: width === 390 ? 900 : 960,
        });
        await panel.evaluate((el) => {
          el.closest("main").scrollTo(0, 0);
          if (el.matches("[data-staff-closing]"))
            el.scrollIntoView({ block: "start" });
        });
        await inspect(
          page,
          panel,
          tag + "-" + lang + "-" + theme,
          width,
          true,
          shot,
        );
        if (lang === "ru" && tag === "project-checks") {
          const bounds = await panel.evaluate((el) =>
            [
              "h1",
              "nav",
              "[data-checklist]",
              "[data-check-total]",
              "label:has(input)",
              "[data-review-close]",
            ].map((sel) => {
              const box = el.querySelector(sel).getBoundingClientRect();
              return [
                sel,
                ...[box.x, box.y, box.width, box.height].map(Math.round),
              ];
            }),
          );
          console.log("Closure bounds", theme, width, JSON.stringify(bounds));
        }
      }
      console.log("Closure browser", tag, lang, theme, "PASS");
    };
    await show(capture, lang, theme);
  }
}
export async function closureFlow({
  page,
  origin,
  tenant,
  projectId,
  roles,
  finalCount,
}) {
  const base = "?tenant=" + tenant,
    project = "/projects" + base + "&project=" + projectId;
  const staff = async (role, kind, reason, tag) => {
    const actor = await roles[role].newPage();
    const form = actor.locator('[data-closing-form="' + kind + '"]');
    await matrix(
      actor,
      origin,
      "/inbox" + base + "&role=" + role.toUpperCase() + "#closing-" + projectId,
      async (capture) => {
        await form.locator("textarea").fill(reason);
        await capture(tag, "[data-staff-closing]");
      },
    );
    if (tag === "eng-request") {
      let commands = 0;
      actor.on("request", (r) => {
        if (r.url().endsWith("/projects/command")) commands++;
      });
      await actor.context().setOffline(true);
      try {
        await actor.waitForFunction(() => !navigator.onLine);
        await actor.locator('[data-cabinet="offline"]').waitFor();
        assert.equal(
          await actor.locator("[data-staff-closing] select").count(),
          0,
        );
        await form.locator("textarea").fill(reason + " ");
        assert.equal(await form.locator("textarea").inputValue(), reason + " ");
        await form.locator("textarea").fill(reason);
        await form.locator("button[type=submit]").click();
        await form
          .getByRole("alert")
          .filter({ hasText: "Нет сети" })
          .waitFor({ timeout: 7000 });
        assert.equal(await form.locator("textarea").inputValue(), reason);
      } finally {
        await actor.context().setOffline(false);
      }
      await actor.waitForFunction(() => navigator.onLine);
      await actor.locator('[data-cabinet="ready"]').waitFor();
      assert.equal(await form.locator("textarea").inputValue(), reason);
      assert.equal(commands, 0);
    }
    await command(actor, form.locator('button[type="submit"]'));
    await actor
      .locator("[data-staff-closing] p[role=status]")
      .waitFor({ timeout: 9000 });
    await actor.reload();
    const detail = actor.locator("[data-staff-closing]");
    await detail
      .getByText("На рассмотрении", { exact: false })
      .first()
      .waitFor({ timeout: 9000 });
    assert.equal(await detail.locator("form").count(), 0);
    await actor.close();
  };
  const panel = page.locator("[data-closure]");
  const click = (key) => panel.locator("[data-" + key + "]").click();
  const queue = async (tab = "") => {
    console.log("Opening director queue", tab || "pending");
    await page.goto(origin + "/requests" + base + tab);
    const row = page.locator(
      '[data-queue-row="CLOSURE"][href*="' + projectId + '"]',
    );
    await row.waitFor({ timeout: 12000 });
    await row.click();
    await page.locator('[data-closure="review"]').waitFor();
  };
  await matrix(page, origin, project + "#closure", async (capture) => {
    await page.locator('[data-group="COUNT"] summary').waitFor();
    assert.ok(await panel.locator("[data-review-close]").isDisabled());
    await capture("project-checks");
    const count = panel.locator('details[data-group="COUNT"]');
    await count.locator("summary").press("Enter");
    assert.match(
      await count.locator("a").first().getAttribute("href"),
      /source=.+group=COUNT/,
    );
    await count.locator("summary").press("Space");
  });
  await staff(
    "eng",
    "REQUEST_CLOSURE",
    "Работы приняты. Инструмент возвращён на центральный склад.",
    "eng-request",
  );
  await queue();
  assert.ok(await panel.locator("[data-before-close]").isDisabled());
  await matrix(
    page,
    origin,
    project + "#closing",
    async (capture, lang, theme) => {
      await click("ask");
      const form = panel.locator('[data-closing-form="ASK_CLOSURE"]');
      await form
        .locator("textarea")
        .fill("Уточните номер итоговой сверки склада.");
      await form.locator("input[data-date]").fill("01.06.2099");
      if (lang === "ru" && theme === "light") {
        await page.reload();
        await click("ask");
        assert.equal(
          await form.locator("textarea").inputValue(),
          "Уточните номер итоговой сверки склада.",
        );
        assert.equal(
          await form.locator("input[data-date]").inputValue(),
          "01.06.2099",
        );
      }
      await capture("dir-ask");
    },
  );
  const stale = await roles.dir.newPage();
  await stale.goto(origin + project + "#closing");
  await stale.locator("[data-reject]").click();
  await stale.locator("textarea").fill("Устаревшее решение");
  await command(page, panel.locator("button[type=submit]"));
  await panel.locator("[data-decision]").waitFor();
  const [conflict] = await Promise.all([
    stale.waitForResponse((r) => r.url().endsWith("/projects/command")),
    stale.locator("button[type=submit]").click(),
  ]);
  assert.equal(conflict.status(), 409);
  await stale.locator("[data-closure] [role=alert]").waitFor();
  assert.ok(await stale.locator("button[type=submit]").isDisabled());
  await stale.close();
  console.log(
    "OPS-22 offline draft, stale decision 409 and repeated submission blocked PASS",
  );
  await queue("#waiting");
  await matrix(page, origin, project + "#closing", async (capture) => {
    await panel.locator("[data-decision]").waitFor();
    assert.equal(await panel.locator("[data-before-close]").count(), 0);
    await capture("dir-waiting");
  });
  await staff(
    "eng",
    "ANSWER_CLOSURE",
    "Итоговая сверка ещё не подтверждена.",
    "eng-answer",
  );
  await queue();
  await matrix(page, origin, project + "#closing", async (capture) => {
    await click("show-log");
    await panel.locator("li").nth(2).waitFor();
    await capture("dir-log");
    await panel.locator("button").first().click();
    await click("reject");
    await panel.locator("textarea").fill("Сверка на объекте ещё не закончена.");
    await capture("dir-reject");
  });
  await command(page, panel.locator("button[type=submit]"));
  await panel.locator("[data-decision]").waitFor();
  await queue("#history");
  await matrix(page, origin, project + "#closing", async (capture) => {
    await panel.locator("[data-decision]").waitFor();
    assert.equal(await panel.locator("[data-ask]").count(), 0);
    await capture("dir-rejected");
  });
  await finalCount();
  await staff(
    "wh",
    "REQUEST_CLOSURE",
    "Склад подтвердил сверку остатков и возврат инструмента.",
    "wh-request",
  );
  await queue();
  await matrix(page, origin, project + "#closing", async (capture) => {
    await panel.locator("[data-before-close]").waitFor();
    assert.ok(await panel.locator("[data-before-close]").isEnabled());
    await capture("dir-ready");
    await click("show-sheet");
    await capture("dir-sheet");
    await panel.locator("button").first().click();
    await click("to-checks");
    await panel.locator("input").fill("Итоговая инвентаризация подтверждена");
    await click("review-close");
    await click("before-close");
    const confirm = panel.getByRole("checkbox");
    const submit = panel.locator("[data-confirm-closure]");
    assert.ok(await submit.isDisabled());
    await capture("dir-confirm");
    await confirm.check();
    await panel.locator("button[type=button]").last().click();
    await click("before-close");
    assert.ok(!(await confirm.isChecked()));
    await confirm.check();
    assert.ok(await submit.isEnabled());
    await capture("dir-checked");
  });
  await command(page, panel.locator("[data-confirm-closure]"));
  const success = page.locator('[data-object-result="success"]');
  await success.waitFor();
  await inspect(page, success, "dir-success-ru-light", 390, true, shot);
  if (dir)
    for (const width of [768, 1440])
      await inspect(page, success, "dir-success-ru-light", width, true, shot);
  await success.locator("[data-closed-project]").click();
  const closed = page.locator('[data-object-result="closed"]');
  await closed
    .getByText("Итоговая инвентаризация подтверждена", { exact: false })
    .waitFor();
  for (const [path, tag] of [
    [project + "#closing", "dir-closed"],
    [project, "project-closed"],
  ]) {
    await matrix(page, origin, path, async (capture) => {
      await closed.waitFor();
      await capture(tag, "[data-object-result]");
    });
  }
  await closed.locator("[data-closed-history]").click();
  await page
    .getByRole("main")
    .getByText("Итоговая инвентаризация подтверждена", { exact: false })
    .first()
    .waitFor();
  const wh = await roles.wh.newPage();
  await wh.goto(origin + "/inbox" + base + "&role=WH#closing-" + projectId);
  await wh
    .locator("[data-staff-closing]")
    .getByText("Объект закрыт", { exact: false })
    .first()
    .waitFor();
  assert.equal(await wh.locator("[data-closing-form]").count(), 0);
  await wh.close();
  await page.reload();
  await closed.waitFor();
  const [listing] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("status=CLOSED")),
    closed.locator('a[href*="status=CLOSED"]').click(),
  ]);
  assert.ok(listing.ok(), "Closed project list HTTP " + listing.status());
  await page.locator("[data-project-card]").first().waitFor();
  assert.ok(
    (await page.locator("[data-project-card]").first().innerText()).includes(
      "Ала-Тоо",
    ),
  );
  await page.goto(origin + project);
  await closed.waitFor();
}
