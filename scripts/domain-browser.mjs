import assert from "node:assert/strict";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm, mkdir } from "node:fs/promises";
import { request } from "node:http";
import { createServer, get } from "node:https";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { runPnpm, run, startServer, freeLoopbackPort } from "./process.mjs";
import { newFactorSecret } from "../apps/api/dist/auth/admin-factor.js";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import { onboard } from "./pilot/onboarding.mjs";
import pilot from "./pilot/kok-zhar.json" with { type: "json" };

const key = () => randomBytes(32).toString("hex");
const apiRequire = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
);
const { createOTP } = apiRequire("@better-auth/utils/otp");
const { base32 } = apiRequire("@better-auth/utils/base32");
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const adminPath = "/api/v1/admin-auth/";
const businessPath = "/api/v1/auth/";
const admin = "admin.build.test",
  team = "team.build.test";

async function certificate(openssl) {
  const dir = await mkdtemp(join(tmpdir(), "bc-domain-"));
  try {
    const files = [join(dir, "key.pem"), join(dir, "cert.pem")];
    await run(
      openssl,
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=" + team,
        "-addext",
        `subjectAltName=DNS:${admin},DNS:${team}`,
        "-keyout",
        files[0],
        "-out",
        files[1],
      ],
      { output: "ignore" },
    );
    const [key, cert] = await Promise.all(files.map((f) => readFile(f)));
    const pin = createHash("sha256")
      .update(
        new X509Certificate(cert).publicKey.export({
          type: "spki",
          format: "der",
        }),
      )
      .digest("base64");
    return { key, cert, pin };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
async function post(page, path, body = {}) {
  return page.evaluate(
    async ({ path, body }) =>
      (
        await fetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
      ).status,
    { path, body },
  );
}
async function submit(page, name, path, status) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname === path),
    button(page, name).click(),
  ]);
  assert.equal(response.status(), status, path);
  assert.equal(response.headers()["cache-control"], "no-store");
  return response;
}
async function inspect(page, state) {
  await page.addScriptTag({ path: axe });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 900 });
    const result = await page.evaluate(async () => {
      await document.fonts.ready;
      const audit = await window.axe.run();
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        violations: audit.violations
          .filter((item) => ["serious", "critical"].includes(item.impact))
          .map((item) => item.id),
      };
    });
    assert.deepEqual(
      result,
      { overflow: false, violations: [] },
      state + " " + width + " " + JSON.stringify(result),
    );
    if (process.env.BC_DOMAIN_EVIDENCE) {
      await mkdir(process.env.BC_DOMAIN_EVIDENCE, { recursive: true });
      assert.ok(
        await page
          .locator("input")
          .evaluateAll((inputs) => inputs.every((i) => !i.value)),
      );
      await page.screenshot({
        path: join(process.env.BC_DOMAIN_EVIDENCE, `${state}-${width}.png`),
        fullPage: true,
      });
    }
  }
  console.log("Accessibility and layout", state, "320, 390, 1440");
}

async function exercise(browser, ops, staff, password, device) {
  let phase = "start";
  const errors = [];
  const otp = createOTP(base32.decode(device));
  const email = "staff@build.test";
  const challenge = "__Host-bc-admin-challenge";
  const cookie = "__Secure-build-control-admin.session_token";
  try {
    for (const [language, theme] of [
      ["ky", "dark"],
      ["ru", "dark"],
      ["ky", "light"],
      ["ru", "light"],
    ]) {
      phase = language + "-" + theme;
      const labels = language === "ky" ? ky : ru,
        a = labels.admin,
        auth = labels.auth;
      const context = await browser.newContext();
      context.setDefaultTimeout(12500);
      await context.addCookies(
        [ops, staff].flatMap((url) => [
          { url, name: "bc-language", value: language },
          { url, name: "bc-theme", value: theme },
        ]),
      );
      const adminPage = await context.newPage(),
        user = await context.newPage();
      for (const page of [adminPage, user])
        page.on("pageerror", () => errors.push(phase));
      await adminPage.goto(ops + "/admin");
      await adminPage.locator("[name=email]").fill("operator@build.test");
      await adminPage.locator("[name=password]").fill(password);
      await submit(adminPage, auth.submit, adminPath + "login", 202);
      const field = adminPage.locator("[name=otp]");
      await field.waitFor();
      const cookies = await context.cookies(ops);
      assert.ok(
        cookies.some(
          (c) =>
            c.name === challenge &&
            c.httpOnly &&
            c.secure &&
            c.sameSite === "Strict" &&
            c.domain === admin,
        ),
      );
      assert.ok(!cookies.some((c) => c.name === cookie));
      assert.equal(await post(adminPage, adminPath + "session"), 401);
      assert.equal(await post(adminPage, adminPath + "directory"), 403);
      await inspect(adminPage, "totp-" + phase);
      await user.goto(staff + "/login");
      await button(user, a.recover).click();
      await user.locator("[name=code]").waitFor();
      await inspect(user, "recovery-" + phase);
      if (phase !== "ru-light") {
        await context.close();
        continue;
      }
      phase = "second factor";
      const tick = Math.floor(Date.now() / 30000);
      const valid = await Promise.all(
        [tick - 1, tick, tick + 1].map((step) => otp.hotp(step)),
      );
      const invalid = ["000000", "000001", "000002", "000003"].find(
        (value) => !valid.includes(value),
      );
      await field.fill(invalid);
      await submit(adminPage, a.verifyOtp, adminPath + "verify-totp", 401);
      await adminPage.getByText(a.otpError, { exact: true }).waitFor();
      await field.fill(await otp.hotp(Math.floor(Date.now() / 30000)));
      await submit(adminPage, a.verifyOtp, adminPath + "verify-totp", 200);
      await adminPage
        .getByRole("heading", { name: a.users, exact: true })
        .waitFor();
      const verified = await context.cookies(ops);
      assert.ok(
        verified.some(
          (c) =>
            c.name === cookie &&
            c.httpOnly &&
            c.secure &&
            c.sameSite === "Strict" &&
            c.domain === admin,
        ),
      );
      assert.ok(!verified.some((c) => c.name === challenge));
      assert.ok(!(await context.cookies(staff)).some((c) => c.name === cookie));
      assert.equal(
        await post(adminPage, adminPath + "verify-totp", { code: invalid }),
        401,
      );
      console.log(
        "MFA challenge, rejection, session and cookie isolation verified",
      );
      phase = "verified creation";
      const [tenantId] = await adminPage
        .locator("select#admin-organization")
        .selectOption({ label: pilot.house.company });
      await adminPage.locator("[name=name]").fill("QA Employee");
      await adminPage.locator("[name=email]").fill(email);
      await adminPage.getByLabel(a.eng, { exact: true }).check();
      await adminPage.getByLabel(a.verified, { exact: true }).check();
      const codeField = adminPage.getByLabel(a.code, { exact: true });
      const created = await submit(
        adminPage,
        a.create,
        adminPath + "create-user",
        200,
      );
      const first = await codeField.inputValue();
      assert.ok(/^[0-9a-f]{64}$/.test(first));
      const issue = async () => {
        const entry = adminPage
          .getByRole("listitem")
          .filter({ hasText: email });
        await button(entry, a.selectUser).click();
        await adminPage.getByLabel(a.confirm, { exact: true }).check();
        assert.ok(await button(adminPage, a.issue).isDisabled());
        await adminPage.getByLabel(a.personal, { exact: true }).check();
        await submit(adminPage, a.issue, adminPath + "issue-recovery", 200);
        return codeField.inputValue();
      };
      phase = "personal recovery";
      const { userId } = await created.json();
      assert.ok(userId);
      assert.equal(
        await post(adminPage, adminPath + "issue-recovery", {
          userId,
          confirmed: true,
        }),
        400,
      );
      assert.equal(
        await post(adminPage, adminPath + "issue-recovery", {
          userId,
          verified: true,
        }),
        400,
      );
      const replacement = await issue();
      assert.ok(first !== replacement);
      const updated = key(),
        nextPassword = key();
      assert.equal(
        await post(user, adminPath + "redeem", {
          code: first,
          password: updated,
        }),
        400,
      );
      async function redeem(code, password) {
        await user.locator("[name=code]").fill(code);
        await user.locator("[name=password]").fill(password);
        await user.locator("[name=confirmPassword]").fill(password);
        await submit(user, a.recover, adminPath + "redeem", 200);
        await user.getByText(a.recoveryDone, { exact: true }).waitFor();
        assert.equal(
          await user.evaluate(
            async (path) => (await fetch(path)).status,
            businessPath + "session",
          ),
          401,
        );
      }
      await redeem(replacement, updated);
      assert.equal(
        await post(user, adminPath + "redeem", {
          code: replacement,
          password: key(),
        }),
        400,
      );
      phase = "employee login and revocation";
      async function login(value, status) {
        await user.locator("input[type=email]").fill(email);
        await user.locator("input[type=password]").fill(value);
        await submit(user, auth.submit, businessPath + "login", status);
      }
      await login(updated, 200);
      await button(user, auth.logout).waitFor();
      const fresh = await issue();
      assert.equal(
        await post(user, adminPath + "redeem", {
          code: fresh,
          password: nextPassword,
        }),
        200,
      );
      assert.equal(
        await user.evaluate(
          async (path) => (await fetch(path)).status,
          businessPath + "session",
        ),
        401,
      );
      await user.reload();
      await login(updated, 401);
      await login(nextPassword, 200);
      await button(user, auth.logout).waitFor();
      phase = "pilot onboarding";
      await onboard(browser, adminPage, staff, tenantId);
      phase = "logout";
      await submit(adminPage, auth.logout, adminPath + "logout", 200);
      assert.equal(await post(adminPage, adminPath + "session"), 401);
      for (const page of [adminPage, user])
        assert.ok(
          await page.evaluate(
            () =>
              !localStorage.length &&
              !sessionStorage.length &&
              !location.search &&
              !location.hash,
          ),
        );
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log(
      "Verified personal handoff, supersession, one use, password reset, session revocation and fresh login",
    );
  } catch (error) {
    console.error(
      "Domain browser failed at",
      phase,
      error.name,
      error.stack?.match(
        /(?:domain-browser|onboarding|site)\.mjs:\d+:\d+/,
      )?.[0],
    );
    if (error.name === "AssertionError") throw error;
    throw new Error("Domain browser check failed at " + phase);
  }
}

export async function testDomain(env, openssl) {
  const password = key(),
    factorKey = key(),
    device = newFactorSecret();
  await runPnpm(["--filter", "@build-control/api", "test:domain:db"], {
    env: {
      ...env,
      BC_TEST_ADMIN_PASSWORD: password,
      BC_TEST_FACTOR_KEY: factorKey,
      BC_TEST_DEVICE: device,
    },
  });
  const tls = await certificate(openssl);
  const web = await freeLoopbackPort(),
    identity = await freeLoopbackPort(),
    business = Number(env.API_PORT);
  const proxy = createServer(
    { key: tls.key, cert: tls.cert, minVersion: "TLSv1.2" },
    (req, res) => {
      const path = req.url,
        host = req.headers.host;
      const privileged = host === admin + ":" + port;
      const employee = host === team + ":" + port;
      let target;
      if (
        (privileged || employee) &&
        (path.startsWith("/_next/") ||
          path === (privileged ? "/admin" : "/login") ||
          (employee && ["/projects", "/home"].includes(path.split("?")[0])))
      )
        target = web;
      if (
        privileged &&
        path.startsWith(adminPath) &&
        path !== adminPath + "redeem"
      )
        target = identity;
      if (employee && path === adminPath + "redeem") target = identity;
      if (employee && path.startsWith(businessPath)) target = business;
      if (!target) {
        res.writeHead(404);
        res.end();
        return;
      }
      const headers = { host };
      for (const key of [
        "origin",
        "cookie",
        "content-type",
        "content-length",
        "sec-fetch-site",
        "accept",
      ])
        if (req.headers[key]) headers[key] = req.headers[key];
      const upstream = request(
        { host: "127.0.0.1", port: target, path, method: req.method, headers },
        (r) => {
          res.writeHead(r.statusCode, r.headers);
          r.pipe(res);
        },
      );
      upstream.on("error", () => {
        res.writeHead(502);
        res.end();
      });
      req.pipe(upstream);
    },
  );
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  const { port } = proxy.address();
  const stops = [];
  try {
    const staff = `https://${team}:${port}`,
      ops = `https://${admin}:${port}`;
    const plain = {
      ...process.env,
      NODE_ENV: "production",
      BC_BUSINESS_ORIGIN: staff,
      BC_ADMIN_ORIGIN: ops,
    };
    for (const name of Object.keys(plain))
      if (
        /DATABASE_URL|PASSWORD|SECRET|MFA_KEY|^BC_AUTH_|^AUTH_LOCAL_|^ADMIN_QA_/.test(
          name,
        )
      )
        delete plain[name];
    for (const [mode, serverPort, db] of [
      ["business", business, env.FOUNDATION_TEST_AUTH_DATABASE_URL],
      ["admin", identity, env.FOUNDATION_TEST_IDENTITY_DATABASE_URL],
    ]) {
      const input = {
        ...plain,
        API_HOST: "127.0.0.1",
        API_PORT: String(serverPort),
        DATABASE_URL: env.DATABASE_URL,
        BC_AUTH_MODE: mode,
        BC_AUTH_DATABASE_URL: db,
        BC_AUTH_SECRET: key(),
        ...(mode === "admin" ? { BC_ADMIN_MFA_KEY: factorKey } : {}),
      };
      stops.push(
        await startServer(
          ["dist/bootstrap/main.js"],
          input,
          `http://127.0.0.1:${serverPort}/api/v1/health/live`,
          "apps/api",
        ),
      );
    }
    stops.push(
      await startServer(
        [
          "node_modules/next/dist/bin/next",
          "start",
          "-H",
          "127.0.0.1",
          "-p",
          String(web),
        ],
        plain,
        `http://127.0.0.1:${web}/login`,
        "apps/web",
      ),
    );
    for (const [host, path] of [
      [admin, "/admin"],
      [team, "/login"],
    ]) {
      const status = await new Promise((resolve, reject) =>
        get(
          {
            host: "127.0.0.1",
            port,
            servername: host,
            headers: { host: host + ":" + port },
            path,
            ca: tls.cert,
          },
          (res) => {
            res.resume();
            resolve(res.statusCode);
          },
        ).on("error", reject),
      );
      assert.equal(status, 200);
    }
    for (const [target, path, host, origin, status] of [
      [identity, adminPath + "login", admin, staff, 403],
      [identity, adminPath + "redeem", admin, ops, 403],
      [business, businessPath + "login", admin, staff, 403],
      [identity, businessPath + "login", admin, ops, 404],
      [business, adminPath + "login", team, staff, 404],
      [identity, adminPath + "login", admin, "", 403],
    ]) {
      const actual = await new Promise((resolve, reject) =>
        request(
          {
            host: "127.0.0.1",
            port: target,
            path,
            method: "POST",
            headers: {
              host: host + ":" + port,
              origin,
              "content-type": "application/json",
            },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode);
          },
        )
          .on("error", reject)
          .end("{}"),
      );
      assert.equal(actual, status);
    }
    console.log(
      "TLS names and API host, origin and service boundaries verified",
    );
    const browser = await chromium.launch({
      args: [
        `--ignore-certificate-errors-spki-list=${tls.pin}`,
        "--host-resolver-rules=MAP *.build.test 127.0.0.1",
        "--no-proxy-server",
      ],
    });
    try {
      await exercise(browser, ops, staff, password, device);
    } finally {
      await browser.close();
    }
  } finally {
    proxy.closeAllConnections();
    proxy.close();
    await Promise.all(stops.map((stop) => stop()));
  }
}
