import { testClosure } from "./closure-browser.mjs";
import { testRequests } from "./requests-browser.mjs";
import { testReports } from "./reports-browser.mjs";
import { testStorage } from "./storage-browser.mjs";
import { testCatalog } from "./catalog-browser.mjs";
import { testLibrary } from "./catalog-library-browser.mjs";
import { testWorkLibrary } from "./work-library-browser.mjs";
import { testPlanNeeds } from "./plan-needs-browser.mjs";
import { testCatalogImport } from "./catalog-import-browser.mjs";
import { seedDirectorDemo } from "./director-demo.mjs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright";
import { startAuthQaProxy } from "./auth-https-browser.mjs";
import { freeLoopbackPort, startServer } from "./process.mjs";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";

// Reuses genuine disposable PostgreSQL fixtures. No saved credentials or TLS trust changes.
export async function runManualAuthQa({
  env,
  browserPassword,
  adminPassword,
  smoke = false,
}) {
  const stops = [];
  const proxies = [];
  let browser;
  let onSignal;
  let onInput;
  try {
    const webPort = await freeLoopbackPort();
    const webOrigin = `http://127.0.0.1:${webPort}`;
    stops.push(
      await startServer(
        [
          "node_modules/next/dist/bin/next",
          "start",
          "--hostname",
          "127.0.0.1",
          "--port",
          String(webPort),
        ],
        { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
        webOrigin + "/health",
        "apps/web",
      ),
    );
    for (const admin of [false, true]) {
      const apiPort = await freeLoopbackPort();
      const proxy = await startAuthQaProxy(apiPort, webPort, admin);
      proxies.push(proxy);
      const runtime = admin
        ? {
            ADMIN_QA_ENABLED: "1",
            ADMIN_QA_ORIGIN: proxy.origin,
            ADMIN_QA_SECRET: randomBytes(32).toString("hex"),
          }
        : {
            AUTH_LOCAL_ENABLED: "1",
            ATTACHMENT_MAX_BYTES: "1048576",
            ATTACHMENT_MEDIA_TYPES: "image/png,image/jpeg,application/pdf",
            AUTH_LOCAL_ORIGIN: proxy.origin,
            AUTH_LOCAL_SECRET: randomBytes(32).toString("hex"),
            AUTH_LOCAL_DATABASE_URL: env.FOUNDATION_TEST_AUTH_DATABASE_URL,
          };
      stops.push(
        await startServer(
          [admin ? "dist/bootstrap/admin-qa.js" : "dist/bootstrap/main.js"],
          {
            ...env,
            ...runtime,
            API_PORT: String(apiPort),
            NODE_ENV: "test",
          },
          `http://127.0.0.1:${apiPort}/api/v1/health/live`,
          "apps/api",
        ),
      );
    }
    browser = await chromium.launch({
      headless: smoke,
      args: [
        `--ignore-certificate-errors-spki-list=${proxies.map((p) => p.pin).join(",")}`,
      ],
    });
    // The manual browser must follow the native window, including OS scaling.
    const pages = [];
    for (const [i, proxy] of proxies.entries()) {
      const context = await browser.newContext({
        locale: "ru-KG",
        viewport: null,
      });
      await context.addCookies([
        { name: "bc-language", value: "ru", url: proxy.origin },
        { name: "bc-theme", value: "light", url: proxy.origin },
      ]);
      const page = await context.newPage();
      await page.goto(proxy.origin + (i ? "/admin" : "/login"));
      await page.getByLabel(ru.auth.email).click({ trial: true });
      pages.push(page);
    }
    async function fill() {
      for (const [i, page] of pages.entries()) {
        if (page.isClosed()) continue;
        const email = page.getByLabel(ru.auth.email);
        // Only fill the anonymous sign-in form, never identity management fields.
        if ((await email.count()) !== 1 || !(await email.isEnabled())) continue;
        const password = page
          .getByLabel(ru.auth.password)
          .and(page.locator("input"));
        if ((await password.count()) !== 1) continue;
        await email.fill(
          i ? "admin-qa@example.invalid" : "e2e@example.invalid",
        );
        await password.fill(i ? adminPassword : browserPassword);
      }
    }
    await fill();
    const business = proxies[0].origin;
    const director = await browser.newContext({
      locale: "ru-KG",
      viewport: null,
    });
    await director.addCookies([
      { name: "bc-language", value: "ru", url: business },
      { name: "bc-theme", value: "light", url: business },
    ]);
    const projects = await director.newPage();
    if (smoke) {
      await projects.goto(business + "/projects");
      await projects.getByText(ru.access.forbidden, { exact: true }).waitFor();
      assert.equal(await projects.locator("[data-director]").count(), 0);
      assert.equal(
        await projects.getByText(ru.access.DIR, { exact: true }).count(),
        0,
      );
      assert.equal(await projects.locator("[data-project-card]").count(), 0);
      await projects.goto(business + "/catalog");
      await projects
        .getByRole("alert")
        .filter({ hasText: ru.access.forbidden })
        .waitFor();
      assert.equal(await projects.locator("[data-director]").count(), 0);
      assert.equal(await projects.locator("main form").count(), 0);
    }
    await projects.goto(business + "/login");
    await projects
      .getByLabel(ru.auth.email)
      .fill(
        process.argv.includes("--catalog-import") ||
          process.argv.includes("--plan-needs")
          ? "rbac-dir-import@example.invalid"
          : "rbac-dir@example.invalid",
      );
    await projects
      .getByLabel(ru.auth.password)
      .and(projects.locator("input"))
      .fill(browserPassword);
    await projects
      .getByRole("button", { name: ru.auth.submit, exact: true })
      .click();
    await projects
      .getByRole("link", { name: ru.navigation.projects, exact: true })
      .click();
    await projects.getByLabel(ru.projects.search, { exact: true }).waitFor();
    await projects.locator('[data-director="true"]').first().waitFor();
    if (smoke) {
      if (process.argv.includes("--plan-needs")) {
        await testPlanNeeds(projects, business, browser, browserPassword);
        return;
      }
      if (process.argv.includes("--catalog-import")) {
        await testCatalogImport(projects, business);
        return;
      }
      if (process.argv.includes("--catalog-library")) {
        await testLibrary(projects, business);
        return;
      }
      if (process.argv.includes("--work-library")) {
        await testWorkLibrary(projects, business);
        return;
      }
      for (const page of [...pages, projects])
        assert.equal(page.viewportSize(), null);
      await projects.goto(business + "/access");
      await projects.getByLabel(ru.access.search, { exact: true }).waitFor();
      const rows = projects.getByRole("main").locator("li");
      assert.ok((await rows.count()) >= 5);
      for (const [width, height] of [
        [1536, 720],
        [1920, 820],
        [1280, 600],
      ]) {
        await projects.setViewportSize({ width, height });
        await projects.evaluate(() => window.scrollTo(0, 0));
        await projects.waitForFunction(() => window.scrollY === 0);
        const header = projects.getByRole("banner");
        assert.equal(
          await header.evaluate((el) =>
            Math.round(el.getBoundingClientRect().right),
          ),
          await projects.evaluate(() => document.documentElement.clientWidth),
        );
        const needsScroll = await projects.evaluate(
          () => document.documentElement.scrollHeight > innerHeight,
        );
        await projects.keyboard.press("End");
        await projects.waitForFunction(
          (scroll) =>
            (!scroll || window.scrollY > 0) &&
            Math.ceil(window.scrollY + innerHeight) >=
              document.documentElement.scrollHeight,
          needsScroll,
        );
        for (const row of [rows.nth(2), rows.last()]) {
          const bounds = await row.boundingBox();
          assert.ok(
            bounds && bounds.y >= 0 && bounds.y + bounds.height <= height + 1,
          );
          await row
            .getByRole("button", { name: ru.access.open })
            .click({ trial: true });
        }
      }
      console.log(
        "Manual QA native viewport and DIR-15 right edge, third and final rows PASS",
      );
      await pages[0]
        .getByRole("button", { name: ru.auth.showPassword, exact: true })
        .click();
      if (
        (await pages[0]
          .getByLabel(ru.auth.password)
          .and(pages[0].locator("input"))
          .getAttribute("type")) !== "text"
      )
        throw new Error("Password visibility failed");
      await pages[0]
        .getByRole("button", { name: ru.auth.hidePassword, exact: true })
        .click();
      for (const page of pages)
        await page
          .getByRole("button", { name: ru.auth.submit, exact: true })
          .click();
      await pages[0].getByText(ru.auth.signedIn, { exact: true }).waitFor();
      await pages[1]
        .getByRole("heading", { name: ru.admin.users, exact: true })
        .waitFor();
      for (const page of pages)
        await page
          .getByRole("button", { name: ru.auth.logout, exact: true })
          .click();
      for (const page of pages)
        await page.getByLabel(ru.auth.email).click({ trial: true });
      console.log(
        "Manual HTTPS stand: real employee/admin login, password visibility and logout PASS",
      );
    }
    console.log(
      "Подготовка 10 объектов. Дождитесь сообщения о готовности стенда.",
    );
    const reserveDemo = await seedDirectorDemo(
      browser,
      director,
      browserPassword,
      proxies[0],
      smoke
        ? async () => {
            await projects.reload();
            console.log("Director tab reloaded during demo initialization");
          }
        : undefined,
    );
    const ready = projects.isClosed() ? await director.newPage() : projects;
    await ready.goto(business + "/projects");
    await ready.getByLabel(ru.projects.search, { exact: true }).waitFor();
    await ready.locator("[data-project-card]").first().waitFor();
    if (smoke) {
      await testCatalog(ready, business);
      await testStorage(ready, business);
      const verifyReturn = await testRequests(ready, business, reserveDemo);
      await testReports(ready, business);
      await testClosure(ready, business);
      if (verifyReturn) await verifyReturn();
      await testLibrary(ready, business);
      if (!process.argv.includes("--director-review")) return;
      // Keep credentials only in memory. Share just the director's disposable business session.
      const state = await director.storageState();
      await browser.close();
      browser = await chromium.launch({
        headless: false,
        args: ["--ignore-certificate-errors-spki-list=" + proxies[0].pin],
      });
      const review = await browser.newContext({
        locale: "ru-KG",
        viewport: null,
        storageState: state,
      });
      await review.addCookies([
        { name: "bc-language", value: "ru", url: business },
        { name: "bc-theme", value: "light", url: business },
      ]);
      const start = await review.newPage();
      await start.goto(business + "/home");
      await start.locator('[data-overview="DIR"]').waitFor();
      console.log("Кабинет директора готов к проверке", business + "/home");
      await new Promise((resolve) => {
        onSignal = resolve;
        process.once("SIGINT", resolve);
        process.once("SIGTERM", resolve);
        browser.once("disconnected", resolve);
        start.once("close", () => resolve());
      });
      return;
    }
    await ready.bringToFront();
    console.log(
      "Локальный HTTPS-стенд открыт: три изолированные сессии. У директора открыт реестр объектов.",
    );
    console.log(
      "Тестовые данные заполнены в форме. Вход выполните кнопкой «Войти».",
    );
    console.log(
      "Для повторного заполнения после выхода нажмите Enter в этом терминале (язык RU).",
    );
    console.log(
      "Закройте все окна или нажмите Ctrl+C: стенд, сертификаты и тестовая база будут удалены.",
    );
    await new Promise((resolve, reject) => {
      onSignal = () => resolve();
      process.once("SIGINT", onSignal);
      process.once("SIGTERM", onSignal);
      browser.once("disconnected", resolve);
      let filling = false;
      onInput = async () => {
        if (filling) return;
        filling = true;
        try {
          await fill();
        } catch (error) {
          reject(error);
        } finally {
          filling = false;
        }
      };
      process.stdin.on("data", onInput);
      process.stdin.resume();
    });
  } finally {
    if (onSignal) {
      process.off("SIGINT", onSignal);
      process.off("SIGTERM", onSignal);
    }
    if (onInput) {
      process.stdin.off("data", onInput);
      process.stdin.pause();
    }
    try {
      await browser?.close();
    } finally {
      try {
        for (const stop of stops.reverse()) await stop();
      } finally {
        for (const proxy of proxies.reverse()) await proxy.close();
      }
    }
  }
}
