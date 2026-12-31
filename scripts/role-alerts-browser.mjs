import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { inspect } from "./role-materials-browser.mjs";

const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
async function shot(page, name) {
  if (process.env.ALERT_SHOTS)
    await page.screenshot({
      path: join(process.env.ALERT_SHOTS, name + ".png"),
    });
}
export async function checkClarification(
  director,
  engineer,
  origin,
  tenant,
  id,
  deadline,
) {
  const page = await director.newPage(),
    reply = await engineer.newPage();
  const queue = origin + "/requests?tenant=" + tenant;
  for (const p of [page, reply]) {
    p.setDefaultTimeout(15000);
    await p.setViewportSize({ width: 1440, height: 960 });
    await p.addInitScript({ path: axe });
  }
  const question = "Какой остаток есть у бригады?",
    answer = "Свободного остатка нет. Дополнительно требуется 6 г.";
  try {
    await page.goto(queue);
    const entry = page.locator('[data-queue-row="DEMAND"][href*="' + id + '"]');
    await entry.click();
    const main = page.getByRole("main");
    await main
      .getByRole("button", { name: "Запросить уточнение", exact: true })
      .click();
    const form = main.locator("[data-clarify=ask]");
    await form.locator("textarea").fill(question);
    const due = form.locator('[data-date="replyBy"]');
    await due.fill("31.02.2027");
    await form.getByRole("alert").waitFor();
    await due.fill(deadline.split("-").reverse().join("."));
    await page.reload();
    assert.equal(await form.locator("textarea").inputValue(), question);
    assert.equal(
      await due.inputValue(),
      deadline.split("-").reverse().join("."),
    );
    assert.equal(
      await main
        .getByRole("button", { name: "Подтвердить", exact: true })
        .count(),
      0,
    );
    await page.setViewportSize({ width: 390, height: 900 });
    await form.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await inspect(page, form, "dir-ask-ru-light", 390, true, shot);
    await form.locator("button:not([type])").click();
    await main.getByText("Вопрос отправлен прорабу", { exact: true }).waitFor();
    await page.goto(queue + "#waiting");
    await entry.waitFor();
    await shot(page, "dir-sent-ru-light-390");
    await reply.goto(
      origin + "/inbox?tenant=" + tenant + "&role=ENG#notice-DEMAND" + id,
    );
    const response = reply.locator("[data-clarify=answer]");
    if (!(await response.isVisible()))
      await reply
        .getByRole("main")
        .getByRole("button", { name: "Обновить", exact: true })
        .click();
    await response.waitFor({ timeout: 22000 });
    assert.ok(
      (await reply.locator("#notice-detail").innerText()).includes(question),
    );
    await response.locator("textarea").fill(answer);
    await inspect(reply, response, "eng-answer-ru-light", 1440, true, shot);
    await response.locator("button").click();
    await reply
      .getByText("Ответ отправлен директору", { exact: true })
      .waitFor();
    await page.goto(queue);
    await entry.click();
    await main.getByText(answer, { exact: true }).last().waitFor();
    await main
      .getByText(question, { exact: true })
      .first()
      .scrollIntoViewIfNeeded();
    await shot(page, "dir-replied-ru-light-390");
    assert.equal(
      await main
        .getByRole("button", { name: "Подтвердить", exact: true })
        .count(),
      1,
    );
    console.log(
      "OPS-21 HTTPS DIR question, date, restored draft, ENG answer and same case history PASS",
    );
  } catch (error) {
    for (const [p, tag] of [
      [page, "director"],
      [reply, "engineer"],
    ]) {
      console.log(
        "OPS-21",
        tag,
        p.url().split("?")[0],
        (await p.locator("body").innerText()).slice(-650),
      );
      await shot(p, "failure-" + tag);
    }
    throw error;
  } finally {
    await page.close();
    await reply.close();
  }
}
export async function checkRoleAlerts(contexts, origin, tenant) {
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
  const errors = [];
  for (const [role, context] of Object.entries(contexts)) {
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on("pageerror", (err) => errors.push(err.message));
    await page.addInitScript({ path: axe });
    const saved = (await context.cookies(origin)).filter((c) =>
      ["bc-language", "bc-theme"].includes(c.name),
    );
    const base =
      origin +
      "/inbox?tenant=" +
      tenant +
      (role === "DIR" ? "" : "&role=" + role);
    const main = page.getByRole("main");
    try {
      for (const language of ["ru", "ky"])
        for (const theme of ["light", "dark"]) {
          const tag = role.toLowerCase() + "-",
            suffix = "-" + language + "-" + theme;
          const sample = async (panel, name) => {
            await page.mouse.move(0, 0);
            for (const width of [390, 768, 1440]) {
              await page.evaluate(() => {
                window.scrollTo(0, 0);
                document.querySelector("main")?.scrollTo(0, 0);
                document.activeElement?.blur();
              });
              await inspect(
                page,
                panel,
                tag + name + suffix,
                width,
                true,
                shot,
              );
              if (language === "ru" && width !== 768 && name === "queue") {
                const metrics = await panel.evaluate((el) =>
                  Object.fromEntries(
                    [
                      "header button",
                      "[data-risk]",
                      "[data-queue-tabs]",
                      "[data-queue-filters]",
                      "[data-queue-list]",
                      "[data-queue-row]",
                    ].flatMap((key) => {
                      const b = el.querySelector(key)?.getBoundingClientRect();
                      return b
                        ? [[key, [b.x, b.y, b.width, b.height].map(Math.round)]]
                        : [];
                    }),
                  ),
                );
                console.log(
                  "OPS-21 bounds",
                  theme,
                  width,
                  JSON.stringify(metrics),
                );
              }
            }
          };
          await context.addCookies([
            { name: "bc-language", value: language, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          await page.goto(base);
          const panel = main.locator('[data-notices="' + role + '"]');
          await panel.waitFor();
          await sample(panel, "inbox");
          if (role === "WH" && (await panel.locator("[data-filter]").count())) {
            await panel.locator("[data-filter]").click();
          }
          const search = panel.getByRole("searchbox");
          if (await search.count()) {
            await search.fill("no-such-alert-999");
            assert.equal(await panel.locator("[data-event]").count(), 0);
            await search.fill("");
            await panel.locator("[data-count=risks]").click();
            assert.equal(
              await panel.locator("[data-event][data-urgent=false]").count(),
              0,
            );
            await panel.locator("[data-count=risks]").click();
            await panel.locator("[data-event]").first().click();
            assert.match(new URL(page.url()).hash, /^#notice-/);
          }
          if (role === "DIR") {
            await page.goto(origin + "/requests?tenant=" + tenant);
            const desk = main.locator("[data-approvals][data-ready=true]");
            await desk.waitFor();
            await sample(desk, "queue");
            await desk.locator("[aria-controls=queue-extra]").click();
            const icons = await desk
              .locator("[data-icon]")
              .evaluateAll((nodes) =>
                nodes.map((n) => [
                  n.dataset.icon,
                  getComputedStyle(n).maskImage,
                  n.offsetWidth,
                  n.offsetHeight,
                ]),
              );

            assert.ok(
              icons.length >= 5 &&
                icons.every(
                  ([name, src, w, h]) =>
                    src.includes("/_next/static/media/" + name + ".") &&
                    src.includes(".svg") &&
                    w === (name === "down" ? 18 : name === "next" ? 16 : 19) &&
                    h === w,
                ),
            );
            await sample(desk, "filters");
            await desk.getByRole("searchbox").fill("no-such-case-999");
            assert.equal(await desk.locator("[data-queue-row]").count(), 0);
            await sample(desk, "no-results");
            await desk.getByRole("status").getByRole("button").click();
            if (await desk.locator("[data-risk]").count()) {
              await desk.locator("[data-risk] button").click();
              await desk.locator("[data-safety-detail]").waitFor();
              await sample(desk, "safety");
              await desk.locator("header button").click();
            }
            for (const tab of ["waiting", "watching", "local", "pending"]) {
              await desk.locator("[data-queue-tab=" + tab + "]").click();
              if (tab !== "pending") await sample(desk, tab);
            }
            await desk.locator("header button").click();
            assert.equal(new URL(page.url()).hash, "#history");
            await sample(desk, "history");
            await desk.locator("header button").click();
            assert.equal(new URL(page.url()).hash, "#pending");
          }
          console.log("OPS-21 role", role, language, theme, "PASS");
        }
    } catch (error) {
      console.log(
        "OPS-21 failed",
        role,
        (await main.innerText()).slice(0, 520),
      );
      await shot(page, "failed-" + role);
      throw error;
    } finally {
      for (const name of ["bc-language", "bc-theme"])
        await context.clearCookies({ name });
      if (saved.length) await context.addCookies(saved);
      await page.close();
    }
  }
  assert.deepEqual(errors, []);
  if (contexts.WH) {
    const { checkWarehouseNotices } =
      await import("./role-warehouse-notices.mjs");
    await checkWarehouseNotices(contexts.WH, origin, tenant);
    const { checkWarehouseProfile } =
      await import("./role-warehouse-profile.mjs");
    await checkWarehouseProfile(contexts.WH, origin, tenant);
  }
  console.log(
    "OPS-21 queue filters and links, role inbox, keyboard and axe PASS",
  );
}
