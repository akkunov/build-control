import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import card from "./kok-zhar.json" with { type: "json" };
import { catalog as ru } from "../../packages/i18n/src/dictionaries/ru.ts";
import { prepareSite } from "./site.mjs";

const { house, staff } = card;
const actors = {
  DIR: staff.director,
  ENG: staff.foreman,
  BRG: staff.leader,
  WH: staff.keeper,
  CENTRAL: staff.receiver,
};

async function post(page, path, body, status = 200) {
  const response = await page.evaluate(
    async ({ path, body }) => {
      const result = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: result.status, data: await result.json() };
    },
    { path, body },
  );
  assert.equal(
    response.status,
    status,
    [path, body.kind, response.status, response.data.error].join(" "),
  );
  return response.data;
}

async function capture(page, name) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    name,
  );
  const output = process.env.BC_PILOT_EVIDENCE;
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({
    path: join(output, name + ".png"),
    animations: "disabled",
    fullPage: true,
  });
}

async function register(page, origin) {
  await page.goto(origin + "/projects");
  await page
    .getByRole("button", { name: /Новый объект/ })
    .first()
    .click();
  const panel = page.locator("[data-create]");
  const form = panel.locator("form");
  await form.getByLabel(/Название объекта/).fill(house.project);
  await form.getByLabel(/Адрес/).fill(house.address);
  await form.locator("input").nth(2).fill(house.blocks);
  await form.locator("input").nth(3).fill(house.levels);
  const next = form.locator("button[type=submit]");
  await next.click();
  await form.locator("fieldset[disabled]").first().waitFor();
  await capture(page, "01-review");
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url().endsWith("/projects/command") &&
        r.request().method() === "POST",
    ),
    next.click(),
  ]);
  assert.equal(response.status(), 200);
  const { projectId } = await response.json();
  assert.ok(projectId);
  await panel
    .getByRole("heading", { name: house.project, exact: true })
    .waitFor();
  await capture(page, "02-created");
  return projectId;
}

// The only entry point is the disposable HTTPS domain harness.
export async function onboard(browser, admin, origin, tenantId) {
  assert.match(origin, /^https:\/\/team\.build\.test:\d+$/);
  assert.equal(card.mode, "demo");
  assert.ok(tenantId);
  const pages = {};
  const errors = [];
  try {
    for (const [actor, displayName] of Object.entries(actors)) {
      const role = actor === "CENTRAL" ? "WH" : actor;
      const email = actor.toLowerCase() + "@build.test";
      const { code } = await post(admin, "/api/v1/admin-auth/create-user", {
        email,
        displayName,
        tenantId,
        roles: [role],
        verified: true,
      });
      assert.ok(code);
      const page = await browser.newPage({
        viewport: { width: 1440, height: 960 },
      });
      pages[actor] = page;
      page.setDefaultTimeout(15000);
      page.on("pageerror", () => errors.push(actor));
      await page.context().addCookies([
        { url: origin, name: "bc-language", value: "ru" },
        { url: origin, name: "bc-theme", value: "light" },
      ]);
      // All test users share one proxy. Respect the existing sign-in rate limit.
      if (actor === "DIR" || actor === "WH") await delay(11000);
      await page.goto(origin + "/login");
      const password = randomBytes(32).toString("hex");
      await post(page, "/api/v1/admin-auth/redeem", { code, password });
      await page.locator("input[type=email]").fill(email);
      await page.locator("input[type=password]").fill(password);
      const [login] = await Promise.all([
        page.waitForResponse((r) => r.url().endsWith("/auth/login")),
        page.getByRole("button", { name: ru.auth.submit, exact: true }).click(),
      ]);
      assert.equal(login.status(), 200, actor);
      console.log("Pilot login", actor, login.status());
      await page
        .getByRole("button", { name: ru.auth.logout, exact: true })
        .waitFor();
    }
    console.log(
      "Pilot domain sessions DIR ENG BRG WH + independent WH verified",
    );
    const send = (actor, route, body = {}, status = 200) => {
      const data = { tenantId, ...body };
      if (route === "access/assignment" || route.endsWith("/command"))
        data.commandKey ??= randomUUID();
      return post(pages[actor], "/api/v1/auth/" + route, data, status);
    };
    const projectId = await register(pages.DIR, origin);
    console.log("Pilot project created by director in Chromium");
    await prepareSite(send, projectId, card);
    for (const [role, width] of [
      ["DIR", 1440],
      ["ENG", 768],
      ["BRG", 390],
      ["WH", 390],
    ]) {
      const page = pages[role];
      await page.setViewportSize({ width, height: 900 });
      const reply = page.waitForResponse(
        (r) =>
          r.url().endsWith("/projects/delivery") &&
          r.request().postDataJSON()?.home === role,
      );
      await page.goto(origin + "/home");
      const r = await reply;
      assert.equal(r.status(), 200);
      const { home } = await r.json();
      assert.equal(home.role, role);
      await page.locator('[data-overview="' + role + '"]').waitFor();
      await capture(page, "03-" + role);
      console.log("Pilot home", role, "PASS");
    }
    assert.deepEqual(errors, []);
  } finally {
    await Promise.all(Object.values(pages).map((page) => page.close()));
  }
}
