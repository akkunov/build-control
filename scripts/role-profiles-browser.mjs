import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { inspect } from "./role-materials-browser.mjs";
import { labels } from "../apps/web/src/app/profile/labels.ts";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
export { exercise as exerciseProfile, profile as profilePage };
async function capture(page, name) {
  if (!process.env.PROFILE_SHOTS) return;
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
      path: join(process.env.PROFILE_SHOTS, name + ".png"),
    });
  } finally {
    if (more) await page.setViewportSize(size);
  }
}
function profile(page, origin, tenant, role) {
  const url = origin + "/profile?tenant=" + tenant + "&role=" + role;
  const panel = page.locator("[data-profile-view]");
  const ready = async (view) => {
    await page
      .locator('[data-profile-view="' + view + '"]')
      .waitFor({ timeout: 12000 });
  };
  const open = async () => {
    const response = await page.goto(url);
    assert.equal(response.status(), 200);
    await ready("overview");
    assert.equal(await panel.getAttribute("data-role"), role);
  };
  const tab = async (v) => {
    await panel.locator('[data-tab="' + v + '"]').click();
    await ready(v);
  };
  const press = async (name, view) => {
    await panel.getByRole("button", { name, exact: true }).click();
    if (view) await ready(view);
  };
  const row = async (name, view) => {
    await panel.getByText(name, { exact: true }).first().click();
    if (view) await ready(view);
  };
  const shot = async (
    view,
    width = 390,
    lang = "ru",
    theme = "light",
    deep = true,
  ) => {
    const tag = [role, view, lang, theme].join("-");
    return inspect(page, panel, tag, width, deep, capture);
  };
  return { panel, open, ready, tab, row, press, shot, url };
}
async function exercise(ctx, role, origin, tenant, test) {
  const page = await ctx.newPage(),
    saved = (await ctx.cookies(origin)).filter((c) =>
      ["bc-language", "bc-theme"].includes(c.name),
    );
  await page.addInitScript({ path: axe });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.setDefaultTimeout(12000);
  const preferences = (lang, theme) =>
    ctx.addCookies([
      { name: "bc-language", value: lang, url: origin },
      { name: "bc-theme", value: theme, url: origin },
    ]);
  try {
    await preferences("ru", "light");
    await test(page, profile(page, origin, tenant, role), preferences);
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(
      "Profile",
      role,
      await page
        .locator("[data-profile-view]")
        .first()
        .getAttribute("data-profile-view", { timeout: 300 })
        .catch(() => "-"),
      e.name,
      String(e.stack)
        .split("\n")
        .filter((t) => t.includes("role-profiles-browser.mjs"))
        .slice(0, 3)
        .join(" "),
    );
    if (e.name === "AssertionError")
      console.error(String(e.message).slice(0, 460));
    if (process.env.PROFILE_SHOTS)
      await page
        .screenshot({
          path: join(process.env.PROFILE_SHOTS, "failed-" + role + ".png"),
        })
        .catch(() => {});
    throw e;
  } finally {
    await ctx.setOffline(false);
    await page.close();
    await ctx.addCookies(saved);
  }
}
export async function checkProfiles(sessions, origin, tenant) {
  for (const [index, ctx] of sessions.entries()) {
    const results = await ctx.pages()[0].evaluate(async (tenantId) => {
      const statuses = [];
      for (const role of ["BRG", "WH"]) {
        const r = await fetch("/api/v1/auth/projects/delivery", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenantId, action: "PROFILE", role }),
        });
        if (r.ok) {
          const data = await r.json();
          if (
            data.home.role !== role ||
            data.action !== "PROFILE" ||
            !data.maskedEmail.includes("•••@•••") ||
            JSON.stringify(data).includes("@example.invalid")
          )
            throw Error("Unexpected profile");
        }
        statuses.push(r.status);
      }
      return statuses;
    }, tenant);
    assert.deepEqual(results, [
      index === 2 ? 200 : 403,
      index === 3 ? 200 : 403,
    ]);
    console.log("Profile HTTPS scope", index, results);
  }
  for (const [index, role] of [
    [2, "BRG"],
    [3, "WH"],
  ]) {
    const ctx = sessions[index];
    await exercise(
      ctx,
      role,
      origin,
      tenant,
      async (
        page,
        { panel, open, ready, tab, row, press, shot, url },
        preferences,
      ) => {
        await open();
        await shot("empty");
        await page.goto(origin + "/home?tenant=" + tenant);
        await page
          .locator('header a[href^="/profile?"][href$="#quick"]:visible')
          .click();
        await ready("quick");
        await shot("quick");
        await press(labels.ru.full, "overview");
        await page.goto(url.replace(role, role === "BRG" ? "WH" : "BRG"));
        await ready("denied");
        assert.doesNotMatch(await panel.innerText(), /QA (BRG|WH)/);
        await shot("denied");
        await page.route(
          "**/auth/projects/delivery",
          (route) =>
            route.fulfill({ status: 503, json: { error: "UNAVAILABLE" } }),
          { times: 1 },
        );
        await page.goto(url);
        await ready("error");
        await shot("error");
        await press(labels.ru.retry, "overview");
        await ctx.setOffline(true);
        await ready("offline");
        assert.doesNotMatch(await panel.innerText(), /QA (BRG|WH)/);
        await shot("offline");
        await ctx.setOffline(false);
        await ready("overview");
        await panel.getByText(labels.ru.onlineAgain, { exact: true }).waitFor();
        await tab("settings");
        await row(labels.ru.display, "display");
        await shot("display");
        await panel.locator("select").selectOption("dark");
        await page.locator("html[data-theme=dark]").waitFor();
        await panel.locator("select").selectOption("system");
        await press(labels.ru.settings, "settings");
        await row(labels.ru.language, "language");
        await shot("language");
        await panel.locator("select").selectOption("ky");
        await page.locator('html[lang="ky-KG"]').waitFor();
        await preferences("ru", "light");
        await open();
        await row(role === "WH" ? labels.ru.personal : labels.ru.data, "data");
        assert.match(await panel.innerText(), /•••@•••/);
        assert.doesNotMatch(await panel.innerText(), /@example.invalid/);
        await shot("data");
        await row(labels.ru.correct, "correct");
        await shot("correct");
        await row(labels.ru.identity, "identity");
        await shot("identity");
        await press(labels.ru.back, "correct");
        await press(labels.ru.back, "data");
        await row(labels.ru.visibility, "visibility");
        await shot("visibility");
        await open();
        await row("Черновики", "drafts");
        await shot("drafts");
        await row(labels.ru.draftTypes, "types");
        await shot("types");
        await open();
        await row("Уведомления", "notifications");
        await shot("notifications");
        await row(labels.ru.events, "events");
        await shot("events");
        await press(labels.ru.back, "notifications");
        await panel.locator('a[href$="#unread"]').click();
        const notices = page.locator('[data-notices="' + role + '"]');
        const filter = notices.getByLabel("События", { exact: true });
        await filter
          .or(notices.getByText("Нет активных уведомлений", { exact: true }))
          .first()
          .waitFor();
        assert.equal(new URL(page.url()).hash, "#unread");
        if (await filter.count())
          assert.equal(await filter.inputValue(), "unread");
        await open();
        await tab("settings");
        await row(
          role === "WH" ? labels.ru.helpAccess : labels.ru.help,
          "help",
        );
        await shot("help");
        await row(labels.ru.contact, "contact");
        await shot("contact");
        await row(labels.ru.directorHelp, "director");
        await shot("director");
        await row(labels.ru.lostAccess, "change");
        await shot("change");
        await press(labels.ru.checkScope, "change");
        await panel
          .getByText(labels.ru.updated, { exact: true })
          .first()
          .waitFor();
        console.log(
          role,
          "Profile read, deny, retry, restore, theme, language, drafts and privacy PASS",
        );
      },
    );
  }
}
export async function checkAssignedProfiles(sessions, origin, tenant) {
  for (const [index, role] of [
    [2, "BRG"],
    [3, "WH"],
  ]) {
    await exercise(
      sessions[index],
      role,
      origin,
      tenant,
      async (
        page,
        { panel, open, tab, press, row, ready, shot },
        preferences,
      ) => {
        const wh = role === "WH";
        for (const lang of ["ru", "ky"])
          for (const theme of ["light", "dark"]) {
            await preferences(lang, theme);
            for (const width of [390, 1440, 320, 768]) {
              await page.setViewportSize({ width, height: 960 });
              await open();
              assert.equal(
                await page.locator("html").getAttribute("data-theme"),
                theme,
              );
              assert.equal(
                await page.locator("html").getAttribute("lang"),
                lang + "-KG",
              );
              assert.match(
                await panel.innerText(),
                wh ? /QA Home Warehouse/ : /QA Team/,
              );
              const main = await shot("overview", width, lang, theme);
              if (lang === "ru" && (width === 390 || width === 1440)) {
                const tabs = main.find((a) => a[0] === "[data-tabs]").slice(1);
                const ref =
                  width === 390
                    ? [16, 140, 358, wh ? 52 : 54]
                    : [256, 173, wh ? 686 : 1152, wh ? 48 : 50];
                assert.deepEqual(tabs, ref, role + " tabs");
                const expected = wh
                  ? [
                      "warehouse",
                      "user-check",
                      "file-text",
                      "bell",
                      "id-card",
                      "globe",
                      "lock",
                      "log-out",
                      "circle-alert",
                      "layers",
                    ]
                  : [
                      "users",
                      "users",
                      "building-2",
                      "clipboard-list",
                      "bell",
                      "chart-no-axes-combined",
                      "file-text",
                      "users",
                      "circle-check",
                      "panel-left",
                    ];
                const icons = await panel
                  .locator("[data-profile-icon] svg")
                  .evaluateAll((list) =>
                    list.map((svg) => {
                      const { width, height } = svg.getBoundingClientRect();
                      return [
                        svg.parentElement.dataset.profileIcon,
                        width,
                        height,
                        !!svg.querySelector("path[d]"),
                      ];
                    }),
                  );
                assert.deepEqual(
                  icons,
                  expected.map((name) => [name, 19, 19, true]),
                  role + " row icons",
                );
              }
              if (width === 320 || width === 768) continue;
              await tab("work");
              await shot("work", width, lang, theme);
              assert.match(
                await panel.innerText(),
                wh ? /QA Home Warehouse/ : /35,25/,
              );
              await tab("settings");
              await shot("settings", width, lang, theme);
              if (wh) await tab("security");
              else await row(labels[lang].login, "security");
              await shot("security", width, lang, theme);
            }
          }
        await preferences("ru", "light");
        await open();
        if (!wh) {
          await row("Мои объекты", "projects");
          await shot("projects");
          await row("HTTPS project", "project");
          await shot("project");
          await panel.locator('a[href*="#task-"]').first().click();
          await page.locator('[id^="task-"]').first().waitFor();
          await open();
          await row("Роль и доступ", "powers");
          await shot("powers");
          await row(labels.ru.roleDetails, "role");
          await shot("role");
          await press(labels.ru.back, "powers");
          await row(labels.ru.crews, "crews");
          await shot("crews");
          await panel
            .locator("section button")
            .filter({ hasText: "QA Team" })
            .first()
            .click();
          await ready("resource");
          await shot("resource");
          await open();
          await row(labels.ru.contact, "contact");
          for (const [name, view] of [
            [labels.ru.lead, "foreman"],
            [labels.ru.wh, "storekeeper"],
          ]) {
            await row(name, view);
            await shot(view);
            await press(labels.ru.back, "contact");
          }
          await open();
          await tab("work");
          for (const [name, view] of [
            [labels.ru.custody, "custody"],
            [labels.ru.documents, "documents"],
            [labels.ru.requests, "requests"],
          ]) {
            await row(name, view);
            await shot(view);
            await press(labels.ru.back, "work");
          }
        } else {
          await row("Мои полномочия", "powers");
          await shot("powers");
          await shot("powers", 1440);
          for (const [name, scene, href] of [
            [labels.ru.receive, "receipts", "view=receipts"],
            ["Перемещения", "transfers", "view=transfers"],
            [labels.ru.tools, "equipment", "view=equipment"],
            [labels.ru.catalog, "catalog", "view=catalog"],
            ["Карантин", "quarantine", "view=quarantine"],
            ["Инвентаризация", "inventory", "view=inventory"],
            [labels.ru.logs, "reports", "report=R03"],
          ]) {
            await row(name, "rule");
            await panel
              .getByRole("heading", { level: 1, name, exact: true })
              .waitFor();
            assert.equal(
              await panel.locator('a[href*="' + href + '"]').count(),
              1,
            );
            await shot(scene);
            await press(labels.ru.back, "powers");
          }
          await row("Передача склада", "handover");
          await shot("handover");
          await open();
          await row("Открыть дела смены", "shift");
          await shot("shift");
          await open();
          await tab("settings");
          await row(labels.ru.date, "date");
          await shot("date");
          await press(labels.ru.back, "settings");
          await row(labels.ru.local, "device");
          await shot("device");
          await page.goto(
            origin + "/storage?tenant=" + tenant + "&view=receipts",
          );
          await page
            .getByRole("button", { name: "Новый приход", exact: true })
            .first()
            .click();
          await page.locator('input[name="document"]').fill("QA-13");
          await page
            .getByRole("button", { name: "Сохранить черновик", exact: true })
            .click();
          await page
            .locator('input[name="document"]')
            .waitFor({ state: "hidden" });
          await page.locator('header a[href^="/profile?"]').first().click();
          await ready("overview");
          await row(labels.ru.logoutAccount, "logout");
          await shot("draftWarning");
          await press("Черновики", "drafts");
          await shot("local");
          await row("Поступления · 1", "draft");
          await panel.getByText("QA-13", { exact: true }).waitFor();
          await shot("draft");
          await press("Удалить черновик", "delete");
          await shot("delete");
          await press("Отмена", "draft");
          await panel.getByText("Продолжить", { exact: true }).click();
          await page.getByText("QA-13", { exact: true }).first().waitFor();
          await open();
          await row("Черновики", "drafts");
          await row("Поступления · 1", "draft");
          await press("Удалить черновик", "delete");
          await press("Удалить", "drafts");
          await panel.getByText("Черновик удалён", { exact: true }).waitFor();
          assert.doesNotMatch(await panel.innerText(), /QA-13|Поступления · 1/);
        }
        console.log(role, "assigned profile, geometry, links and forms PASS");
      },
    );
  }
}
export async function checkProfileSecurity(sessions, origin, tenant, password) {
  for (const [index, role] of [
    [2, "BRG"],
    [3, "WH"],
  ]) {
    const ctx = sessions[index];
    await exercise(
      ctx,
      role,
      origin,
      tenant,
      async (page, { panel, open, tab, row, press, ready, shot }) => {
        const enter = async () => {
          await open();
          if (role === "WH") await tab("security");
          else await row(labels.ru.login, "security");
        };
        await enter();
        if (role === "BRG") {
          assert.doesNotMatch(await panel.innerText(), /QA Team/);
          await row(labels.ru.lost, "lost");
          await shot("lost");
          await press(labels.ru.all, "all");
          await shot("all");
          await press(labels.ru.cancel, "lost");
          await enter();
          await row(labels.ru.logout, "logout");
          await shot("logout");
          await page.route("**/auth/logout", (route) => route.abort(), {
            times: 1,
          });
          await press(labels.ru.logout, "unknown");
          await shot("unknown");
          await enter();
          await row(labels.ru.logout, "logout");
          await press(labels.ru.logout, "logoutOk");
          await shot("logoutOk");
          await openAnonymous();
        } else {
          await row(ru.auth.changePassword, "password");
          await shot("password");
          await row(labels.ru.forgot, "forgot");
          await shot("forgot");
          await press(labels.ru.back, "password");
          const other = randomBytes(24).toString("hex");
          const update = async (current, next, repeat, expected) => {
            for (const [field, value] of [
              ["currentPassword", current],
              ["newPassword", next],
              ["confirmPassword", repeat],
            ])
              await panel.locator('input[name="' + field + '"]').fill(value);
            await press(ru.auth.changePassword);
            if (expected)
              await panel
                .getByText(expected, { exact: true })
                .and(panel.getByRole("alert"))
                .waitFor();
          };
          await update(password, other, "x", ru.auth.passwordMismatch);
          await update(password, "x", "x", labels.ru.passwordRule);
          await update(password, password, password, labels.ru.same);
          await update(other, password, password, ru.auth.invalidCurrent);
          await shot("invalid");
          await update(password, other, other);
          await ready("passwordChanged");
          await shot("passwordChanged");
          await openAnonymous();
        }
        async function openAnonymous() {
          const status = await page.evaluate(
            async () => (await fetch("/api/v1/auth/session")).status,
          );
          assert.equal(status, 401);
        }
        console.log(role, "profile security and verified end of session PASS");
      },
    );
  }
}
export async function checkPostedProfile(warehouse, origin, tenant, document) {
  await exercise(
    warehouse,
    "WH",
    origin,
    tenant,
    async (page, { open, ready, panel, row, shot, press }) => {
      let writes = 0;
      page.on("request", (r) => {
        if (r.url().endsWith("/transfers/command")) writes++;
      });
      await page.setViewportSize({ width: 390, height: 900 });
      await page.goto(origin + "/storage?tenant=" + tenant + "&view=receipts");
      await page
        .getByRole("button", { name: "Новый приход", exact: true })
        .first()
        .click();
      await page.locator('input[name="document"]').fill(document);
      await page
        .getByRole("button", { name: "Сохранить черновик", exact: true })
        .click();
      await page.locator('input[name="document"]').waitFor({ state: "hidden" });
      await open();
      await row("Черновики", "drafts");
      await row("Поступления · 1", "draft");
      await panel.getByText(labels.ru.recorded, { exact: true }).waitFor();
      assert.equal(
        await panel.getByText(labels.ru.continue, { exact: true }).count(),
        0,
      );
      await shot("posted");
      await panel.locator('a[href$="#posted"]').click();
      await page
        .locator('[data-supply="receipts"][data-ready="true"]')
        .waitFor();
      await open();
      await row("Черновики", "drafts");
      await row("Поступления · 1", "draft");
      await panel.getByText(labels.ru.recorded, { exact: true }).waitFor();
      await press("Удалить черновик", "delete");
      await press("Удалить", "drafts");
      await ready("drafts");
      assert.equal(writes, 0);
      console.log(
        "WH profile duplicate receipt opens journal without posting PASS",
      );
    },
  );
}
