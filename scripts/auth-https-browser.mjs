import assert from "node:assert/strict";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { request } from "node:http";
import { createServer, get, request as httpsRequest } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { run } from "./process.mjs";
import { auditAuthUi } from "./auth-ui-audit.mjs";
import { testAccessBrowser } from "./access-https-browser.mjs";

const sessionCookie = "__Secure-build-control.session_token";
const adminCookie = "__Secure-build-control-admin.session_token";
const adminRoutes = new Map(
  [
    "session",
    "login",
    "logout",
    "directory",
    "create-user",
    "set-roles",
    "deactivate",
    "revoke-user",
    "issue-recovery",
    "redeem",
  ].map((route) => ["/api/v1/admin-auth/" + route, "POST"]),
);
const authRoutes = new Map([
  ["/api/v1/auth/projects/consumption/query", "POST"],
  ["/api/v1/auth/projects/consumption/command", "POST"],
  ["/api/v1/auth/projects/allocations/query", "POST"],
  ["/api/v1/auth/projects/allocations/command", "POST"],
  ["/api/v1/auth/projects/transfers/suppliers", "POST"],
  ["/api/v1/auth/projects/transfers/suppliers/command", "POST"],
  ["/api/v1/auth/projects/transfers/invoices", "POST"],
  ["/api/v1/auth/projects/transfers/invoices/receive", "POST"],
  ["/api/v1/auth/projects/transfers/query", "POST"],
  ["/api/v1/auth/projects/transfers/command", "POST"],
  ["/api/v1/auth/projects/reservations/query", "POST"],
  ["/api/v1/auth/projects/reservations/command", "POST"],
  ["/api/v1/auth/projects/requests/query", "POST"],
  ["/api/v1/auth/projects/requests/command", "POST"],
  ["/api/v1/auth/projects/norms/plan", "POST"],
  ["/api/v1/auth/projects/norms/save-plan", "POST"],
  ["/api/v1/auth/projects/norms/replenishment", "POST"],
  ["/api/v1/auth/projects/norms/consolidated", "POST"],
  ["/api/v1/auth/projects/norms/consolidated/command", "POST"],
  ["/api/v1/auth/projects/norms/fulfillment", "POST"],
  ["/api/v1/auth/projects/norms/fulfillment/start", "POST"],
  ["/api/v1/auth/projects/norms/query", "POST"],
  ["/api/v1/auth/projects/norms/command", "POST"],
  ["/api/v1/auth/projects/delivery", "POST"],
  ["/api/v1/auth/projects/audit/query", "POST"],
  ["/api/v1/auth/projects/reports/query", "POST"],
  ["/api/v1/auth/projects/storage/query", "POST"],
  ["/api/v1/auth/projects/storage/command", "POST"],
  ["/api/v1/auth/catalog/query", "POST"],
  ["/api/v1/auth/catalog/library", "POST"],
  ["/api/v1/auth/catalog/import/preview", "POST"],
  ["/api/v1/auth/catalog/import/apply", "POST"],
  ["/api/v1/auth/catalog/command", "POST"],
  ["/api/v1/auth/projects/query", "POST"],
  ["/api/v1/auth/projects/plans/query", "POST"],
  ["/api/v1/auth/projects/plans/library", "POST"],
  ["/api/v1/auth/projects/plans/command", "POST"],
  ["/api/v1/auth/projects/brigades/command", "POST"],
  ["/api/v1/auth/projects/brigades/query", "POST"],
  ["/api/v1/auth/projects/command", "POST"],
  ["/api/v1/auth/access/scopes", "POST"],
  ["/api/v1/auth/access/directory", "POST"],
  ["/api/v1/auth/access/journal", "POST"],
  ["/api/v1/auth/access/powers", "POST"],
  ["/api/v1/auth/access/assignment", "POST"],
  ["/api/v1/auth/login", "POST"],
  ["/api/v1/auth/logout", "POST"],
  ["/api/v1/auth/revoke-all", "POST"],
  ["/api/v1/auth/change-password", "POST"],
  ["/api/v1/auth/session", "GET"],
]);

// Disposable QA only. No general-purpose proxy or production TLS setup.
export async function startAuthQaProxy(apiPort, webPort, admin = false) {
  const directory = await mkdtemp(join(tmpdir(), "bc-auth-tls-"));
  let server;
  let stage = "OpenSSL certificate generation";
  try {
    const keyFile = join(directory, "key.pem");
    const certFile = join(directory, "cert.pem");
    await run(process.env.BC_QA_OPENSSL || "openssl", [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-keyout",
      keyFile,
      "-out",
      certFile,
    ]);
    stage = "certificate and private key loading";
    const [key, cert] = await Promise.all([
      readFile(keyFile),
      readFile(certFile),
    ]);
    const pin = createHash("sha256")
      .update(
        new X509Certificate(cert).publicKey.export({
          type: "spki",
          format: "der",
        }),
      )
      .digest("base64");

    stage = "TLS server initialization";
    server = createServer({ key, cert, minVersion: "TLSv1.2" }, (req, res) => {
      function reject(status) {
        if (res.headersSent) {
          res.destroy();
          return;
        }
        res.writeHead(status, { "Cache-Control": "no-store" });
        res.end();
      }
      const path = req.url ?? "";
      if (req.headers.host !== `127.0.0.1:${server.address().port}`) {
        reject(403);
        return;
      }
      const attachmentPath =
        !admin &&
        /^\/api\/v1\/auth\/attachments\/[0-9a-f-]{36}\/(?:assignment|submission|defect|stockCase|invoice)\/[0-9a-f-]{36}(\/[0-9a-f-]{36})?$/.exec(
          path,
        );
      const auth = attachmentPath
        ? attachmentPath[1]
          ? "GET"
          : "POST"
        : (admin ? adminRoutes : authRoutes).get(path);
      // Only two business pages accept the scoped closure links. API routes stay exact.
      // Match only page requests without the Flight cache key. Forward the original URL.
      const webPath =
        !admin && req.method === "GET" && req.headers.rsc === "1"
          ? path.replace(/[?&]_rsc=[A-Za-z0-9_-]*$/, "")
          : path;
      const closureLink =
        /^\/(?:storage|requests)\?tenant=[0-9a-f-]{36}&source=[0-9a-f-]{36}&group=(?:COUNT|STOCK|ASSET|HOLD|REQUEST|TRANSIT|EXCEPTION)$/.test(
          webPath,
        );
      const profilePage =
        !admin &&
        /^\/profile(?:\?tenant=[0-9a-f-]{36}&role=(?:BRG|WH))?$/.test(webPath);
      const web =
        profilePage ||
        (!admin &&
          (closureLink ||
            /^\/storage\?tenant=[0-9a-f-]{36}&view=(?:materials|expense)&document=[0-9a-f-]{36}$/.test(
              webPath,
            ) ||
            /^\/audit\?tenant=[0-9a-f-]{36}&q=[0-9a-f-]{36}$/.test(webPath) ||
            /^\/reports\?tenant=[0-9a-f-]{36}(?:&role=(?:ENG|BRG|WH|DIR))?(?:&report=R0[1-6])?$/.test(
              webPath,
            ) ||
            /^\/(?:home|inbox)\?tenant=[0-9a-f-]{36}&role=(?:ENG|BRG|WH)$/.test(
              webPath,
            ) ||
            /^\/brigades\?tenant=[0-9a-f-]{36}&(?:project|crew)=[0-9a-f-]{36}$/.test(
              webPath,
            ) ||
            /^\/storage\?(?:tenant=[0-9a-f-]{36}&)?view=(?:stock|catalog|receipts|reserve|issue|materials|expense|supplies|warehouse|transfers|quarantine|equipment|tools|inventory)(?:&tenant=[0-9a-f-]{36})?$/.test(
              webPath,
            ) ||
            /^\/storage\?tenant=[0-9a-f-]{36}&source=[0-9a-f-]{36}$/.test(
              webPath,
            ) ||
            /^\/storage\?tenant=[0-9a-f-]{36}&view=(?:reserve|issue|transfers|quarantine|equipment|inventory|supplies|tools)&document=[0-9a-f-]{36}$/.test(
              webPath,
            ) ||
            /^\/access\?view=history&tenant=[0-9a-f-]{36}$/.test(webPath) ||
            /^\/projects\?(?:tenant=[0-9a-f-]{36}&)?q=(?:[a-zA-Z0-9+*_.-]|%[a-fA-F0-9]{2})*$/.test(
              webPath,
            ) ||
            /^\/storage\?tenant=[0-9a-f-]{36}&group=COUNT(?:&source=[0-9a-f-]{36})?$/.test(
              webPath,
            ) ||
            /^\/requests\?tenant=[0-9a-f-]{36}&(?:group=TRANSIT|view=register)$/.test(
              webPath,
            ) ||
            /^\/brigades\?(?:tenant=[0-9a-f-]{36}&)?view=(?:journal|work|teams|sites|jobs|crews|mine|acceptance|defects|results|submissions|progress)$/.test(
              webPath,
            ) ||
            /^\/(?:home|access|audit|powers|reports|inbox|catalog|storage|brigades|requests|projects)\?tenant=[0-9a-f-]{36}$/.test(
              webPath,
            ) ||
            /^\/projects\?tenant=[0-9a-f-]{36}&status=CLOSED$/.test(webPath) ||
            /^\/brigades\?tenant=[0-9a-f-]{36}&project=[0-9a-f-]{36}&view=progress$/.test(
              webPath,
            ) ||
            /^\/projects\?tenant=[0-9a-f-]{36}&project=[0-9a-f-]{36}$/.test(
              webPath,
            ))) ||
        webPath === (admin ? "/admin" : "/login") ||
        (!admin &&
          [
            "/access",
            "/audit",
            "/powers",
            "/access?view=history",
            "/requests",
            "/catalog",
            "/storage",
            "/home",
            "/inbox",
            "/audit",
            "/reports",
            "/projects",
            "/brigades",
          ].includes(webPath)) ||
        (!admin &&
          ["/catalog-materials.xlsx", "/catalog-works.xlsx"].includes(path)) ||
        path === "/health" ||
        path.startsWith("/_next/static/");
      // Next's existing language preference action; same-origin page POST only.
      // API allowlists and the separate administrator/business origins stay intact.
      const preferenceAction =
        (profilePage || path === (admin ? "/admin" : "/login")) &&
        req.method === "POST" &&
        typeof req.headers["next-action"] === "string" &&
        req.headers.origin === `https://${req.headers.host}`;
      if (
        (auth && req.method !== auth) ||
        (!auth &&
          (!web ||
            (!preferenceAction && !["GET", "HEAD"].includes(req.method))))
      ) {
        reject(404);
        return;
      }
      const headers = { host: req.headers.host };
      for (const name of [
        "accept",
        "accept-language",
        "content-type",
        "content-length",
        "origin",
        "next-action",
        "next-router-state-tree",
        "rsc",
        "next-url",
      ]) {
        if (req.headers[name] !== undefined) headers[name] = req.headers[name];
      }
      if (attachmentPath)
        for (const name of ["idempotency-key", "x-content-sha256"])
          if (req.headers[name] !== undefined)
            headers[name] = req.headers[name];
      const cookies = (req.headers.cookie ?? "")
        .split(";")
        .map((part) => part.trim())
        .filter((part) =>
          auth
            ? part.startsWith((admin ? adminCookie : sessionCookie) + "=")
            : /^(bc-language|bc-theme)=/.test(part),
        );
      if (cookies.length) headers.cookie = cookies.join("; ");
      const upstream = request(
        {
          hostname: "127.0.0.1",
          port: auth ? apiPort : webPort,
          path,
          method: req.method,
          headers,
          timeout: 10000,
        },
        (response) => {
          const forwarded = { ...response.headers };
          for (const name of [
            "connection",
            "keep-alive",
            "transfer-encoding",
            "upgrade",
            "trailer",
          ]) {
            delete forwarded[name];
          }
          res.writeHead(response.statusCode ?? 502, forwarded);
          response.on("error", () => res.destroy());
          response.pipe(res);
        },
      );
      upstream.on("error", () => reject(502));
      upstream.on("timeout", () => upstream.destroy());
      req.on("error", () => upstream.destroy());
      res.on("close", () => upstream.destroy());
      req.pipe(upstream);
    });
    stage = "loopback listener";
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = `https://127.0.0.1:${server.address().port}`;
    return {
      origin,
      pin,
      cert,
      async close() {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
        await rm(directory, { recursive: true, force: true });
      },
    };
  } catch (error) {
    server?.closeAllConnections();
    server?.close();
    await rm(directory, { recursive: true, force: true });
    throw new Error(
      "Disposable HTTPS proxy setup failed during " +
        stage +
        (error.code ? " (" + error.code + ")" : ""),
    );
  }
}

export async function testAuthHttpsBrowser({
  origin,
  pin,
  cert,
  password,
  accessOnly = false,
}) {
  // Node validates the exact disposable certificate without disabling TLS checks.
  const tlsStatus = await new Promise((resolve, reject) => {
    const connection = get(
      origin + "/api/v1/auth/session",
      { ca: cert },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    connection.on("error", reject);
    connection.setTimeout(5000, () => connection.destroy());
  });
  assert.equal(tlsStatus, 401);
  const browser = await chromium.launch({
    args: [`--ignore-certificate-errors-spki-list=${pin}`],
  });
  let stage = "anonymous";
  try {
    if (accessOnly) {
      stage = "DIR-15";
      await testAccessBrowser(browser, origin, password);
      return;
    }
    const context = await browser.newContext();
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    const page = await context.newPage();
    const auth = ru.auth;
    const email = page.getByLabel(auth.email);
    const secret = page.getByLabel(auth.password).and(page.locator("input"));
    const login = page.getByRole("button", { name: auth.submit });
    const signedIn = page.getByText(auth.signedIn, { exact: true });
    async function sessionStatus() {
      return page.evaluate(async () => {
        const response = await fetch("/api/v1/auth/session", {
          credentials: "same-origin",
          cache: "no-store",
        });
        return response.status;
      });
    }

    assert.equal((await page.goto(origin + "/login"))?.status(), 200);
    assert.equal(await page.evaluate(() => location.protocol), "https:");
    assert.equal(await sessionStatus(), 401);
    stage = "business anonymous UI audit";
    await auditAuthUi(page, origin, "business-anonymous");
    stage = "business field validation UI audit";
    let validationPosts = 0;
    const countValidationPosts = (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/api/v1/auth/login"
      )
        validationPosts += 1;
    };
    page.on("request", countValidationPosts);
    try {
      await auditAuthUi(page, origin, "business-validation");
      assert.equal(validationPosts, 0);
    } finally {
      page.off("request", countValidationPosts);
    }
    stage = "incorrect credential";
    await email.fill("e2e@example.invalid");
    await secret.fill("incorrect-test-password");
    await page
      .getByRole("button", { name: auth.showPassword, exact: true })
      .click();
    assert.equal(await secret.getAttribute("type"), "text");
    await page
      .getByRole("button", { name: auth.hidePassword, exact: true })
      .click();
    assert.equal(await secret.getAttribute("type"), "password");
    await page
      .getByRole("button", { name: auth.showPassword, exact: true })
      .click();
    await login.click();
    await page.getByRole("alert").filter({ hasText: auth.invalid }).waitFor();
    assert.equal(
      await page
        .getByRole("alert")
        .locator('[data-feedback-family="message"]')
        .getAttribute("data-tone"),
      "error",
    );
    assert.equal(await secret.getAttribute("type"), "password");
    assert.equal(await secret.inputValue(), "");
    if (process.env.BC_AUTH_EVIDENCE) {
      await page.screenshot({
        path: join(
          process.env.BC_AUTH_EVIDENCE,
          "business-invalid-ru-light-1440.png",
        ),
        mask: [email, secret],
      });
    }

    stage = "successful sign-in";
    await email.fill("e2e@example.invalid");
    await secret.fill(password);
    await login.click();
    await signedIn.waitFor();
    await page.getByText("Browser QA user", { exact: true }).waitFor();
    assert.equal(await sessionStatus(), 200);
    const cookie = (await context.cookies(origin)).find(
      ({ name }) => name === sessionCookie,
    );
    assert.ok(cookie?.httpOnly && cookie.secure && cookie.path === "/");
    assert.ok(["Lax", "Strict"].includes(cookie.sameSite));
    assert.equal(
      await page.evaluate(
        (name) => document.cookie.includes(name),
        sessionCookie,
      ),
      false,
    );
    stage = "session reload";
    await auditAuthUi(page, origin, "business-authenticated");
    await auditAuthUi(page, origin, "business-password");
    await page.reload();
    await signedIn.waitFor();
    assert.equal(await sessionStatus(), 200);

    stage = "network interruptions and expiry";
    let writes = 0;
    const countWrites = (req) => {
      if (req.method() === "POST") writes++;
    };
    page.on("request", countWrites);
    for (const state of [
      "business-offline",
      "business-connected",
      "business-expired",
    ])
      await auditAuthUi(page, origin, state);
    page.off("request", countWrites);
    assert.equal(writes, 0);
    await signedIn.waitFor();
    stage = "logout and replay";
    await page.getByRole("button", { name: auth.logout }).click();
    await login.waitFor();
    assert.equal(await sessionStatus(), 401);
    assert.ok(
      !(await context.cookies(origin)).some(
        ({ name }) => name === sessionCookie,
      ),
    );
    await context.addCookies([cookie]);
    assert.equal(await sessionStatus(), 401);
    await context.clearCookies({ name: sessionCookie });
    stage = "revoke all and replay";
    await email.fill("e2e@example.invalid");
    await secret.fill(password);
    await login.click();
    await signedIn.waitFor();
    const secondCookie = (await context.cookies(origin)).find(
      ({ name }) => name === sessionCookie,
    );
    assert.ok(secondCookie);
    await page.getByRole("button", { name: auth.revokeAll }).click();
    await login.waitFor();
    assert.equal(await sessionStatus(), 401);
    await context.addCookies([secondCookie]);
    assert.equal(await sessionStatus(), 401);
    await context.clearCookies({ name: sessionCookie });
    // Keep the native login limiter enabled; the preceding three sign-ins
    // share its short window. The persistent per-account cap allows two more.
    await new Promise((resolve) => setTimeout(resolve, 11_000));
    stage = "password change sign-in";
    await email.fill("e2e@example.invalid");
    await secret.fill(password);
    await login.click();
    await signedIn.waitFor();
    const changeCookie = (await context.cookies(origin)).find(
      ({ name }) => name === sessionCookie,
    );
    assert.ok(changeCookie);
    await page
      .getByRole("button", { name: auth.changePassword, exact: true })
      .click();
    const currentPassword = page.locator('input[name="currentPassword"]');
    const newPassword = page.locator('input[name="newPassword"]');
    const confirmPassword = page.locator('input[name="confirmPassword"]');
    const submitChange = page.getByRole("button", {
      name: auth.changePassword,
      exact: true,
    });
    const replacement = randomBytes(24).toString("hex");
    stage = "password confirmation mismatch";
    await currentPassword.fill(password);
    await newPassword.fill(replacement);
    await confirmPassword.fill("incorrect-test-confirmation");
    await submitChange.click();
    await page
      .getByRole("alert")
      .filter({ hasText: auth.passwordMismatch })
      .waitFor();
    stage = "wrong current password";
    await currentPassword.fill("incorrect-test-password");
    await newPassword.fill(replacement);
    await confirmPassword.fill(replacement);
    await submitChange.click();
    await page
      .getByRole("alert")
      .filter({ hasText: auth.invalidCurrent })
      .waitFor();
    assert.equal(await sessionStatus(), 200);
    stage = "successful password change and revoked cookie";
    await currentPassword.fill(password);
    await newPassword.fill(replacement);
    await confirmPassword.fill(replacement);
    await submitChange.click();
    await page.getByText(auth.passwordChanged, { exact: true }).waitFor();
    assert.equal(await sessionStatus(), 401);
    assert.ok(
      !(await context.cookies(origin)).some(
        ({ name }) => name === sessionCookie,
      ),
    );
    await context.addCookies([changeCookie]);
    assert.equal(await sessionStatus(), 401);
    await context.clearCookies({ name: sessionCookie });
    stage = "sign in with new password";
    await email.fill("e2e@example.invalid");
    await secret.fill(replacement);
    await login.click();
    await signedIn.waitFor();
    assert.equal(await sessionStatus(), 200);
    await page.getByRole("button", { name: auth.logout, exact: true }).click();
    await login.waitFor();
    assert.equal(await sessionStatus(), 401);
    console.log(
      "HTTPS browser: anonymous, wrong password, login, secure cookie, reload, logout, revoke all, password change and replay PASS",
    );
    stage = "DIR-15";
    await testAccessBrowser(browser, origin, password);
  } catch {
    // Browser error details can include the input password or session token.
    throw new Error(`HTTPS browser QA failed at stage: ${stage}`);
  } finally {
    await browser.close();
  }
}

export async function testAdminHttpsBrowser({ origin, pin, password, cert }) {
  const browser = await chromium.launch({
    args: [`--ignore-certificate-errors-spki-list=${pin}`],
  });
  let stage = "admin anonymous";
  let lastStatus;
  try {
    // Node must accept the exact disposable certificate independently.
    const tlsStatus = await new Promise((resolve, reject) => {
      const connection = get(origin + "/health", { ca: cert }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      connection.on("error", reject);
      connection.setTimeout(5000, () => connection.destroy());
    });
    assert.equal(tlsStatus, 200);
    const context = await browser.newContext();
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    const page = await context.newPage();
    const a = ru.admin;
    const auth = ru.auth;
    // Record status only; never emit request/response content or cookies.
    async function submit(operation, button) {
      lastStatus = undefined;
      const [response] = await Promise.all([
        page.waitForResponse(
          (candidate) =>
            candidate.url() === origin + "/api/v1/admin-auth/" + operation &&
            candidate.request().method() === "POST",
        ),
        button.click(),
      ]);
      lastStatus = response.status();
      assert.equal(lastStatus, 200);
    }
    async function status(operation, payload = {}) {
      return page.evaluate(
        async ({ operation, payload }) => {
          const response = await fetch("/api/v1/admin-auth/" + operation, {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          return response.status;
        },
        { operation, payload },
      );
    }
    assert.equal((await page.goto(origin + "/admin"))?.status(), 200);
    assert.equal(await status("session"), 401);
    assert.equal(await status("directory"), 403);
    assert.equal(await status("create-user"), 400);
    assert.equal(
      await status("create-user", {
        verified: true,
        email: "anonymous@example.invalid",
        displayName: "Anonymous QA",
        tenantId: "00000000-0000-4000-8000-000000000001",
        roles: ["ENG"],
      }),
      403,
    );
    assert.equal(
      await page.evaluate(
        async () => (await fetch("/api/v1/auth/session")).status,
      ),
      404,
    );
    stage = "administrator sign-in";
    await auditAuthUi(page, origin, "admin-anonymous");
    await auditAuthUi(page, origin, "admin-recovery");
    await page.getByLabel(auth.email).fill("admin-qa@example.invalid");
    await page
      .getByLabel(auth.password)
      .and(page.locator("input"))
      .fill(password);
    await page.getByRole("button", { name: auth.submit, exact: true }).click();
    await page.getByRole("heading", { name: a.users, exact: true }).waitFor();
    assert.equal(await status("session"), 200);
    const cookie = (await context.cookies(origin)).find(
      ({ name }) => name === adminCookie,
    );
    assert.ok(cookie?.httpOnly && cookie.secure && cookie.path === "/");
    assert.ok(["Lax", "Strict"].includes(cookie.sameSite));
    assert.equal(
      (await context.cookies(origin)).some(
        ({ name }) => name === sessionCookie,
      ),
      false,
    );
    const crossOrigin = await new Promise((resolve, reject) => {
      const connection = httpsRequest(
        origin + "/api/v1/admin-auth/directory",
        {
          ca: cert,
          method: "POST",
          headers: {
            origin: "https://other.invalid",
            cookie: adminCookie + "=" + cookie.value,
            "content-type": "application/json",
            "content-length": 2,
          },
        },
        (response) => {
          response.resume();
          resolve(response.statusCode);
        },
      );
      connection.on("error", reject);
      connection.setTimeout(5000, () => connection.destroy());
      connection.end("{}");
    });
    assert.equal(crossOrigin, 403);
    stage = "administrator authenticated UI audit";
    await auditAuthUi(page, origin, "admin-authenticated");
    stage = "real directory denial";
    await auditAuthUi(page, origin, "admin-denied");
    stage = "create user: select organization";
    const tenant = page.getByRole("combobox", {
      name: a.organization,
      exact: true,
    });
    await tenant.selectOption({ label: "Browser QA organization" });
    stage = "create user: fill required fields";
    // The DS label includes a visual asterisk. Accessible role/name omits it.
    await page
      .getByRole("textbox", { name: a.name, exact: true })
      .fill("Admin browser QA");
    await page
      .getByRole("textbox", { name: auth.email, exact: true })
      .fill("admin-browser-user@example.invalid");
    stage = "create user: role and attestation";
    await page.getByRole("checkbox", { name: a.eng, exact: true }).check();
    await page.getByRole("checkbox", { name: a.verified, exact: true }).check();
    stage = "create user: HTTP response";
    await submit(
      "create-user",
      page.getByRole("button", { name: a.create, exact: true }),
    );
    stage = "create user: display one-time code";
    const code = await page
      .getByRole("textbox", { name: a.code, exact: true })
      .inputValue();
    assert.ok(/^[a-f0-9]{64}$/.test(code), "Expected opaque code");
    stage = "role assignment";
    const row = page
      .getByRole("listitem")
      .filter({ hasText: "admin-browser-user@example.invalid" });
    await row.getByRole("button", { name: a.selectUser }).click();
    const editor = page
      .getByRole("heading", { name: "Admin browser QA", exact: true })
      .locator("..");
    await editor.getByLabel(a.eng, { exact: true }).uncheck();
    await editor.getByLabel(a.wh, { exact: true }).check();
    await editor.getByLabel(a.confirm, { exact: true }).check();
    await submit(
      "set-roles",
      editor.getByRole("button", { name: a.roleChange, exact: true }),
    );
    await row.getByText(a.wh, { exact: true }).waitFor();
    stage = "logout and recovery";
    await page.getByRole("button", { name: auth.logout, exact: true }).click();
    await page.getByRole("button", { name: a.recover, exact: true }).click();
    const newPassword = randomBytes(24).toString("hex");
    stage = "recovery: fill required fields";
    await page.getByRole("textbox", { name: a.code, exact: true }).fill(code);
    await page.getByLabel(a.newPassword).fill(newPassword);
    stage = "recovery: HTTP response";
    await submit(
      "redeem",
      page.getByRole("button", { name: a.recover, exact: true }),
    );
    await page.getByText(a.recoveryDone, { exact: true }).waitFor();
    assert.equal(await status("session"), 401);
    assert.equal(await status("redeem", { code, password: newPassword }), 400);
    assert.equal(await status("directory"), 403);
    stage = "administrator revocation and deactivation";
    await page.getByLabel(auth.email).fill("admin-qa@example.invalid");
    await page
      .getByLabel(auth.password)
      .and(page.locator("input"))
      .fill(password);
    await page.getByRole("button", { name: auth.submit, exact: true }).click();
    await page.getByRole("heading", { name: a.users, exact: true }).waitFor();
    await tenant.selectOption({ label: "Browser QA organization" });
    await row.getByRole("button", { name: a.selectUser }).click();
    await editor.getByLabel(a.confirm, { exact: true }).check();
    stage = "issue replacement recovery code";
    await submit(
      "issue-recovery",
      editor.getByRole("button", { name: a.issue, exact: true }),
    );
    const secondCode = await page
      .getByLabel(a.code, { exact: true })
      .inputValue();
    assert.ok(/^[a-f0-9]{64}$/.test(secondCode));
    await page.getByRole("button", { name: a.clearCode, exact: true }).click();
    await row.getByRole("button", { name: a.selectUser }).click();
    await editor.getByLabel(a.confirm, { exact: true }).check();
    stage = "revoke user sessions";
    await submit(
      "revoke-user",
      editor.getByRole("button", { name: a.revoke, exact: true }),
    );
    await row.getByRole("button", { name: a.selectUser }).click();
    await editor.getByLabel(a.confirm, { exact: true }).check();
    stage = "deactivate user";
    // Keep another tab open with the previously eligible target selected.
    const stale = await context.newPage();
    await stale.goto(origin + "/admin");
    await stale
      .getByRole("listitem")
      .filter({ hasText: "admin-browser-user@example.invalid" })
      .getByRole("button", { name: a.selectUser })
      .click();
    await stale.getByLabel(a.confirm, { exact: true }).check();
    await submit(
      "deactivate",
      editor.getByRole("button", { name: a.deactivate, exact: true }),
    );
    await row.getByText(a.inactive, { exact: true }).waitFor();
    stage = "forbidden operation with live administrator session";
    const [denial] = await Promise.all([
      stale.waitForResponse(origin + "/api/v1/admin-auth/revoke-user"),
      stale.getByRole("button", { name: a.revoke, exact: true }).click(),
    ]);
    assert.equal(denial.status(), 403);
    assert.deepEqual(await denial.json(), { error: "DENIED" });
    await stale
      .getByRole("heading", { name: auth.deniedTitle, exact: true })
      .waitFor();
    assert.equal(await stale.getByRole("listitem").count(), 0);
    assert.equal(await status("session"), 200);
    await stale.getByRole("button", { name: auth.home, exact: true }).click();
    await stale
      .getByRole("listitem")
      .filter({ hasText: "admin-browser-user@example.invalid" })
      .getByText(a.inactive, { exact: true })
      .waitFor();
    await stale.close();
    console.log(
      "HTTPS 403 for deactivated target, live session and directory recheck PASS",
    );
    await page.getByRole("button", { name: auth.logout, exact: true }).click();
    await page
      .getByRole("button", { name: auth.submit, exact: true })
      .waitFor();
    assert.equal(
      await status("redeem", { code: secondCode, password: newPassword }),
      400,
    );
    await context.close();
    console.log(
      "HTTPS admin browser: session isolation, create user, roles, logout, recovery, revocation, deactivation and replay PASS",
    );
  } catch {
    throw new Error(
      "Admin browser QA failed at " +
        stage +
        (lastStatus === undefined
          ? ""
          : " (last HTTP status " + lastStatus + ")"),
    );
  } finally {
    await browser.close();
  }
}
