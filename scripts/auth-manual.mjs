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
    const pages = [];
    for (const [i, proxy] of proxies.entries()) {
      const context = await browser.newContext({
        locale: "ru-KG",
        viewport: { width: 1440, height: 960 },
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
      viewport: { width: 1440, height: 960 },
    });
    await director.addCookies([
      { name: "bc-language", value: "ru", url: business },
      { name: "bc-theme", value: "light", url: business },
    ]);
    const projects = await director.newPage();
    await projects.goto(business + "/login");
    await projects.getByLabel(ru.auth.email).fill("rbac-dir@example.invalid");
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
    if (smoke) {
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
      return;
    }
    console.log(
      "Локальный HTTPS-стенд открыт: три изолированные сессии. У директора открыт реестр объектов.",
    );
    console.log(
      "Случайные тестовые данные заполнены в форме. Вход выполните кнопкой «Войти».",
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
