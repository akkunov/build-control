import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const views = {
  DIR: ["projects", "work", "teams"],
  ENG: ["sites", "jobs", "crews"],
  BRG: ["mine"],
};

// These sessions use the populated operational stand, including more than one API page.
export async function checkWorkViews(context, origin, role, tenant) {
  const saved = (await context.cookies(origin)).filter((c) =>
    ["bc-language", "bc-theme"].includes(c.name),
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  try {
    for (const language of ["ru", "ky"])
      for (const theme of ["light", "dark"]) {
        await context.addCookies([
          { name: "bc-language", value: language, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        for (const view of views[role]) {
          const path =
            view === "projects"
              ? "/projects?tenant=" + tenant
              : "/brigades?tenant=" + tenant + "&view=" + view;
          const panel = page.locator('[data-work-index="' + view + '"]');
          console.log("ROLE-WORK-02", view, language, theme);
          const response = await page.goto(origin + path);
          assert.equal(response?.status(), 200);
          const search = panel.getByRole("searchbox");
          await search.waitFor({ timeout: 20000 });
          assert.equal(await panel.getByRole("alert").count(), 0);
          assert.equal(
            await page.locator("html").getAttribute("data-theme"),
            theme,
          );
          assert.equal(
            await page.locator("html").getAttribute("lang"),
            language + "-KG",
          );
          assert.ok(await panel.locator("article,tbody tr").count());
          if (view === "projects")
            assert.equal(await panel.locator("[data-project-card]").count(), 6);
          if (view === "jobs" || view === "mine")
            assert.ok(
              Number(
                (await panel.locator('[data-filter="open"]').innerText())
                  .split("·")
                  .at(-1),
              ) > 50,
            );
          await page.addScriptTag({ path: axePath });
          for (const width of [390, 768, 1440]) {
            await page.setViewportSize({
              width,
              height: width === 390 ? 900 : 960,
            });
            const bounds = await panel.evaluate(async (el) => {
              await document.fonts.ready;
              const main = el.closest("main");
              main.scrollTop = 0;
              return [
                document.documentElement.scrollWidth - innerWidth,
                main.scrollWidth - main.clientWidth,
                el.scrollWidth - el.clientWidth,
              ];
            });
            assert.ok(
              bounds.every((v) => v <= 1),
              view + " overflow " + width + " " + JSON.stringify(bounds),
            );
            if (language === "ru" && theme === "light" && width !== 768) {
              const geometry = await panel.evaluate((el) =>
                [
                  "h1",
                  "[data-tabs]",
                  "input[type=search]",
                  "article,table",
                  "tbody tr",
                  "aside",
                ]
                  .map((sel) => {
                    const box = el.querySelector(sel)?.getBoundingClientRect();
                    return box
                      ? [
                          sel,
                          ...[box.x, box.y, box.width, box.height].map(
                            Math.round,
                          ),
                        ]
                      : null;
                  })
                  .filter(Boolean),
              );
              console.log(
                "Work geometry",
                view,
                width,
                JSON.stringify(geometry),
              );
            }
            if (process.env.WORK_SHOTS)
              await page.screenshot({
                path: join(
                  process.env.WORK_SHOTS,
                  [view, language, theme, width].join("-") + ".png",
                ),
              });
            if (width !== 768) {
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
                view + " " + width + " axe " + JSON.stringify(violations),
              );
            }
          }
          await search.fill("zzzz-none-zzzz");
          await panel.getByRole("status").first().waitFor();
          assert.equal(await panel.locator("article,tbody tr").count(), 0);
          await search.clear();
          if (view !== "sites") {
            const tabs = panel.locator("[data-filter]");
            await tabs.nth(1).click();
            assert.equal(
              await tabs.nth(1).getAttribute("aria-pressed"),
              "true",
            );
            await tabs.first().click();
          }
          if (language === "ru" && theme === "light") {
            if (view === "jobs" || view === "mine") {
              const first = panel.locator("[data-assignment]").first();
              const id = await first.getAttribute("data-assignment");
              await panel
                .getByRole("button", { name: "Далее", exact: true })
                .first()
                .click();
              assert.notEqual(await first.getAttribute("data-assignment"), id);
              const target = await first.getAttribute("data-assignment");
              await first.locator("h2 a").click();
              await page.locator("#task-" + target).waitFor();
              if (view === "jobs")
                await checkLocalDraft(page, origin + path, panel);
            } else if (view === "teams") {
              await panel.locator('a[href$="#new-crew"]').click();
              await page
                .getByRole("main")
                .locator("form input")
                .first()
                .waitFor();
            } else if (
              view === "sites" ||
              view === "crews" ||
              view === "work"
            ) {
              await panel
                .locator('button[aria-haspopup="dialog"]')
                .last()
                .click();
              await panel.getByRole("dialog").waitFor();
              await page.keyboard.press("Escape");
              if (view === "sites") {
                await panel.locator('a[href$="#matrix"]').first().click();
                await page.locator("[data-project-progress]").waitFor();
              }
              if (view === "work") {
                await panel.locator('a[href*="#assign-"]').first().click();
                await page.locator("#assign[open]").waitFor();
                assert.equal(
                  await page.locator("#assign select[name=line]").inputValue(),
                  new URL(page.url()).hash.slice(8),
                );
              }
            }
          }
          assert.deepEqual(errors, []);
          console.log(
            "ROLE-WORK-02",
            view,
            language,
            theme,
            "390,768,1440 PASS",
          );
        }
      }
  } finally {
    await page.close();
    await context.addCookies(saved);
  }
}

async function checkLocalDraft(page, url, panel) {
  const sent = [];
  const observe = (req) => {
    if (req.url().endsWith("/brigades/command")) sent.push(req.method());
  };
  page.on("request", observe);
  try {
    await page.goto(url);
    const open = panel.getByRole("button", {
      name: "Назначить работу",
      exact: true,
    });
    await open.click();
    const plan = panel.getByRole("dialog").getByRole("link").first();
    const id = (await plan.getAttribute("href")).split("#assign-").at(-1);
    await plan.click();
    const form = page.locator("#assign[open] form");
    const line = form.locator("select[name=line]");
    const segment = form.locator("input[name=segment]");
    await segment.fill("QA draft only");
    assert.equal(await line.inputValue(), id);
    await form.getByRole("button", { name: "Сохранить черновик" }).click();
    await form.getByText("Черновик сохранён в этой вкладке").waitFor();
    await page.goto(url);
    await panel.locator('[data-filter="drafts"]').click();
    await panel.locator('[data-assignment-draft="' + id + '"] a').click();
    await segment.waitFor();
    assert.equal(await segment.inputValue(), "QA draft only");
    assert.equal(await line.inputValue(), id);
    await form.getByRole("button", { name: "Удалить черновик" }).click();
    await form.getByText("Черновик удалён").waitFor();
    await page.goto(url);
    await panel.locator('[data-filter="drafts"]').click();
    await panel.getByText("Пока нет черновиков в этой вкладке").waitFor();
    assert.deepEqual(sent, []);
    console.log(
      "ROLE-WORK-02 ENG local assignment draft, reopen, delete, no command PASS",
    );
  } finally {
    page.off("request", observe);
  }
}
