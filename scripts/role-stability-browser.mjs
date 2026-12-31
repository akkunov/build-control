import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { join } from "node:path";

const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const api = "/api/v1/auth/";
const delivery = api + "projects/delivery";
const session = api + "session";

async function inspect(page, name, deep = false) {
  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    const main = document.querySelector("main");
    return {
      text: !!main?.innerText.trim(),
      overflow: [document.documentElement, main].map(
        (el) => el.scrollWidth - el.clientWidth,
      ),
      next: !!document
        .querySelector("nextjs-portal")
        ?.shadowRoot?.querySelector("[data-nextjs-dialog-overlay]"),
    };
  });
  assert.deepEqual(result, { text: true, overflow: [0, 0], next: false }, name);
  if (process.env.STABILITY_SHOTS)
    await page.screenshot({
      path: join(process.env.STABILITY_SHOTS, name + ".png"),
    });
  if (deep)
    assert.deepEqual(
      await page.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            },
          })
        ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      ),
      [],
      name,
    );
}

async function reconnectHome(page, origin, tenant, role, reads) {
  const ctx = page.context(),
    card = page.locator('[data-overview="' + role + '"]');
  const offline = page.locator('[data-cabinet="offline"]');
  const url =
    origin + "/home?tenant=" + tenant + (role === "DIR" ? "" : "&role=" + role);
  for (const lang of ["ru", "ky"])
    for (const theme of ["light", "dark"]) {
      await ctx.addCookies([
        { name: "bc-language", value: lang, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      assert.equal((await page.goto(url)).status(), 200);
      await card.waitFor();
      assert.equal(page.url(), url);
      assert.match(await page.title(), /BUILD CONTROL/);
      assert.equal(
        await page.locator("html").getAttribute("lang"),
        lang + "-KG",
      );
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      const labels = await card.locator("dt").allTextContents();
      assert.equal(labels.length, 4);
      for (const width of [320, 390, 768, 1440]) {
        const name = [role, lang, theme, width].join("-");
        const deep = width === 390 || width === 1440;
        await page.setViewportSize({ width, height: width < 768 ? 860 : 960 });
        await ctx.setOffline(true);
        await offline.waitFor();
        assert.equal(await page.locator("[data-overview]").count(), 0);
        assert.equal(
          await page.locator('header a[href*="tenant="]').count(),
          0,
        );
        assert.match(
          await offline.getByRole("status").innerText(),
          lang === "ru" ? /Нет связи/ : /Байланыш жок/,
        );
        await inspect(page, name + "-offline", deep);
        const start = reads.length;
        await ctx.setOffline(false);
        await card.waitFor();
        assert.deepEqual(reads.slice(start), ["session", "INBOX"], name);
        assert.deepEqual(await card.locator("dt").allTextContents(), labels);
        assert.equal(await offline.count(), 0);
        await inspect(page, name + "-ready");
      }
    }
  console.log(
    "Cabinet reconnect",
    role,
    "16 offline/online cycles, RU/KY, both themes, 320/390/768/1440, axe PASS",
  );
}

async function interruptHome(page, origin, role, reads) {
  const ctx = page.context();
  const card = page.locator('[data-overview="' + role + '"]');
  const state = (s) => page.locator('[data-cabinet="' + s + '"]');
  const goOffline = async () => {
    await ctx.setOffline(true);
    await state("offline").waitFor();
  };
  const retry = async () => {
    await state("failure").getByRole("button").press("Enter");
    await card.waitFor();
  };
  // Simulate a response lost after the server already completed the read.
  const live = page.waitForResponse(origin + delivery);
  await page.reload();
  const snapshot = await (await live).json();
  await card.waitFor();
  const release = Promise.withResolvers();
  const pending = page.waitForRequest(origin + delivery);
  await page.route(
    origin + delivery,
    async (route) => {
      await release.promise;
      await route.fulfill({ json: snapshot }).catch(() => {});
    },
    { times: 1 },
  );
  await page.reload();
  try {
    await pending;
    await goOffline();
    const start = reads.length;
    await page.route(origin + session, (r) => r.abort("connectionreset"), {
      times: 1,
    });
    await ctx.setOffline(false);
    await card.waitFor();
    assert.deepEqual(reads.slice(start), ["session", "session", "INBOX"]);
  } finally {
    release.resolve();
  }
  // Repeated gateway faults stop after a single retry. No access refresh
  // may submit an acknowledgment, even if the first response was lost.
  await goOffline();
  const start = reads.length;
  await page.route(origin + delivery, (r) => r.fulfill({ status: 502 }), {
    times: 2,
  });
  await ctx.setOffline(false);
  await state("failure").waitFor();
  assert.deepEqual(reads.slice(start), [
    "session",
    "INBOX",
    "session",
    "INBOX",
  ]);
  await inspect(page, role + "-failure");
  await retry();

  // Even a valid response must not appear under a different identity/scope.
  for (const field of ["actorId", "tenantId"]) {
    await goOffline();
    const from = reads.length;
    await page.route(
      origin + delivery,
      async (route) => {
        await route.fulfill({
          json: { ...snapshot, [field]: randomUUID() },
        });
      },
      { times: 1 },
    );
    await ctx.setOffline(false);
    await state("denied").waitFor();
    assert.equal(await card.count(), 0);
    assert.deepEqual(reads.slice(from), ["session", "INBOX"]);
    await state("denied").getByRole("button").click();
    await card.waitFor();
  }
  for (const status of [401, 403]) {
    await goOffline();
    const from = reads.length;
    await page.route(
      origin + session,
      (r) =>
        r.fulfill({
          status,
          json: { error: status === 401 ? "UNAUTHORIZED" : "DENIED" },
        }),
      { times: 1 },
    );
    await ctx.setOffline(false);
    await state("denied").waitFor();
    assert.equal(await card.count(), 0);
    assert.deepEqual(reads.slice(from), ["session"]);
    await inspect(page, role + "-" + status);
    await state("denied").getByRole("button").click();
    await card.waitFor();
  }
  console.log(
    "Cabinet interruptions",
    role,
    "late response, reset, bounded 502, manual retry, actor, tenant, 401/403 PASS",
  );
}

async function reconnectAccount(page, origin, tenant, role, reads) {
  const ctx = page.context();
  const directory = role === "DIR",
    engineer = role === "ENG";
  const route = directory ? "access" : engineer ? "powers" : "profile";
  const url =
    origin +
    "/" +
    route +
    "?tenant=" +
    tenant +
    (route === "profile" ? "&role=" + role : "");
  const ready = page.locator(
    directory
      ? '[data-settings] input[type="search"]'
      : engineer
        ? '[data-powers="projects"]'
        : '[data-profile-view="overview"][data-role="' + role + '"]',
  );
  const offline = page.locator(
    directory
      ? '[data-settings] [role="alert"]'
      : engineer
        ? '[data-powers="offline"]'
        : '[data-profile-view="offline"]',
  );
  const target = directory
    ? api + "access/directory"
    : engineer
      ? api + "access/powers"
      : delivery;
  const expected = directory
    ? "access/directory"
    : engineer
      ? "access/powers"
      : "PROFILE";
  await ctx.addCookies([
    { name: "bc-language", value: "ru", url: origin },
    { name: "bc-theme", value: "light", url: origin },
  ]);
  await page.setViewportSize({ width: 390, height: 900 });
  const current = page.waitForResponse(origin + session);
  assert.equal((await page.goto(url)).status(), 200);
  const { principal } = await (await current).json();
  await ready.waitFor();
  for (const fault of ["reset", "gateway", "repeated-offline"]) {
    await ctx.setOffline(true);
    await offline.waitFor();
    assert.equal(await ready.count(), 0);
    assert.doesNotMatch(
      await page.locator("main").innerText(),
      /QA (DIR|ENG|BRG|WH)/,
    );
    if (fault === "reset") await inspect(page, role + "-account-offline");
    const start = reads.length;
    await page.route(
      origin + target,
      (r) =>
        fault === "gateway"
          ? r.fulfill({ status: 504 })
          : r.abort("connectionreset"),
      { times: 1 },
    );
    const failed = page.waitForEvent(
      fault === "gateway" ? "response" : "requestfailed",
      (request) => request.url() === origin + target,
    );
    await ctx.setOffline(false);
    await failed;
    if (fault === "repeated-offline") {
      // Cancel the backoff via the actual browser connection signal.
      await ctx.setOffline(true);
      await offline.waitFor();
      await ctx.setOffline(false);
    }
    await ready.waitFor();
    const sequence = reads.slice(start).filter((x) => x !== "projects/query");
    assert.deepEqual(
      sequence,
      ["session", expected, "session", expected],
      role + " " + fault,
    );
    if (fault === "gateway") await inspect(page, role + "-account-ready");
  }
  // A different principal on reconnect must not see the previous user's view.
  await ctx.setOffline(true);
  await offline.waitFor();
  const start = reads.length;
  await page.route(
    origin + session,
    async (r) => {
      await r.fulfill({
        json: { principal: { ...principal, id: randomUUID() } },
      });
    },
    { times: 1 },
  );
  await ctx.setOffline(false);
  const rejected = page.locator(
    directory
      ? '[data-settings] [role="alert"]'
      : engineer
        ? '[data-powers="wrongRole"]'
        : '[data-profile-view="different"]',
  );
  if (directory)
    await rejected.getByText(ru.access.forbidden, { exact: true }).waitFor();
  else await rejected.waitFor();
  assert.equal(await ready.count(), 0);
  assert.deepEqual(reads.slice(start), ["session"]);
  await inspect(page, role + "-account-denied");
  console.log(
    "Cabinet account",
    role,
    "reset, 504, repeated offline, changed principal PASS",
  );
}

export async function checkCabinetStability(sessions, origin, tenant) {
  for (const [index, role] of ["DIR", "ENG", "BRG", "WH"].entries()) {
    const ctx = sessions[index];
    const saved = (await ctx.cookies(origin)).filter((c) =>
      ["bc-language", "bc-theme"].includes(c.name),
    );
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    const reads = [],
      errors = [],
      expectedErrors = [];
    let injecting = false;
    await page.addInitScript({ path: axe });
    page.on("request", (r) => {
      const path = new URL(r.url()).pathname;
      if (path.startsWith(api))
        reads.push(
          path === delivery ? r.postDataJSON().action : path.slice(api.length),
        );
    });
    page.on("pageerror", (e) => errors.push(e.name));
    page.on("console", (message) => {
      if (!["warning", "error"].includes(message.type())) return;
      const issue = message
        .text()
        .match(/ERR_CONNECTION_RESET|\b(?:401|403|502|504)\b/);
      if (
        injecting &&
        issue &&
        message.text().startsWith("Failed to load resource:")
      )
        expectedErrors.push(issue[0]);
      else
        errors.push(
          message.type() + " " + message.text().split(":")[0].slice(0, 70),
        );
    });
    try {
      await reconnectHome(page, origin, tenant, role, reads);
      assert.deepEqual(errors, []);
      injecting = true;
      await interruptHome(page, origin, role, reads);
      await reconnectAccount(page, origin, tenant, role, reads);
      assert.deepEqual(
        reads.filter(
          (name) =>
            ![
              "session",
              "INBOX",
              "PROFILE",
              "access/powers",
              "access/directory",
              "projects/query",
            ].includes(name),
        ),
        [],
      );
      assert.deepEqual(errors, []);
      console.log(
        "Cabinet integrity",
        role,
        "no writes or unexpected console errors, expected network errors",
        expectedErrors.length,
        "PASS",
      );
    } catch (error) {
      console.error(
        "Cabinet stability failure",
        role,
        error.name,
        String(error.stack)
          .split("\n")
          .filter((line) => line.includes("role-stability-browser.mjs"))
          .slice(0, 3)
          .join(" "),
        reads.slice(-9),
      );
      if (error.name === "AssertionError")
        console.error(error.message.slice(0, 400));
      if (process.env.STABILITY_SHOTS)
        await page
          .screenshot({
            path: join(process.env.STABILITY_SHOTS, "failed-" + role + ".png"),
          })
          .catch(() => {});
      throw error;
    } finally {
      await page.close();
      await ctx.setOffline(false);
      await ctx.addCookies(saved);
    }
  }
}
