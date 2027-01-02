import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { capturePage } from "./role-materials-browser.mjs";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const roles = {
  ENG: ["acceptance", "defects"],
  BRG: ["submissions", "results"],
  DIR: ["progress"],
};
const shot = async (page, tag) => {
  if (process.env.ACCEPTANCE_SHOTS)
    await page.screenshot({
      path: join(process.env.ACCEPTANCE_SHOTS, tag + ".png"),
    });
};
async function inspect(page, panel, tag, width, deep) {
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
        "input[type=search]",
        "article,[data-volume]",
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
  if (tag.includes("-volume-"))
    await capturePage(page, name, process.env.ACCEPTANCE_SHOTS);
  else await shot(page, name);
  if (tag.includes("ru-light"))
    console.log("Acceptance geometry", name, JSON.stringify(geometry));
  assert.ok(
    geometry.overflow.every((n) => n <= 1),
    name + " overflow " + JSON.stringify(geometry),
  );
  if (deep) {
    const violations = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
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
}
async function testActions(page, panel, view, url) {
  const tab = (key) => panel.locator('[data-filter="' + key + '"]');
  const open = () =>
    panel.locator('article h2 a[href^="#inspect-"]').first().click();
  const detail = panel.locator("[data-inspection]");
  const back = async () => {
    await page.goto(url);
    await page.reload();
    await panel.locator("[data-tabs]").waitFor();
  };
  async function capture(tag) {
    for (const width of [390, 1440])
      await inspect(page, panel, tag + "-ru-light", width, true);
  }
  if (view === "progress" || view === "results") {
    await tab("sites").click();
    await panel.locator("[data-volume]").first().waitFor();
    await panel.locator("select").first().selectOption({ index: 1 });
    await panel.getByRole("button", { name: "Выбрать период" }).click();
    await panel.getByRole("textbox").first().fill("01.01.2020");
    await panel.getByRole("textbox").first().blur();
    await panel.getByText("Принято за период", { exact: true }).waitFor();
    const current = panel.locator("[data-current-volume]");
    await current.first().waitFor();
    assert.equal(
      await current.count(),
      await panel.locator("[data-volume]").count(),
    );
    await capture(view + "-volume");
    await panel
      .getByRole("button", { name: "За всё время", exact: true })
      .click();
    await back();
    if (view === "progress") {
      await tab("issues").click();
      await open();
      await detail.locator("[data-defect]").first().waitFor();
      assert.equal(
        await detail.locator('form,button[type="submit"]').count(),
        0,
      );
      await capture("director-issue");
      await back();
    }
    await tab("history").click();
    await open();
    await detail.locator("[data-report]").waitFor();
    await capture(view + "-decision");
    return;
  }
  const search = panel.getByRole("searchbox");
  await search.fill("no-such-record-00000");
  assert.equal(await panel.locator("[data-assignment]").count(), 0);
  await search.clear();
  if (view === "acceptance") {
    await open();
    const select = detail.locator("form select").first();
    await select.selectOption("partial");
    const amount = detail.locator('input[name="amount"]');
    await amount.fill("0");
    assert.equal(await amount.getAttribute("aria-invalid"), "true");
    await amount.fill("0,5");
    assert.equal(await amount.getAttribute("aria-invalid"), "false");
    await detail.locator("input[name=critical]").check();
    await detail.locator("input[name=action]").waitFor();
    await detail.locator("input[name=acceptedSegment]").fill("Первая часть");
    await detail.locator("input[name=reason]").fill("Проверить стык");
    await detail.locator("input[data-date=due]").fill("31.12.2099");
    await detail.locator("input[name=action]").fill("Участок ограждён");
    await capture("partial");
    await detail
      .getByRole("button", { name: "Проверить решение", exact: true })
      .click();
    const dialog = detail.getByRole("dialog");
    await dialog.getByText("Осталось исправить").waitFor();
    assert.match(await dialog.innerText(), /0,5 /);
    await capture("confirm");
    await dialog.getByRole("button", { name: "Изменить" }).click();
    assert.equal(await amount.inputValue(), "0,5");
    await select.selectOption("reject");
    assert.equal(
      await detail.locator("input[name=acceptedSegment]").count(),
      0,
    );
    await select.selectOption("full");
    assert.equal(await detail.locator("input[name=reason]").count(), 0);
    await back();
  }
  if (view === "submissions") {
    await panel
      .getByRole("button", { name: "Сдать работу", exact: true })
      .click();
    await panel
      .getByRole("dialog")
      .locator('a[href^="#submit-"]')
      .first()
      .click();
    await detail.locator("[name=submissionQty]").fill("0,5");
    await detail.locator("[name=submissionNote]").fill("QA черновик");
    await detail.getByRole("button", { name: "Сохранить черновик" }).click();
    await detail.getByText(/Черновик в очереди/).waitFor();
    await capture("submit");
    await detail
      .getByRole("button", { name: "Проверить сдачу", exact: true })
      .click();
    await detail.getByRole("dialog").getByText("QA черновик").waitFor();
    await page.keyboard.press("Escape");
    await detail.locator('a[href="#"]').click();
    await panel.getByRole("button", { name: "Черновики", exact: true }).click();
    await panel.locator('a[href^="#submit-"]').first().click();
    assert.equal(
      await detail.locator("[name=submissionNote]").inputValue(),
      "QA черновик",
    );
    await detail.getByRole("button", { name: "Удалить черновик" }).click();
    await back();
  }
  await tab("issues").click();
  await open();
  await detail.locator('[data-defect="OPEN"]').first().waitFor();
  if (view === "submissions") {
    await detail.locator("form [name=comment]").waitFor();
    assert.match(await detail.innerText(), /Сдать исправление · 2 /);
    await capture("fix");
  }
  await back();
  await tab("history").click();
  await panel.locator("article h2").first().waitFor();
}
export async function checkAcceptance(contexts, origin, tenant) {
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
    page.setDefaultTimeout(16000);
    try {
      for (const language of ["ru", "ky"])
        for (const theme of ["light", "dark"]) {
          await context.addCookies([
            { name: "bc-language", value: language, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          for (const view of views) {
            const url = origin + "/brigades?tenant=" + tenant + "&view=" + view;
            const tag = [view, language, theme].join("-");
            console.log("ROLE-ACCEPTANCE-03", tag);
            try {
              assert.equal((await page.goto(url))?.status(), 200);
              const panel = page.locator('[data-work-index="' + view + '"]');
              await panel.locator("[data-tabs]").waitFor();
              assert.equal(
                await page.locator("html").getAttribute("lang"),
                language + "-KG",
              );
              assert.equal(
                await page.locator("html").getAttribute("data-theme"),
                theme,
              );
              assert.ok(await panel.locator("article,[data-volume]").count());
              for (const width of [390, 768, 1440])
                await inspect(page, panel, tag, width, width !== 768);
              if (language === "ru" && theme === "light") {
                await testActions(page, panel, view, url);
              }
              assert.deepEqual(errors, []);
              console.log("ROLE-ACCEPTANCE-03", tag, "390/768/1440 PASS");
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
  if (failures.length) throw new AggregateError(failures, "ROLE-ACCEPTANCE-03");

  await verifyReviewCycle(contexts, origin, tenant);
}

// Only the disposable HTTPS fixture. Use a task outside the inventory scenarios.
async function verifyReviewCycle({ BRG, ENG }, origin, tenant) {
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  const url = origin + "/brigades?tenant=" + tenant + "&view=";
  const crew = await BRG.newPage(),
    foreman = await ENG.newPage();
  const day = (n) =>
    new Date(Date.now() + 86400000 * n)
      .toISOString()
      .slice(0, 10)
      .split("-")
      .reverse()
      .join(".");
  const detail = (p) => p.locator("[data-inspection]");
  async function send(p, button, kind) {
    await button.click();
    const dialog = p.getByRole("dialog");
    await dialog.waitFor();
    const [response] = await Promise.all([
      p.waitForResponse((r) => r.url().endsWith("/projects/brigades/command")),
      dialog.getByRole("button").last().click(),
    ]);
    assert.equal(response.status(), 200);
    console.log("ROLE-ACCEPTANCE-03 HTTPS", kind, response.status());
    assert.equal(response.request().postDataJSON().kind, kind);
    const result = await response.json();
    assert.ok(result.id);
    await p.locator("[data-tabs]").waitFor();
    return result.id;
  }
  try {
    for (const page of [crew, foreman]) {
      page.setDefaultTimeout(15000);
      await page.setViewportSize({ width: 390, height: 900 });
    }
    await crew.goto(url + "submissions");
    await crew
      .getByRole("button", { name: "Сдать работу", exact: true })
      .click();
    const pick = crew
      .getByRole("dialog")
      .locator("a")
      .filter({ hasText: "Квартира 106" })
      .first();
    await pick.click();
    await detail(crew).locator("[name=submissionQty]").fill("2");
    await detail(crew).locator("[name=submissionNote]").fill("Проверка стыка");
    const initial = await send(
      crew,
      detail(crew).locator("[data-send]"),
      "SUBMIT",
    );
    await foreman.goto(url + "acceptance#inspect-" + initial);
    const form = detail(foreman).locator("form");
    await form.locator("select").first().selectOption("partial");
    await form.locator("[name=amount]").fill("1");
    await form.locator("[name=acceptedSegment]").fill("Участок у окна");
    await form.locator("[name=reason]").fill("Исправить стык");
    await form.locator("[data-date=due]").fill(day(4));
    await send(
      foreman,
      form.getByRole("button", { name: "Проверить решение" }),
      "REVIEW",
    );
    await crew.reload();
    await crew.locator("[data-tabs]").waitFor();
    await crew.goto(url + "submissions#inspect-" + initial);
    await detail(crew).locator('[data-defect="OPEN"]').waitFor();
    const fix = detail(crew).locator("form");
    await fix.locator("[data-date=started]").fill(day(0));
    await fix.locator("[data-date=finished]").fill(day(0));
    await fix.locator("[name=comment]").fill("Стык исправлен");
    const correction = await send(
      crew,
      fix.getByRole("button", { name: /Сдать исправление/ }),
      "SUBMIT",
    );
    await foreman.reload();
    await foreman.locator("[data-tabs]").waitFor();
    await foreman.goto(url + "acceptance#inspect-" + correction);
    await form.locator("[name=acceptedSegment]").fill("Исправленный стык");
    await send(
      foreman,
      form.getByRole("button", { name: "Проверить решение" }),
      "REVIEW",
    );
    await crew.goto(url + "results#inspect-" + initial);
    await detail(crew).locator('[data-defect="CLOSED"]').waitFor();
    console.log(
      "ROLE-ACCEPTANCE-03 HTTPS mobile 2 submitted, 1 accepted, 1 returned and corrected, CLOSED PASS",
    );
  } catch (e) {
    await shot(crew, "failed-cycle-crew");
    await shot(foreman, "failed-cycle-foreman");
    throw e;
  } finally {
    await crew.close();
    await foreman.close();
  }
}
