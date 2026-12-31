import {
  checkSettings,
  settingsShot,
  checkRetry,
  checkOffline,
} from "./role-settings-browser.mjs";
import { checkAudit } from "./role-document-audit-browser.mjs";
import { settingsLabels } from "../apps/web/src/app/access/labels.ts";
import { captureDirector } from "./director-capture.mjs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdir, readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { localeByLanguage } from "../packages/i18n/src/locale.ts";
import { createRequire } from "node:module";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

// Projects renders its filters only after the session, directory and list load.
// Subscribe before navigation so fast responses are observed as well.
async function openProjectList(page, origin, lang, theme, reload = false) {
  const labels = (lang === "ru" ? ru : ky).projects;
  const url = origin + "/projects";
  const started = performance.now();
  async function expectResponse(path, method) {
    const response = await page.waitForResponse(
      (r) =>
        r.url() === origin + "/api/v1/auth/" + path &&
        r.request().method() === method,
    );
    console.log(
      "Projects",
      path,
      response.status(),
      Math.round(performance.now() - started),
      "ms",
    );
    assert.equal(response.status(), 200, "Projects " + path);
    assert.equal(await response.finished(), null);
  }
  async function navigate() {
    const response = reload ? await page.reload() : await page.goto(url);
    assert.equal(response?.status(), 200, "Projects document");
    assert.equal(page.url(), url);
    const html = page.locator("html");
    assert.equal(await html.getAttribute("lang"), localeByLanguage[lang]);
    assert.equal(await html.getAttribute("data-theme"), theme);
  }
  await Promise.all([
    expectResponse("session", "GET"),
    expectResponse("access/directory", "POST"),
    expectResponse("projects/query", "POST"),
    navigate(),
  ]);
  const main = page.getByRole("main");
  const search = main.getByLabel(labels.search, { exact: true }).and(
    main.getByRole("searchbox", {
      name: labels.search,
      exact: true,
      disabled: false,
    }),
  );
  await search.waitFor({ timeout: 10000 });
  assert.equal(await search.isEnabled(), true);
  assert.equal(await main.getByRole("alert").count(), 0);
  assert.equal(
    await page.locator("nextjs-portal [data-nextjs-dialog-overlay]").count(),
    0,
  );
  await main
    .getByRole("heading", { name: labels.title, exact: true })
    .waitFor();
  console.log("Projects search ready", lang, theme, page.viewportSize().width);
}

export async function testAccessBrowser(browser, origin, password) {
  const sessions = [];
  try {
    for (const role of ["DIR", "ENG", "BRG", "WH"]) {
      const context = await browser.newContext();
      sessions.push(context);
      await context.addCookies([
        { name: "bc-language", value: "ru", url: origin },
      ]);
      const page = await context.newPage();
      page.on("response", (response) => {
        if (response.url() === origin + "/api/v1/auth/login")
          console.log("DIR-15 QA sign-in", role, response.status());
      });
      await page.goto(origin + "/login");
      await page
        .getByLabel(ru.auth.email)
        .fill("rbac-" + role.toLowerCase() + "@example.invalid");
      async function signIn() {
        await page
          .getByLabel(ru.auth.password)
          .and(page.locator("input"))
          .fill(password);
        const [response] = await Promise.all([
          page.waitForResponse(origin + "/api/v1/auth/login"),
          page.getByRole("button", { name: ru.auth.submit }).click(),
        ]);
        return response.status();
      }
      let status = await signIn();
      if (status === 429) {
        // These four independent browser contexts share the QA proxy's address.
        await page.getByText(ru.auth.limited, { exact: true }).waitFor();
        await delay(11000);
        status = await signIn();
      }
      assert.equal(status, 200);
      await page
        .getByText(ru.auth.signedIn, { exact: true })
        .waitFor({ timeout: 12000 });
      await testHome(page, origin, role);
      await page.goto(origin + "/access");
      if (role !== "DIR")
        await page.getByText(ru.access.forbidden, { exact: true }).waitFor();
    }
    const director = sessions[0].pages()[0];
    const tenantId = await director.evaluate(
      async () =>
        (await (await fetch("/api/v1/auth/session")).json()).principal
          .memberships[0].tenantId,
    );
    await (
      await import("./role-stability-browser.mjs")
    ).checkCabinetStability(sessions, origin, tenantId);
    await (
      await import("./role-profiles-browser.mjs")
    ).checkProfiles(sessions, origin, tenantId);
    async function resources(context) {
      return context.pages()[0].evaluate(async (tenantId) => {
        const r = await fetch("/api/v1/auth/access/scopes", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tenantId, kind: "project" }),
        });
        if (r.status !== 200) throw new Error("Scope query failed");
        return (await r.json()).resources.map((item) => item.label);
      }, tenantId);
    }
    const settings = director.locator("[data-settings]");
    const copy = settingsLabels.ru;
    const settingsClick = (name) =>
      settings.getByRole("button", { name, exact: true }).click();
    await director.setViewportSize({ width: 1440, height: 960 });
    async function edit() {
      await director
        .locator("li")
        .filter({ hasText: "QA ENG" })
        .getByRole("button", { name: ru.access.open })
        .click();
      await settingsClick(copy.grantAccess);
      await director
        .getByLabel(ru.access.scope, { exact: true })
        .selectOption({ label: ru.access.project + " · QA project" });
    }
    await edit();
    if (process.env.DIRECTOR_CAPTURES) {
      await director
        .getByRole("button", { name: ru.access.add, exact: true })
        .click();
      const policy = director
        .locator("fieldset")
        .filter({
          has: director
            .locator("legend")
            .filter({ hasText: ru.access.policyTitle }),
        })
        .last();
      await policy.waitFor();
      await captureDirector(director, "delegation", policy);
      await policy
        .getByRole("button", { name: ru.access.remove, exact: true })
        .click();
    }
    await director
      .getByRole("button", { name: ru.access.scopePolicy, exact: true })
      .click();
    const localizedTime = (iso) =>
      iso.slice(0, 10).split("-").reverse().join(".") + " " + iso.slice(11);
    const start = new Date(Date.now() - 60000).toISOString().slice(0, 19),
      end = new Date(Date.now() + 3600000).toISOString().slice(0, 19);
    await director
      .getByLabel(ru.access.from, { exact: true })
      .fill(localizedTime(start));
    await director
      .getByLabel(ru.access.until, { exact: true })
      .fill(localizedTime(end));
    await director.getByLabel(ru.access.reason).fill("QA grant");
    await captureDirector(director, "grant");
    await settingsClick(copy.next);
    await settings.locator("[data-confirm]").waitFor();
    await settingsShot(director, "grant");
    await checkRetry(director, origin);
    await settings.getByText(copy.issued, { exact: true }).waitFor();
    await settingsShot(director, "receipt");
    await settingsClick(copy.back);
    await settings.locator('[data-tab="policyTitle"]').click();
    await settings
      .getByText(ru.access.approveStructure, { exact: true })
      .waitFor();
    await settingsShot(director, "active-rule");
    await settings.locator('[data-tab="people"]').click();
    await director.getByLabel(ru.access.search).waitFor();
    assert.deepEqual(await resources(sessions[1]), ["QA project"]);
    for (const other of sessions.slice(2))
      assert.deepEqual(await resources(other), []);
    await edit();
    // Another valid version is saved while the first DIR-15 editor stays open.
    const changed = await director.evaluate(async (tenantId) => {
      async function post(route, data) {
        return fetch("/api/v1/auth/access/" + route, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        });
      }
      const d = await (await post("directory", { tenantId })).json();
      const m = d.members.find((m) => m.label === "QA ENG");
      const a = d.assignments.find((a) => a.membershipId === m.id && a.active);
      if (!a || a.policies[0]?.subject !== "scope") return false;
      const { version, ...fields } = a;
      const write = await post("assignment", {
        ...fields,
        tenantId,
        expectedVersion: version,
        commandKey: crypto.randomUUID(),
        reason: "QA concurrent revision",
      });
      return write.status === 200 ? version + 1 : false;
    }, tenantId);
    assert.equal(typeof changed, "number");
    await director.getByLabel(ru.access.reason).fill("QA stale");
    const conflictResponse = director.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/auth/access/assignment") &&
        response.status() === 409,
    );
    await settingsClick(copy.next);
    await director
      .getByRole("button", { name: ru.access.save, exact: true })
      .click();
    const conflict = await conflictResponse;
    const failure = await conflict.json();
    assert.equal(failure.error, "VERSION_CONFLICT");
    assert.match(failure.correlationId, /^[a-f0-9-]{36}$/);
    await director.getByText(ru.access.conflict, { exact: true }).waitFor();
    await captureDirector(director, "access-conflict");
    await settings
      .getByText("QA concurrent revision", { exact: true })
      .waitFor();
    await settingsShot(director, "conflict");
    await settingsClick(copy.again);
    await settings
      .getByText(ru.access.version + " " + changed, { exact: false })
      .waitFor();
    // Remove just the period rule, preserving the assignment.
    await settingsClick(ru.access.remove);
    await director.getByLabel(ru.access.reason).fill("QA remove rule");
    await settingsClick(copy.next);
    await settings.locator("[data-confirm]").click();
    await settings.getByText(copy.changed, { exact: true }).waitFor();
    assert.deepEqual(await resources(sessions[1]), ["QA project"]);
    await settingsClick(copy.back);
    await edit();
    assert.equal(await settings.locator("fieldset").count(), 0);
    await director.getByLabel(ru.access.reason).fill("QA revoke");
    await captureDirector(director, "revoke");
    await director
      .getByRole("button", { name: ru.access.revoke, exact: true })
      .click();
    await settings.locator("[data-confirm]").waitFor();
    await settingsShot(director, "revoke");
    await settings.locator("[data-confirm]").click();
    await settings.getByText(copy.revoked, { exact: true }).waitFor();
    await settingsClick(copy.back);
    await director.getByLabel(ru.access.search).waitFor();
    assert.deepEqual(await resources(sessions[1]), []);
    await settings.locator('[data-tab="logTitle"]').click();
    await director
      .getByText(/QA revoke/)
      .first()
      .waitFor();
    await captureDirector(director, "audit");
    if (process.env.DIRECTOR_CAPTURES) {
      const denied = await director.context().newPage();
      try {
        await denied.setViewportSize({ width: 1440, height: 960 });
        await denied.goto(
          origin + "/access?view=history#member-" + randomUUID(),
        );
        const msg = denied.getByRole("heading", {
          name: "Доступ ограничен",
          exact: true,
        });
        await msg.waitFor();
        await captureDirector(denied, "limited", msg);
      } finally {
        await denied.close();
      }
    }
    await settings.locator('[data-tab="roleTitle"]').click();
    await settings
      .getByRole("button", { name: new RegExp(copy.compareAll) })
      .click();
    await director
      .getByRole("rowheader", { name: ru.access.closeProject, exact: true })
      .waitFor();
    await checkOffline(director, origin);
    await (
      await import("./role-audit-browser.mjs")
    ).checkAudit(sessions, origin, tenantId);
    const evidence = process.env.BC_AUTH_EVIDENCE;
    if (evidence) await mkdir(evidence, { recursive: true });
    for (const [lang, labels] of [
      ["ru", ru.access],
      ["ky", ky.access],
    ])
      for (const theme of ["light", "dark"])
        for (const width of [390, 1440]) {
          await sessions[0].addCookies([
            { name: "bc-language", value: lang, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          await director.setViewportSize({
            width,
            height: width === 390 ? 900 : 960,
          });
          await director.reload();
          await director.getByLabel(labels.search).waitFor();
          assert.equal(
            await director.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
          const shell = director.locator("#shell-content");
          assert.equal(await director.getByRole("main").count(), 1);
          assert.equal(
            await shell.locator("article h1").innerText(),
            settingsLabels[lang].people,
          );
          const header = await director.getByRole("banner").boundingBox();
          assert.equal(header?.height, width === 390 ? 56 : 64);
          const more = director.locator("main + nav summary");
          if (width === 390) {
            await more.click();
            await director
              .locator(
                `main + nav a[href="/access?tenant=${tenantId}"]:visible`,
              )
              .waitFor();
          }
          await director
            .locator(`nav a[href="/audit?tenant=${tenantId}"]:visible`)
            .first()
            .waitFor();
          const menu = director.getByRole("navigation").filter({
            has: director.getByRole("link", {
              name:
                width === 390
                  ? labels.account
                  : `${labels.DIR} ${(lang === "ru" ? ru : ky).accessibility.shellBrand} ${labels.account}`,
              exact: true,
            }),
          });
          const visibleMenu = menu.filter({ visible: true });
          assert.equal(await visibleMenu.count(), 1);
          const currentLink = visibleMenu.getByRole("link", {
            name: labels.settings,
            exact: true,
          });
          assert.equal(await currentLink.getAttribute("aria-current"), "page");
          if (width === 390) {
            await more.press("Escape");
            const bounds = await director.locator("main + nav").boundingBox();
            console.log("DIR-15 mobile navigation", lang, theme, bounds);
            assert.equal(bounds?.y, 830);
            assert.equal(bounds?.height, 70);
          } else {
            const sidebar = director.getByRole("complementary");
            assert.equal(
              (
                await director
                  .getByRole("banner")
                  .getByRole("search")
                  .boundingBox()
              )?.width,
              320,
            );
            assert.equal(
              (
                await sidebar
                  .getByRole("link", { name: labels.settings, exact: true })
                  .boundingBox()
              )?.height,
              36,
            );
            const topToggle = director
              .getByRole("banner")
              .getByRole("button")
              .first();
            await topToggle.click();
            assert.equal((await sidebar.boundingBox())?.width, 72);
            await topToggle.click();
            assert.equal((await sidebar.boundingBox())?.width, 224);
            const toggle = sidebar.getByRole("button");
            await toggle.click();
            assert.equal(await toggle.getAttribute("aria-expanded"), "false");
            await toggle.click();
          }
          await director.addScriptTag({ path: axePath });
          const audit = await director.evaluate(() =>
            window.axe.run(document, {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21aa"],
              },
            }),
          );
          if (audit.violations.length)
            console.error(
              "DIR-15 axe",
              lang,
              theme,
              width,
              audit.violations.map((v) => ({
                id: v.id,
                targets: v.nodes.map((n) => n.target),
              })),
            );
          assert.deepEqual(
            audit.violations.map((v) => v.id),
            [],
          );
          if (evidence)
            await director.screenshot({
              path: join(evidence, `DIR-15-${lang}-${theme}-${width}.png`),
            });
          await checkSettings(director, origin, lang, theme, width);
        }
    async function projectRequest(context, route, data) {
      return context.pages()[0].evaluate(
        async ({ route, data }) => {
          const r = await fetch("/api/v1/auth/" + route, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(data),
          });
          return { status: r.status, body: await r.json() };
        },
        { route, data },
      );
    }
    const dir = sessions[0],
      engineer = sessions[1];
    const directory = await projectRequest(dir, "access/directory", {
      tenantId,
    });
    const foremanId = directory.body.members.find(
      (m) => m.label === "QA ENG",
    ).id;
    const projectUrl = origin + "/projects";
    const main = director.getByRole("main");
    const click = (name) =>
      main.getByRole("button", { name, exact: true }).click();
    async function capture(screen, lang, theme, width, focus) {
      console.log("Checking", screen, lang, theme, width);
      if (screen.startsWith("DIR-07") || screen.startsWith("DIR-08")) {
        assert.equal(await main.getAttribute("id"), "shell-content");
        const more = director.locator("main + nav summary");
        if (width === 390) await more.click();
        assert.equal(
          await director
            .locator(
              'nav a[href^="/brigades?tenant="][href$="&view=teams"][aria-current="page"]:visible',
            )
            .count(),
          1,
        );
        if (width === 390) await more.press("Escape");
        const last = main.locator("button:visible").last();
        await last.focus();
        await last.scrollIntoViewIfNeeded();
        await last.click({ trial: true });
      }
      await main.evaluate((el) => {
        let current = el;
        while (current) {
          current.scrollTop = 0;
          current = current.parentElement;
        }
        window.scrollTo(0, 0);
      });
      await director.evaluate(() => document.fonts.ready);
      if (focus) {
        await focus.evaluate((el) =>
          el.scrollIntoView({ block: "center", behavior: "instant" }),
        );
        const bounds = await focus.boundingBox();
        assert.ok(bounds && bounds.y > 64 && bounds.y + bounds.height < 830);
      }
      assert.equal(
        await director.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      if (evidence)
        await director.screenshot({
          path: join(evidence, [screen, lang, theme, width].join("-") + ".png"),
          fullPage: false,
        });
      if (
        lang === "ru" &&
        theme === "light" &&
        width === 1440 &&
        [
          "multi-floor-review",
          "projects-zone-dialog",
          "projects-renumber",
          "projects-history",
          "projects-board",
          "projects-plans",
          "DIR-04-selected",
          "DIR-04-approved",
        ].includes(screen)
      )
        await captureDirector(director, screen, focus);
      const violations = await director.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
          })
        ).violations.map((v) => [
          v.id,
          v.nodes.map((n) => [n.target, n.failureSummary]),
        ]),
      );
      if (violations.length)
        console.error(
          "Projects axe",
          screen,
          lang,
          theme,
          width,
          JSON.stringify(violations).slice(0, 1200),
        );
      assert.equal(violations.length, 0);
    }
    for (const [lang, l] of [
      ["ky", ky.projects],
      ["ru", ru.projects],
    ])
      for (const theme of ["dark", "light"])
        for (const width of [390, 1440]) {
          await dir.addCookies([
            { name: "bc-language", value: lang, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          await director.setViewportSize({
            width,
            height: width === 390 ? 900 : 960,
          });
          await openProjectList(director, origin, lang, theme);
          await director.addScriptTag({ path: axePath });
          await main.getByText(l.empty, { exact: true }).waitFor();
          await capture("DIR-02-empty", lang, theme, width);
        }
    await (
      await import("./role-powers-browser.mjs")
    ).checkEmptyPowers(sessions, origin, tenantId);
    const command = "projects/command",
      query = "projects/query";
    const create = {
      kind: "CREATE",
      tenantId,
      commandKey: randomUUID(),
      name: "HTTPS project",
      address: null,
      foremanId: null,
    };
    assert.equal((await projectRequest(engineer, command, create)).status, 403);
    const result = await projectRequest(dir, command, create);
    assert.equal(result.status, 200);
    assert.deepEqual(await projectRequest(dir, command, create), result);
    const key = { tenantId, projectId: result.body.projectId };
    const activate = {
      ...key,
      kind: "ACTIVATE",
      expectedVersion: 1,
      commandKey: randomUUID(),
    };
    assert.equal((await projectRequest(dir, command, activate)).status, 200);
    assert.equal((await projectRequest(engineer, query, key)).status, 404);
    assert.equal(
      (
        await projectRequest(dir, command, {
          ...key,
          kind: "ASSIGN_FOREMAN",
          foremanId,
          expectedVersion: 2,
          commandKey: randomUUID(),
        })
      ).status,
      200,
    );
    await (
      await import("./role-powers-browser.mjs")
    ).checkPowers(sessions, origin, tenantId);
    const detail = await projectRequest(engineer, query, key);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.projects[0].status, "ACTIVE");
    assert.equal(detail.body.projects[0].foremanId, foremanId);
    const addNode = (level, parentId, expectedVersion) => ({
      ...key,
      kind: "ADD_NODE",
      commandKey: randomUUID(),
      expectedVersion,
      level,
      parentId,
      label: level,
    });
    const firstNode = addNode("BLOCK", null, 3);
    assert.equal(
      (await projectRequest(engineer, command, firstNode)).status,
      403,
    );
    const added = await projectRequest(dir, command, firstNode);
    assert.equal(added.status, 200);
    assert.deepEqual(await projectRequest(dir, command, firstNode), added);
    const blockId = added.body.nodeId;
    const floorResult = await projectRequest(
      dir,
      command,
      addNode("FLOOR", blockId, 4),
    );
    assert.equal(floorResult.status, 200);
    const floorId = floorResult.body.nodeId;
    const zoneResult = await projectRequest(
      dir,
      command,
      addNode("ZONE", floorId, 5),
    );
    assert.equal(zoneResult.status, 200);
    const protectedBlock = await projectRequest(dir, command, {
      ...key,
      kind: "REMOVE_NODE",
      level: "BLOCK",
      nodeId: blockId,
      expectedVersion: 6,
      commandKey: randomUUID(),
    });
    assert.equal(protectedBlock.status, 409);
    assert.equal(protectedBlock.body.error, "NODE_IN_USE");
    const topology = await projectRequest(engineer, query, key);
    assert.equal(topology.body.projects[0].version, 6);
    assert.deepEqual(
      topology.body.nodes.map((n) => [n.id, n.parentId]),
      [
        [blockId, null],
        [floorId, blockId],
        [zoneResult.body.nodeId, floorId],
      ],
    );
    console.log(
      "Projects topology HTTPS: director edits, engineer read-only, hierarchy and parent protection PASS",
    );
    for (const user of sessions.slice(2))
      assert.equal((await projectRequest(user, query, key)).status, 404);
    console.log(
      "Projects HTTPS: draft, replay, activation without a foreman, live assignment and isolation PASS",
    );
    console.log("DIR-02/03 starting director browser checks");

    await engineer.pages()[0].goto(projectUrl);
    await engineer
      .pages()[0]
      .getByText(ru.access.forbidden, { exact: true })
      .waitFor();
    assert.equal(
      await engineer
        .pages()[0]
        .getByRole("main")
        .locator("input,select,table")
        .count(),
      0,
    );
    for (const [lang, l] of [
      ["ky", ky.projects],
      ["ru", ru.projects],
    ])
      for (const theme of ["dark", "light"])
        for (const width of [390, 1440]) {
          await dir.addCookies([
            { name: "bc-language", value: lang, url: origin },
            { name: "bc-theme", value: theme, url: origin },
          ]);
          await director.setViewportSize({
            width,
            height: width === 390 ? 900 : 960,
          });
          await openProjectList(director, origin, lang, theme);
          await director.addScriptTag({ path: axePath });
          await capture("DIR-02", lang, theme, width);
          if (width === 1440) {
            await click(l.table);
            await main.getByRole("table").waitFor();
            await capture("DIR-02-table", lang, theme, width);
            await click(l.cards);
          }
          const statusField = main.locator('[data-filter="ACTIVE"]');
          await statusField.click();
          assert.equal(await statusField.getAttribute("aria-pressed"), "true");
          await capture("DIR-02-filtered", lang, theme, width);
          await main.locator('[data-filter=""]').click();
          assert.equal(await statusField.getAttribute("aria-pressed"), "false");
          await main.getByLabel(l.search, { exact: true }).fill("HTTPS");
          await capture("DIR-02-search", lang, theme, width);
          await main
            .getByLabel(l.search, { exact: true })
            .fill("missing-project");
          await main.getByText(l.none, { exact: false }).first().waitFor();
          await capture("DIR-02-none", lang, theme, width);
          await click(l.reset);
          await click("+ " + l.create);
          await capture("DIR-03", lang, theme, width);
          await click(l.review);
          await main.getByRole("alert").waitFor();
          await capture("DIR-03-validation", lang, theme, width);
          await main
            .getByLabel(l.name)
            .fill("QA Skyline " + lang + " " + theme + " " + width);
          await main.getByLabel(l.address).fill("Osh");
          await main.getByRole("spinbutton", { name: l.blocks }).fill("1");
          await main
            .getByRole("button", { name: "+ " + l.blocks, exact: true })
            .click();
          await main.getByRole("spinbutton", { name: l.floors }).fill("3");
          await main.getByLabel(l.first, { exact: true }).fill("-1");
          assert.deepEqual(
            await main
              .locator(
                "[data-sample]:visible > div:not(:first-child) > span:first-child",
              )
              .allTextContents(),
            ["2", "1", "-1"],
          );
          await capture("DIR-03-filled", lang, theme, width);
          const action = main.getByRole("button", {
            name: l.review,
            exact: true,
          });
          await action.evaluate((el) => el.scrollIntoView({ block: "center" }));
          await action.click({ trial: true });
          if (width === 390) {
            const box = await action.boundingBox();
            assert.ok(box && box.y >= 82 && box.y + box.height <= 830);
            if (evidence)
              await director.screenshot({
                path: join(
                  evidence,
                  "mobile-actions-" + lang + "-" + theme + ".png",
                ),
              });
          }
          await click(l.review);
          await main.getByText(l.check, { exact: true }).waitFor();
          await capture("DIR-03-review", lang, theme, width);
          const gate = Promise.withResolvers();
          const endpoint = origin + "/api/v1/auth/projects/command";
          let keySent;
          await director.route(
            endpoint,
            async (route) => {
              keySent = route.request().postDataJSON().commandKey;
              await gate.promise;
              await route.fulfill({
                status: 503,
                json: { error: "UNAVAILABLE", correlationId: randomUUID() },
              });
            },
            { times: 1 },
          );
          await click(l.save);
          try {
            await main.getByText(l.saving, { exact: true }).waitFor();
            await capture("DIR-03-creating", lang, theme, width);
          } finally {
            gate.resolve();
          }
          await main.getByRole("alert").waitFor();
          await capture("DIR-03-error", lang, theme, width);
          const [retryRequest] = await Promise.all([
            director.waitForRequest(endpoint),
            click(l.retry),
          ]);
          assert.equal(retryRequest.postDataJSON().commandKey, keySent);
          await main.getByText(l.saved, { exact: true }).waitFor();
          await capture("DIR-03-success", lang, theme, width);
          if (width === 1440 && lang === "ru" && theme === "light") {
            await click("Открыть шахматку");
            await main
              .getByRole("heading", {
                name: "Шахматка этажей",
                exact: true,
              })
              .waitFor();
            await click("← К объекту");
          }
        }
    const t = ru.projects;
    assert.equal(await main.locator("[data-block]").count(), 2);
    await click(t.activate);
    await main.getByText(t.active, { exact: true }).waitFor();
    await main.getByLabel(t.choose).selectOption({ label: "QA ENG" });
    await click(t.assign);
    await main.getByText("QA ENG", { exact: true }).waitFor();
    await main.getByLabel(t.choose).selectOption({ label: "QA Reserve" });
    await main.getByLabel(t.why, { exact: true }).fill("QA rotation");
    await click(t.replace);
    await main.getByText("QA Reserve", { exact: true }).waitFor();

    await main.locator("[data-level=FLOOR]").first().click();
    const addZone = main.locator("[data-zone-add]");
    await director.setViewportSize({ width: 390, height: 900 });
    await addZone.click();
    const modal = director.getByRole("dialog");
    await modal.waitFor();
    assert.equal(
      await modal.getByLabel(t.label, { exact: true }).inputValue(),
      "Квартира 1",
    );
    assert.equal(await main.locator("[data-level=FLOOR]").count(), 3);
    await capture("projects-zone-dialog", "ru", "light", 390);
    await director.keyboard.press("Escape");
    await modal.waitFor({ state: "detached" });
    assert.ok(await addZone.evaluate((el) => el === document.activeElement));
    await director.setViewportSize({ width: 1440, height: 960 });
    await addZone.click();
    await capture("projects-zone-dialog", "ru", "light", 1440);
    await modal.getByLabel(t.label, { exact: true }).fill("East");
    await modal.getByRole("button", { name: t.add, exact: true }).click();
    await main
      .locator("[data-zone]")
      .filter({ hasText: "East" })
      .waitFor({ state: "attached" });
    await openProjectList(director, origin, "ru", "light", true);
    await director.addScriptTag({ path: axePath });
    await main
      .getByLabel(t.search, { exact: true })
      .fill("Skyline ru light 1440");
    await click("QA Skyline ru light 1440");
    await main.getByText("QA Reserve", { exact: true }).waitFor();
    assert.equal(await main.locator("[data-zone]").count(), 1);

    const floors = main.locator('[data-level="FLOOR"] strong');
    assert.deepEqual(
      (await floors.allTextContents()).slice(0, 3).map((text) => text.trim()),
      [t.floor + " · -1", t.floor + " · 1", t.floor + " · 2"],
    );
    await click(t.bulk);
    await main.getByLabel(t.first, { exact: true }).fill("-2");
    await capture("projects-renumber", "ru", "light", 1440);
    await click(t.apply);
    await main.getByText(t.saved, { exact: true }).waitFor();

    assert.equal((await floors.first().innerText()).trim(), t.floor + " · -2");
    await floors.first().click();
    await main.locator("[data-zone]").filter({ hasText: "East" }).waitFor();
    await click(t.history);
    await main.getByText(t.swapped, { exact: true }).waitFor();
    await main.getByText("QA ENG → QA Reserve", { exact: true }).waitFor();
    assert.equal(await main.locator("ol li").count(), 6);
    await main.locator("ol").getByText(t.renumbered, { exact: true }).waitFor();
    await capture("projects-history", "ru", "light", 1440);
    await director.setViewportSize({ width: 390, height: 900 });
    await capture("projects-history", "ru", "light", 390);
    await main
      .getByText(t.reason + " · QA rotation", { exact: true })
      .waitFor();
    await main.getByLabel(t.staff).fill("Reserve");
    await main.locator('select[name="kind"]').selectOption("ASSIGN_FOREMAN");
    await click(t.applyFilter);
    await main.locator("ol li").nth(1).waitFor({ state: "detached" });
    assert.equal(await main.locator("ol li").count(), 1);
    await click(t.info);
    await click(t.editProject);
    await main.getByLabel(t.name, { exact: true }).fill("Skyline East");
    await main.getByLabel(t.address, { exact: true }).fill("Osh 2");
    await click(t.review);
    await click(t.saveInfo);
    await main
      .getByRole("heading", { name: "Skyline East", exact: true })
      .waitFor();
    await click(t.copyBlock);
    await main.getByLabel(t.chooseBlock).selectOption({ index: 1 });
    await main.getByLabel(t.list).fill("A\nB");
    await captureDirector(director, "copy-block", main.getByLabel(t.list));
    await click(t.review);
    await click(t.accept);
    await main.locator("[data-block]").nth(3).waitFor();
    for (const label of ["A", "B"]) {
      await main.locator("[data-block]").filter({ hasText: label }).click();
      await main.locator("[data-zone]").filter({ hasText: "East" }).waitFor();
    }
    await click(t.batchAdd);
    await click(t.floor);
    await main.getByLabel(t.parentNode).selectOption({ label: "A" });
    await main.getByLabel(t.startAt).fill("8");
    await click(t.generate);
    await click(t.review);
    await click(t.accept);
    await main.locator("[data-block]").filter({ hasText: "A" }).click();
    await main.locator("[data-level=FLOOR]").nth(4).waitFor();
    const matrixGate = Promise.withResolvers();
    await director.route(
      "**/auth/projects/plans/query",
      async (route) => {
        await matrixGate.promise;
        await route.fulfill({
          status: 503,
          json: { error: "UNAVAILABLE", correlationId: randomUUID() },
        });
      },
      { times: 1 },
    );
    await click(t.board);
    try {
      await main.getByText("Загрузка данных…", { exact: true }).waitFor();
      await capture("DIR-04-loading", "ru", "light", 390);
    } finally {
      matrixGate.resolve();
    }
    await main.getByRole("alert").waitFor();
    await capture("DIR-04-error", "ru", "light", 390);
    await click(t.retry);
    await main.locator("[data-floor]").first().waitFor();
    assert.equal(await main.locator("[data-floor]").count(), 14);
    await capture("projects-board", "ru", "light", 390);
    const mobileOptions = main.getByRole("button", {
      name: "Фильтры и масштаб",
      exact: true,
    });
    await mobileOptions.click();
    await main.getByRole("combobox", { name: t.status, exact: true }).waitFor();
    await mobileOptions.click();
    await director.setViewportSize({ width: 1440, height: 960 });
    await capture("projects-board", "ru", "light", 1440);
    const cell = main.locator("[data-floor]").first();
    assert.equal((await cell.boundingBox()).width, 96);
    const statusSelect = main.getByRole("combobox", {
      name: t.status,
      exact: true,
    });
    await statusSelect.selectOption("1");
    await main.locator("[data-floor]").first().waitFor();
    assert.ok((await main.locator("[data-floor]").count()) < 14);
    await capture("DIR-04-filtered", "ru", "light", 1440);
    await statusSelect.selectOption("2");
    await main.getByText("Ячейки не найдены").waitFor();
    await capture("DIR-04-no-results", "ru", "light", 1440);
    await main
      .getByText("Ячейки не найдены", { exact: true })
      .locator("..")
      .getByRole("button")
      .click();
    await click("Компактный");
    assert.equal((await cell.boundingBox()).width, 56);
    await capture("projects-compact", "ru", "light", 1440);
    const id = await cell.getAttribute("data-floor");
    await cell.click();
    await main.locator("[data-floor][aria-pressed=true]").waitFor();
    await capture("DIR-04-selected", "ru", "light", 1440);
    await click("Открыть этаж");
    await main.locator("#node-" + id + "[aria-pressed=true]").waitFor();
    assert.equal(
      await main.locator("[data-level=FLOOR][aria-pressed=true]").count(),
      1,
    );
    await click(t.history);
    assert.equal(await main.locator("ol li").count(), 9);
    await main.locator("ol").getByText(t.copied, { exact: true }).waitFor();
    await click("План работ");
    await click("Единица измерения");
    await main.locator('input[name="symbol"]').fill("м²");
    await main.locator('input[name="scale"]').fill("2");
    await click("Проверить");
    await click("Добавить");
    await click("Вид работ");
    await main.locator('input[name="work"]').fill("QA Finish");
    await main.locator('input[name="labelKy"]').fill("Жасалгалоо");
    await main.locator('input[name="code"]').fill("FIN");
    await main.locator('input[name="category"]').fill("Отделка");
    await click("Проверить");
    await click("Добавить");
    await click("Утвердить план");
    await main
      .locator("[data-plan-batch] input[type=checkbox]")
      .first()
      .check();
    await main.locator('input[name="qty"]').fill("100,01");
    await main.locator('input[data-date="date"]').fill("01.05.2027");
    await click("Проверить");
    await click("Утвердить план");
    await click("Изменить");
    await main.locator('input[name="qty"]').fill("120");
    await click("Проверить");
    await click("Утвердить изменения");
    await click("Версии");
    await main.getByText(/100\.01 м²/).waitFor();
    await main.getByText(/120 м²/).waitFor();
    await click("Назад");
    await main.getByLabel("Поиск по виду работ").fill("missing");
    await main.getByText("Ничего не найдено").waitFor();
    await main.getByLabel("Поиск по виду работ").fill("fin");
    await click("Деактивировать");
    await main.locator('input[name="reason"]').fill("QA");
    await click("Проверить");
    await click("Деактивировать");
    await click("Восстановить");
    await main.locator('input[name="reason"]').fill("QA");
    await click("Проверить");
    await click("Восстановить");
    await main.getByRole("button", { name: "Деактивировать" }).waitFor();
    await click("История вида работ");
    await main.getByRole("heading", { name: /Версия 3/ }).waitFor();
    await click("Назад");
    await capture("projects-plans", "ru", "light", 1440);
    await director.setViewportSize({ width: 390, height: 900 });
    await capture("projects-plans", "ru", "light", 390);
    const catalogResult = await projectRequest(
      dir,
      "projects/plans/query",
      key,
    );
    assert.equal(catalogResult.status, 200);
    const unitId = catalogResult.body.units[0].id;
    for (let i = 1; i <= 54; i++) {
      const createdWork = await projectRequest(dir, "projects/plans/command", {
        ...key,
        unitId,
        kind: "WORK",
        commandKey: randomUUID(),
        code: "W-" + i,
        label: "Монтаж " + i,
        labelKy: "Орнотуу " + i,
        category: "QA-54",
      });
      assert.equal(createdWork.status, 200);
    }
    for (const [lang, l] of [
      ["ky", ky.projects],
      ["ru", ru.projects],
    ]) {
      for (const theme of ["dark", "light"]) {
        await dir.addCookies([
          { name: "bc-language", value: lang, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        await openProjectList(director, origin, lang, theme);
        await director.addScriptTag({ path: axePath });
        await main.getByLabel(l.search, { exact: true }).fill("Skyline East");
        await main.locator("[data-project-card] h2 button").click();
        await click(lang === "ru" ? "План работ" : "Иш планы");
        const found = (n) => main.locator('[data-found="' + n + '"]').waitFor();
        await found(55);
        assert.equal(
          await director.locator("html").getAttribute("lang"),
          lang + "-KG",
        );
        assert.equal(
          await director.locator("html").getAttribute("data-theme"),
          theme,
        );
        assert.equal(await main.locator("[data-work]").count(), 12);
        for (const width of [390, 1440]) {
          await director.setViewportSize({
            width,
            height: width === 390 ? 900 : 960,
          });
          await capture("DIR-14-registry", lang, theme, width);
        }
        for (let i = 0; i < 4; i++)
          await click(lang === "ru" ? "Далее" : "Кийинки");
        assert.equal(await main.locator("[data-work]").count(), 7);
        const searchWork = main.getByLabel(
          lang === "ru" ? "Поиск по виду работ" : "Иштин түрү боюнча издөө",
          { exact: true },
        );
        await searchWork.fill("w-54");
        await found(1);
        await main
          .getByRole("heading", {
            name: lang === "ru" ? /Монтаж 54/ : /Орнотуу 54/,
          })
          .waitFor();
        await click(lang === "ru" ? "Сбросить" : "Тазалоо");
        await found(55);
        await main
          .locator("select")
          .filter({ has: director.locator('option[value="false"]') })
          .selectOption("false");
        await found(0);
        await click(lang === "ru" ? "Сбросить" : "Тазалоо");
        await found(55);
      }
    }
    console.log(
      "DIR-14 HTTPS: 55 work types, 5 pages, search, filters, RU/KY light/dark PASS",
    );
    await director.setViewportSize({ width: 1440, height: 960 });
    if (process.env.DIRECTOR_CAPTURES) {
      await click("Вид работ");
      const workForm = main
        .locator("form")
        .filter({ has: director.locator('input[name="code"]') });
      const unit = workForm.locator('select[name="unit"]');
      await unit.waitFor();
      assert.equal(await unit.isEnabled(), true);
      await captureDirector(director, "work-new", workForm);
      await workForm
        .getByRole("button", { name: "Назад", exact: true })
        .click();
      await main
        .locator("[data-work]")
        .first()
        .getByRole("button", { name: "Редактировать", exact: true })
        .click();
      await unit.waitFor();
      assert.equal(await unit.isDisabled(), true);
      await captureDirector(director, "work-locked", unit);
      await workForm
        .getByRole("button", { name: "Назад", exact: true })
        .click();
    }
    const crewRoute = "projects/brigades/command",
      boardRoute = "projects/brigades/query";
    const crewLead = directory.body.members.find(
      (m) => m.label === "QA BRG",
    ).id;
    const createTeam = {
      tenantId,
      kind: "CREATE_BRIGADE",
      label: "QA Team",
      leaderId: crewLead,
      commandKey: randomUUID(),
    };
    assert.equal(
      (await projectRequest(engineer, crewRoute, createTeam)).status,
      403,
    );
    const teamReply = await projectRequest(dir, crewRoute, createTeam);
    assert.equal(teamReply.status, 200);
    const brigadeId = teamReply.body.id;
    const crewScope = { tenantId, brigadeId };
    const leader = sessions[2];
    assert.equal(
      (await projectRequest(leader, boardRoute, crewScope)).status,
      403,
    );
    const permission = {
      tenantId,
      role: "BRG",
      membershipId: crewLead,
      kind: "crew",
      resourceId: brigadeId,
      active: true,
      reason: "QA crew",
      policies: [],
      expectedVersion: 0,
      generation: null,
      commandKey: randomUUID(),
    };
    const permit = await projectRequest(dir, "access/assignment", permission);
    assert.equal(permit.status, 200);
    const lineReply = await projectRequest(dir, "projects/plans/command", {
      ...key,
      kind: "APPROVE",
      zoneId: zoneResult.body.nodeId,
      workTypeId: catalogResult.body.works[0].id,
      quantity: "100",
      deadline: "2027-08-01",
      note: null,
      commandKey: randomUUID(),
    });
    assert.equal(lineReply.status, 200);
    await openProjectList(director, origin, "ru", "light");
    await director.addScriptTag({ path: axePath });
    await main.getByLabel(t.search, { exact: true }).fill("HTTPS project");
    await click("Открыть шахматку");
    await main.locator("[data-plan='2'][data-floor]").first().waitFor();
    await main
      .getByRole("combobox", { name: "Вид работы", exact: true })
      .selectOption(catalogResult.body.works[0].id);
    await statusSelect.selectOption("2");
    assert.equal(await main.locator("[data-floor]").count(), 1);
    await capture("DIR-04-approved", "ru", "light", 1440);
    const issueTask = {
      ...key,
      kind: "ASSIGN",
      brigadeId,
      lineId: lineReply.body.id,
      revision: 1,
      segment: "Sector North",
      quantity: "35.25",
      description: "QA detail",
      materialNeed: "QA cement",
      deadline: "2027-07-01",
      commandKey: randomUUID(),
    };
    const assignedTask = await projectRequest(engineer, crewRoute, issueTask);
    assert.equal(assignedTask.status, 200);
    assert.deepEqual(
      await projectRequest(engineer, crewRoute, issueTask),
      assignedTask,
    );
    const taskId = assignedTask.body.id;
    for (const user of [dir, engineer]) {
      const board = await projectRequest(user, boardRoute, key);
      assert.equal(board.status, 200);
      assert.equal(board.body.tasks[0].id, taskId);
      assert.equal(board.body.lines[0].remaining, "64.75");
    }
    assert.equal(
      (await projectRequest(sessions[3], boardRoute, key)).status,
      403,
    );
    assert.equal((await projectRequest(leader, boardRoute, key)).status, 403);
    assert.equal(
      (await projectRequest(leader, boardRoute, crewScope)).body.tasks[0].id,
      taskId,
    );
    const keeper = directory.body.members.find((m) => m.label === "QA WH");
    assert.ok(keeper);
    const createdHouse = await projectRequest(dir, "projects/storage/command", {
      tenantId,
      kind: "WAREHOUSE",
      name: "QA Home Warehouse",
      holderId: keeper.id,
      projectId: key.projectId,
      commandKey: randomUUID(),
    });
    assert.equal(createdHouse.status, 200);
    const warehouseGrant = await projectRequest(dir, "access/assignment", {
      ...permission,
      membershipId: keeper.id,
      role: "WH",
      kind: "warehouse",
      resourceId: createdHouse.body.id,
      reason: "QA home",
      commandKey: randomUUID(),
    });
    assert.equal(warehouseGrant.status, 200);
    const receiptZone = await projectRequest(dir, "projects/storage/command", {
      tenantId,
      kind: "LOCATION",
      name: "QA Profile Zone",
      warehouseId: createdHouse.body.id,
      holderId: keeper.id,
      type: "ZONE",
      brigadeId: null,
      commandKey: randomUUID(),
    });
    assert.equal(receiptZone.status, 200);
    for (const [context, role, kind, id, label] of [
      [sessions[3], "WH", "source", createdHouse.body.id, "QA Home Warehouse"],
      [engineer, "ENG", "project", key.projectId, "HTTPS project"],
      [leader, "BRG", "crew", brigadeId, "QA Team"],
    ]) {
      const tab = context.pages()[0];
      if (role === "WH") await tab.setViewportSize({ width: 390, height: 900 });
      await tab.goto(origin + "/home");
      const home = tab.locator('[data-overview="' + role + '"]');
      const row = home
        .locator(role === "ENG" ? "[data-group=side]" : "[data-assigned]")
        .locator('a[href$="&' + kind + "=" + id + '"]')
        .first();
      await row.waitFor({ timeout: 10000 });
      const filter = home.getByRole("searchbox");
      await filter.fill("QA-absent-zzz");
      const emptySearch = home.locator(
        role === "WH"
          ? "[data-results]"
          : role === "BRG"
            ? "[data-assigned]"
            : "[data-group=side]",
      );
      await emptySearch.getByRole("status").waitFor();
      assert.equal(await row.count(), 0);
      await filter.fill("");
      await row.waitFor();
      await tab.locator("main").evaluate((el) => {
        document.activeElement?.blur();
        el.scrollTop = 0;
        window.scrollTo(0, 0);
      });
      if (process.env.HOME_SHOTS)
        await tab.screenshot({
          path: join(process.env.HOME_SHOTS, "assigned-" + role + ".png"),
          fullPage: true,
        });
      if (role === "BRG")
        assert.equal(await home.locator("dd > span").first().innerText(), "1");
      await row.click();
      if (role === "WH") {
        await tab.waitForURL(/\/storage\?tenant=/);
        await tab
          .locator("main small")
          .filter({ hasText: label })
          .first()
          .waitFor();
        console.log("Home selection WH PASS");
        await tab.goto(origin + "/home");
        await tab.locator("header a[href^='/profile?']:visible").click();
        await tab
          .locator('[data-profile-view="quick"]')
          .getByRole("button", { name: "Полный профиль" })
          .click();
        await tab
          .locator('[data-role="WH"][data-profile-view="overview"]')
          .waitFor();
        await tab.locator('main a[href="/login"]').click();
        await tab.getByText(ru.auth.signedIn, { exact: true }).waitFor();
        await tab.setViewportSize({ width: 1440, height: 960 });
        await tab.goto(origin + "/home");
        await tab.locator("aside a[href^='/profile?']:visible").click();
        await tab
          .locator('[data-role="WH"][data-profile-view="overview"]')
          .waitFor();
        await tab.locator('main a[href="/login"]').click();
        await tab.getByText(ru.auth.signedIn, { exact: true }).waitFor();
        console.log("WH profile 390 and 1440 PASS");
        continue;
      }
      await tab.waitForURL(/\/brigades\?tenant=/);
      const option = tab.getByLabel("Область работы").locator("option:checked");
      await option.waitFor({ state: "attached" });
      assert.equal(await option.textContent(), label);
      console.log("Home selection", role, "PASS");
    }
    await (
      await import("./role-profiles-browser.mjs")
    ).checkAssignedProfiles(sessions, origin, tenantId);
    const engBoard = engineer.pages()[0];
    await engBoard.goto(origin + "/brigades");
    await engBoard
      .getByLabel("Область работы")
      .selectOption({ label: "HTTPS project" });
    const drawing = await engBoard
      .locator('input[name="drawing"]')
      .screenshot();
    await engBoard.locator('input[name="drawing"]').setInputFiles({
      name: "plan.png",
      mimeType: "image/png",
      buffer: drawing,
    });
    const uploaded = engBoard.waitForResponse((response) =>
      response.url().includes("/auth/attachments/"),
    );
    await engBoard.getByRole("button", { name: "Прикрепить чертёж" }).click();
    const receipt = await (await uploaded).json();
    console.log("OPS-03 drawing available", receipt.state === "available");
    assert.equal(receipt.state, "available");
    await engBoard.getByRole("button", { name: "Чертёж 1" }).waitFor();
    await engBoard.getByRole("button", { name: t.board, exact: true }).click();
    await engBoard
      .locator('[data-project-progress] [data-percent="0%"]')
      .first()
      .waitFor();
    await engBoard.locator('[data-floor][data-plan="3"]').first().click();
    await engBoard.locator("[data-zone-detail] summary").first().waitFor();
    assert.equal(
      await engBoard.getByRole("button", { name: "Открыть этаж" }).count(),
      0,
    );
    console.log("ENG read-only project matrix PASS");
    const crewPage = leader.pages()[0];
    assert.equal((await crewPage.goto(origin + "/brigades"))?.status(), 200);
    await crewPage
      .getByLabel("Область работы")
      .selectOption({ label: "QA Team" });
    const [download] = await Promise.all([
      crewPage.waitForEvent("download"),
      crewPage.getByRole("button", { name: "Чертёж 1" }).click(),
    ]);
    assert.ok(drawing.equals(await readFile(await download.path())));
    console.log("OPS-03 HTTPS drawing upload and byte comparison PASS");
    await crewPage
      .getByRole("button", { name: "Подтвердить получение" })
      .click();
    await crewPage.getByText(/QA cement/).waitFor();
    await crewPage.getByRole("button", { name: "Начать работу" }).click();
    await crewPage.getByText(/QA Team · В работе/).waitFor();
    await crewPage
      .getByLabel("Препятствие", { exact: true })
      .fill("QA blocker");
    await crewPage
      .getByRole("button", { name: "Сообщить о препятствии" })
      .click();
    await crewPage.getByText("Препятствие · QA blocker").waitFor();
    await crewPage.getByRole("button", { name: "История задания" }).click();
    await crewPage.locator("ol li").nth(3).waitFor();
    const timeline = await projectRequest(engineer, boardRoute, {
      ...key,
      assignmentId: taskId,
    });
    assert.deepEqual(
      timeline.body.events.map((e) => e.version),
      [4, 3, 2, 1],
    );
    for (const lang of ["ky", "ru"]) {
      for (const theme of ["dark", "light"]) {
        await dir.addCookies([
          { name: "bc-language", value: lang, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        assert.equal(
          (await director.goto(origin + "/brigades"))?.status(),
          200,
        );
        await director.addScriptTag({ path: axePath });
        await main.getByRole("heading", { name: "QA Team" }).waitFor();
        assert.equal(
          await director.locator("html").getAttribute("lang"),
          lang + "-KG",
        );
        assert.equal(
          await director.locator("html").getAttribute("data-theme"),
          theme,
        );
        const lookup = main.getByRole("searchbox");
        await lookup.fill("absent-qa-crew");
        assert.equal(
          await main.getByRole("heading", { name: "QA Team" }).count(),
          0,
        );
        await lookup.fill("qa team");
        await main.getByRole("heading", { name: "QA Team" }).waitFor();
        await lookup.clear();
        await main
          .getByRole("button", { name: "Таблица", exact: true })
          .click();
        await main.getByRole("rowheader", { name: "QA Team" }).waitFor();
        await main
          .getByRole("button", {
            name: lang === "ru" ? "Карточки" : "Карточкалар",
          })
          .click();
        await main.getByRole("heading", { name: "QA Team" }).waitFor();
        for (const width of [1440, 390]) {
          await director.setViewportSize({ width, height: 900 });
          await capture("DIR-07-brigades", lang, theme, width);
        }
        if (lang === "ru") {
          await click("Карточка бригады");
          await main
            .getByRole("button", { name: "Открыть задания", exact: true })
            .waitFor();
          await capture("DIR-08-profile", lang, theme, 390);
          if (lang === "ru" && theme === "light")
            await captureDirector(director, "crew-profile");
          await click("История");
          await click("История задания");
          await main.locator("ol li").nth(3).waitFor();
          await director.setViewportSize({ width: 1440, height: 960 });
          await capture("DIR-08-history", lang, theme, 1440);
          await click("← К списку бригад");
        }
        await main
          .getByLabel(lang === "ru" ? "Область работы" : "Иш чөйрөсү")
          .selectOption({ label: "HTTPS project" });
        await main.getByText(/QA blocker/).waitFor();
        await main
          .getByRole("combobox", { name: "Бригада", exact: true })
          .selectOption({ label: "QA Team" });
        await main.getByRole("heading", { name: "QA Team" }).waitFor();
        await main
          .getByText(
            lang === "ru" ? "С препятствиями · 1" : "Тоскоолдуктар бар · 1",
          )
          .waitFor();
        for (const width of [390, 1440]) {
          await director.setViewportSize({ width, height: 900 });
          await capture("DIR-08-assignments", lang, theme, width);
        }
      }
    }
    const original = await projectRequest(dir, query, key);
    const secondFloor = await projectRequest(dir, command, {
      ...addNode("FLOOR", blockId, original.body.projects[0].version),
      label: "F2",
    });
    assert.equal(secondFloor.status, 200);
    await openProjectList(director, origin, "ru", "light");
    await director.addScriptTag({ path: axePath });
    await main.getByLabel(t.search, { exact: true }).fill("HTTPS project");
    await click("HTTPS project");
    await click(t.batchAdd);
    await click(t.zone);
    const picker = main.locator("[data-zone-floors]");
    await picker.getByRole("button", { name: "Выбрать все" }).click();
    assert.equal(await picker.locator("input:checked").count(), 2);
    await main.locator("textarea").fill("QA bulk");
    await click(t.review);
    await capture("multi-floor-review", "ru", "light", 1440);
    await click(t.accept);
    await main.getByText(t.saved, { exact: true }).waitFor();
    const fresh = await projectRequest(dir, query, key);
    const bulkZones = fresh.body.nodes.filter(
      (n) => n.level === "ZONE" && n.label === "QA bulk",
    );
    assert.equal(bulkZones.length, 2);
    assert.equal(new Set(bulkZones.map((z) => z.parentId)).size, 2);
    await click("План работ");
    await click("Утвердить план");
    const approval = main.locator("[data-plan-batch]");
    await approval
      .locator("select[name=work]")
      .selectOption(catalogResult.body.works[0].id);
    await approval.getByRole("searchbox").fill("QA bulk");
    await click("Выбрать все найденные (2)");
    assert.equal(await approval.locator("input:checked").count(), 2);
    await approval.locator("input[name=qty]").fill("12");
    await approval.locator("input[data-date=date]").fill("01.08.2027");
    await click("Проверить");
    await approval.getByText(/2 × 12 = 24/).waitFor();
    await capture("plan-batch-review", "ru", "light", 1440);
    await click("Утвердить план");
    await main.locator("[data-plan-executors]").nth(2).waitFor();
    const approvedBulk = await projectRequest(dir, "projects/plans/query", key);
    const linesForZones = approvedBulk.body.lines.filter((row) =>
      bulkZones.some((z) => z.id === row.zoneId),
    );
    assert.equal(linesForZones.length, 2);
    await director.goto(origin + "/brigades");
    await director.addScriptTag({ path: axePath });
    await main
      .getByLabel("Область работы")
      .selectOption({ label: "HTTPS project" });
    await click("Назначить по зонам");
    const multi = main.locator("[data-multi]");
    await multi.locator("select[name=crew]").selectOption({ label: "QA Team" });
    await multi.getByRole("searchbox").fill("QA bulk");
    await multi.getByRole("button", { name: "Выбрать все (2)" }).click();
    await multi.locator("input[inputmode=decimal]").first().fill("13");
    assert.ok(
      await multi
        .getByRole("button", { name: "Проверить назначения" })
        .isDisabled(),
    );
    await multi.locator("input[inputmode=decimal]").first().fill("7,5");
    await multi.locator("input[name=segment]").fill("QA multiple");
    await multi.locator("input[data-date=date]").fill("01.07.2027");
    await multi.locator("input[name=description]").fill("QA walls");
    await click("Проверить назначения");
    await director.setViewportSize({ width: 390, height: 900 });
    await capture("multi-zone-review", "ru", "light", 390);
    await click("Назначить работу");
    await main.getByText("Сохранено · 2", { exact: true }).waitFor();
    const afterBulk = await projectRequest(dir, boardRoute, key);
    assert.deepEqual(
      afterBulk.body.tasks
        .filter((x) => x.segment === "QA multiple")
        .map((x) => Number(x.quantity))
        .sort((a, b) => a - b),
      [7.5, 12],
    );
    await openProjectList(director, origin, "ru", "light");
    await director.addScriptTag({ path: axePath });
    await main.getByLabel(t.search, { exact: true }).fill("HTTPS project");
    await click("HTTPS project");
    await main.locator("[data-performer]").nth(2).waitFor();
    await main
      .locator("[data-performer]")
      .filter({ hasText: "QA blocker" })
      .getByText("В работе", { exact: true })
      .waitFor();
    await click("План работ");
    for (const line of linesForZones) {
      const task = afterBulk.body.tasks.find((x) => x.lineId === line.id);
      assert.ok(task);
      const entry = main.locator(
        '[data-plan-executors="' +
          line.id +
          '"] [data-performer="' +
          task.id +
          '"]',
      );
      await entry.getByText("QA Team", { exact: true }).waitFor();
      await entry.getByText(/QA BRG/).waitFor();
      await entry.getByText("Назначено", { exact: true }).waitFor();
    }
    await capture(
      "plan-executors",
      "ru",
      "light",
      390,
      main.locator(
        '[data-plan-executors="' + linesForZones[0].id + '"] [data-performer]',
      ),
    );
    console.log(
      "Multi-floor zones, bulk approval and assignment line identity PASS",
    );
    for (const lang of ["ky", "ru"]) {
      for (const theme of ["dark", "light"]) {
        await dir.addCookies([
          { name: "bc-language", value: lang, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        await openProjectList(director, origin, lang, theme);
        await director.addScriptTag({ path: axePath });
        await main
          .getByLabel((lang === "ru" ? ru : ky).projects.search, {
            exact: true,
          })
          .fill("HTTPS project");
        await click(lang === "ru" ? "Открыть шахматку" : "Шахматканы ачуу");
        await main.locator('[data-floor][data-plan="6"]').first().click();
        const zone = main.locator(
          '[data-zone-detail="' + zoneResult.body.nodeId + '"]',
        );
        await zone.locator("summary").click();
        await zone.getByText(/QA blocker/).waitFor();
        await zone.locator('[data-percent="0%"]').first().waitFor();
        await zone.getByText("QA Team", { exact: true }).waitFor();
        for (const width of [390, 1440]) {
          await director.setViewportSize({ width, height: 900 });
          await capture("DIR-04-progress", lang, theme, width);
          await capture(
            "DIR-05-zone",
            lang,
            theme,
            width,
            zone.locator("[data-performer]").first(),
          );
        }
      }
    }
    console.log(
      "AT-41 HTTPS: assignment, start and obstacle leave progress at zero PASS",
    );
    const reportUi = crewPage.locator('[data-submission="' + taskId + '"]');
    await reportUi.locator("summary").click();
    await leader.setOffline(true);
    try {
      await reportUi.getByText(/Нет связи/).waitFor();
      await reportUi.locator("[name=submissionQty]").fill("3,5");
      await reportUi.locator("[name=submissionNote]").fill("QA submission");
      await reportUi.locator("[name=submissionFile]").setInputFiles({
        name: "proof.png",
        mimeType: "image/png",
        buffer: drawing,
      });
      await reportUi.getByText("proof.png", { exact: false }).first().waitFor();
      await reportUi
        .getByRole("button", { name: "Сохранить черновик" })
        .click();
      assert.ok(
        await reportUi
          .getByRole("button", { name: "Отправить на проверку" })
          .isDisabled(),
      );
      assert.equal(
        (
          await projectRequest(engineer, boardRoute, {
            ...key,
            assignmentId: taskId,
          })
        ).body.tasks[0].pending,
        "0",
      );
    } finally {
      await leader.setOffline(false);
    }
    await crewPage.reload();
    await crewPage
      .getByLabel("Область работы")
      .selectOption({ label: "QA Team" });
    await reportUi.locator("summary").click();
    assert.equal(
      await reportUi.locator("[name=submissionNote]").inputValue(),
      "QA submission",
    );
    await reportUi.getByText("proof.png", { exact: true }).waitFor();
    for (const width of [390, 1440]) {
      await crewPage.setViewportSize({ width, height: 900 });
      await reportUi.evaluate((el) =>
        el.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      assert.equal(
        await crewPage.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      if (evidence)
        await crewPage.screenshot({
          path: join(evidence, "BRG-submission-" + width + ".png"),
        });
    }
    const changeTask = await projectRequest(leader, crewRoute, {
      ...key,
      brigadeId,
      assignmentId: taskId,
      kind: "OBSTACLE",
      expectedVersion: 4,
      reason: "QA update",
      commandKey: randomUUID(),
    });
    assert.equal(changeTask.status, 200);
    await reportUi
      .getByRole("button", { name: "Отправить на проверку" })
      .click();
    await crewPage
      .getByText(/Версия задания изменилась/)
      .first()
      .waitFor();
    await reportUi.locator("summary").click();
    await reportUi
      .getByRole("button", { name: "Сверил с текущей версией" })
      .click();
    assert.equal(
      await reportUi.locator("[name=submissionQty]").inputValue(),
      "3,5",
    );
    await reportUi
      .getByRole("button", { name: "Отправить на проверку" })
      .click();
    await crewPage
      .getByText("Отправлено на проверку", { exact: true })
      .waitFor();
    assert.equal(
      await crewPage.evaluate(() =>
        Object.keys(sessionStorage).some((k) => k.startsWith("bc:submission:")),
      ),
      false,
    );
    const reportPage = await projectRequest(engineer, boardRoute, {
      ...key,
      assignmentId: taskId,
    });
    assert.equal(reportPage.body.tasks[0].pending, "3.5");
    assert.equal(reportPage.body.tasks[0].available, "31.75");
    assert.equal(reportPage.body.events[0].submission.comment, "QA submission");
    assert.ok(reportPage.body.events[0].submission.attachmentId);
    await engBoard.goto(origin + "/brigades");
    await engBoard
      .getByLabel("Область работы")
      .selectOption({ label: "HTTPS project" });
    const taskRow = engBoard
      .locator('[data-pending="' + taskId + '"]')
      .locator("..");
    await taskRow.getByRole("button", { name: "История задания" }).click();
    const [proofDownload] = await Promise.all([
      engBoard.waitForEvent("download"),
      taskRow.getByRole("button", { name: "Скачать вложение" }).click(),
    ]);
    assert.ok(drawing.equals(await readFile(await proofDownload.path())));
    console.log(
      "AT-45: offline draft, conflict, confirmed retry, foreman review and attachment PASS",
    );
    await taskRow.locator("[name=acceptedSegment]").fill("North wall");
    await taskRow
      .getByRole("button", { name: "Принять полностью", exact: true })
      .click();
    await taskRow
      .getByText("Принято · 3.5", { exact: false })
      .first()
      .waitFor();
    const reviewed = await projectRequest(engineer, boardRoute, {
      ...key,
      assignmentId: taskId,
    });
    assert.equal(reviewed.body.tasks[0].accepted, "3.5");
    assert.equal(reviewed.body.events[0].decision.segment, "North wall");
    const defectSubmission = await projectRequest(leader, crewRoute, {
      ...key,
      assignmentId: taskId,
      brigadeId,
      kind: "SUBMIT",
      expectedVersion: reviewed.body.tasks[0].version,
      quantity: "2",
      started: "2026-01-01",
      finished: "2026-01-01",
      attachmentId: null,
      comment: "Defect proof",
      commandKey: randomUUID(),
    });
    assert.equal(defectSubmission.status, 200);
    await engBoard.goto(origin + "/brigades");
    await engBoard
      .getByLabel("Область работы")
      .selectOption({ label: "HTTPS project" });
    await taskRow.getByRole("button", { name: "История задания" }).click();
    const pendingRow = taskRow.locator(
      '[data-report="' + defectSubmission.body.id + '"]',
    );
    await pendingRow.locator("select").selectOption("reject");
    await pendingRow.locator("[name=reason]").fill("Repair surface");
    await pendingRow.locator("[data-date=due]").fill("31.12.2099");
    const evidenceResponse = engBoard.waitForResponse(
      (r) => r.url().includes("/defect/") && r.request().method() === "POST",
    );
    await pendingRow.locator("[name=defectPhoto]").setInputFiles({
      name: "defect.png",
      mimeType: "image/png",
      buffer: drawing,
    });
    assert.equal((await evidenceResponse).status(), 200);
    await pendingRow.getByText("Фото загружено").waitFor();
    await pendingRow
      .getByRole("button", { name: "Вернуть на исправление", exact: true })
      .click();
    await taskRow.locator("[data-defect=OPEN]").waitFor();
    await crewPage.goto(origin + "/brigades");
    await crewPage
      .getByLabel("Область работы")
      .selectOption({ label: "QA Team" });
    const [defectFile] = await Promise.all([
      crewPage.waitForEvent("download"),
      crewPage
        .locator("[data-defect=OPEN]")
        .getByRole("button", { name: "Фото замечания" })
        .click(),
    ]);
    assert.ok(drawing.equals(await readFile(await defectFile.path())));
    console.log("OPS-06: engineer evidence and crew download PASS");
    const revokeCrew = await projectRequest(dir, "access/assignment", {
      ...permission,
      active: false,
      expectedVersion: permit.body.version,
      generation: permit.body.generation,
      commandKey: randomUUID(),
    });
    assert.equal(revokeCrew.status, 200);
    assert.equal(
      (await projectRequest(leader, boardRoute, crewScope)).status,
      403,
    );
    await checkAudit(sessions, origin, tenantId);
    await (
      await import("./role-profiles-browser.mjs")
    ).checkProfileSecurity(sessions, origin, tenantId, password);
    console.log(
      "OPS-03 HTTPS: director, engineer, leader, warehouse, history and revocation PASS",
    );
    console.log(
      "Project edits, reasons, history filters, batch, copies and floor navigation PASS",
    );
    console.log(
      "Project history, negative floors, stable zone and bulk numbering PASS",
    );
    console.log(
      "DIR-02/03 HTTPS PASS: 8 configurations, axe, form validation, creation, activation, assignment, replacement, zone and reload",
    );
    console.log(
      "DIR-15 HTTPS: four independent sessions, grant/revoke, matrix/history, 8 localized visual and axe configurations PASS",
    );
  } catch (error) {
    const frames = String(error?.stack ?? "")
      .split("\n")
      .filter(
        (line) =>
          /^\s+at /.test(line) && line.includes("access-https-browser.mjs:"),
      )
      .map((line) => line.match(/access-https-browser\.mjs:\d+:\d+/)?.[0]);
    if (
      error.name === "AssertionError" &&
      Array.isArray(error.actual) &&
      error.actual.every(
        (v) =>
          Array.isArray(v) && typeof v[0] === "string" && Array.isArray(v[1]),
      )
    )
      console.error(JSON.stringify(error.actual));
    console.error("DIR-15 QA location", frames.join(", "), error?.name);
    throw error;
  } finally {
    for (const context of sessions) await context.close();
  }
}

async function testHome(page, origin, role) {
  const url = new URL(origin);
  const size = page.viewportSize();
  const dir = process.env.HOME_SHOTS;
  for (const language of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      await page.context().addCookies([
        { name: "bc-language", value: language, url: url.origin },
        { name: "bc-theme", value: theme, url: url.origin },
      ]);
      assert.equal((await page.goto(origin + "/home")).status(), 200);
      const panel = page.locator('[data-overview="' + role + '"]');
      await panel.waitFor({ timeout: 15000 });
      assert.equal(await panel.locator("dd").count(), 4);
      const labels = await panel.locator("dt").allTextContents();
      assert.equal(new Set(labels).size, 4);
      assert.deepEqual(
        labels,
        (language === "ru"
          ? {
              DIR: [
                "Нужно решить",
                "Ждут приёмки",
                "Дефекты",
                "Принято заданий",
              ],
              ENG: [
                "На приёмке",
                "Проверить расход",
                "Нужен ответ",
                "У директора",
              ],
              BRG: ["Открытые задания", "На проверке", "Препятствие", "В пути"],
              WH: ["К приёмке", "К выдаче", "В пути", "На контроле"],
            }
          : {
              DIR: [
                "Чечим керек",
                "Кабыл алууну күтөт",
                "Кемчиликтер",
                "Кабыл алынган иштер",
              ],
              ENG: [
                "Кабыл алууда",
                "Чыгымды текшерүү",
                "Жооп керек",
                "Директордо",
              ],
              BRG: ["Ачык тапшырмалар", "Текшерүүдө", "Тоскоолдук", "Жолдо"],
              WH: ["Кабыл алууга", "Берүүгө", "Жолдо", "Көзөмөлдө"],
            })[role],
      );
      assert.equal(await panel.locator("[data-group]").count(), 3);
      assert.equal((await panel.locator("dd small").count()) >= 1, true);
      assert.doesNotMatch(
        await panel.locator("[data-time] small").innerText(),
        /[a-z]/i,
      );
      assert.equal(
        await page.locator("html").getAttribute("lang"),
        language + "-KG",
      );
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      await panel
        .locator("dd > span")
        .first()
        .filter({ hasText: /^\d+$/ })
        .waitFor();
      const paths = await panel
        .locator("a")
        .evaluateAll((links) => links.map((link) => link.pathname));
      for (const path of [
        "/reports",
        "/inbox",
        role === "DIR" ? "/projects" : role === "WH" ? "/storage" : "/brigades",
      ])
        assert.ok(paths.includes(path));
      if (role !== "DIR")
        assert.ok(
          !paths.some((p) =>
            [
              "/projects",
              "/requests",
              "/access",
              "/audit",
              "/catalog",
            ].includes(p),
          ),
        );
      await page.addScriptTag({ path: axePath });
      for (const width of [390, 1440]) {
        await page.setViewportSize({
          width,
          height: width === 390 ? 900 : 960,
        });
        await page.evaluate(() =>
          document.fonts.ready.then(() => window.scrollTo(0, 0)),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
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
        );
        if (role !== "DIR") {
          const mobile = width === 390;
          const menu = page.locator(mobile ? "main + nav" : "aside");
          if (mobile) await menu.locator("summary").click();
          const routes = await menu
            .locator("a:visible")
            .evaluateAll((nodes) => nodes.map((n) => n.pathname));
          for (const expected of [
            "/home",
            "/reports",
            "/inbox",
            role === "ENG" ? "/login" : "/profile",
            role === "WH" ? "/storage" : "/brigades",
          ])
            assert.ok(routes.includes(expected));
          assert.ok(
            !routes.some((p) =>
              [
                "/projects",
                "/requests",
                "/access",
                "/audit",
                "/catalog",
              ].includes(p),
            ),
          );
          if (mobile) await menu.locator("summary").press("Escape");
        }
        for (const [idx, title] of labels.entries()) {
          const button = panel.locator("dt button").nth(idx);
          await button.click();
          const expanded = panel.locator("[data-expanded]");
          assert.equal(await expanded.locator("h2").innerText(), title);
          await expanded.locator("h2").press("Escape");
          assert.equal(await expanded.count(), 0);
        }
        await page.locator("main").evaluate((el) => {
          el.scrollTop = 0;
          window.scrollTo(0, 0);
          document.activeElement?.blur();
        });
        const positions = await panel
          .locator("dl > div")
          .evaluateAll((nodes) =>
            nodes.map((n) => n.getBoundingClientRect().top),
          );
        assert.equal(new Set(positions).size, width === 390 ? 2 : 1);
        await page.mouse.move(0, 0);
        const key = ["AT-48", role, language, theme, width].join("-");
        if (dir) await page.screenshot({ path: join(dir, key + ".png") });
        console.log(key, "PASS");
      }
    }
  const inbox = page.locator('[data-overview] a[href^="/inbox?"]').first();
  const loaded = page.waitForResponse(
    (r) =>
      r.url().endsWith("/projects/delivery") && r.request().method() === "POST",
  );
  await inbox.click();
  await page.waitForURL(/\/inbox\?tenant=/);
  assert.equal((await loaded).status(), 200);
  await page
    .getByRole("main")
    .getByRole("heading", { name: "Уведомления", exact: true })
    .waitFor();
  if (size) await page.setViewportSize(size);
}
