import assert from "node:assert/strict";
import { createHash, X509Certificate } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { request } from "node:http";
import { createServer, get } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { run } from "./process.mjs";

const sessionCookie = "__Secure-build-control.session_token";
const authRoutes = new Map([
  ["/api/v1/auth/login", "POST"],
  ["/api/v1/auth/logout", "POST"],
  ["/api/v1/auth/revoke-all", "POST"],
  ["/api/v1/auth/session", "GET"],
]);

// Disposable QA only. No general-purpose proxy or production TLS setup.
export async function startAuthQaProxy(apiPort, webPort) {
  const directory = await mkdtemp(join(tmpdir(), "bc-auth-tls-"));
  let server;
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
      const auth = authRoutes.get(path);
      const web =
        path === "/login" ||
        path === "/health" ||
        path.startsWith("/_next/static/");
      if (
        (auth && req.method !== auth) ||
        (!auth && (!web || !["GET", "HEAD"].includes(req.method)))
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
      ]) {
        if (req.headers[name] !== undefined) headers[name] = req.headers[name];
      }
      const cookies = (req.headers.cookie ?? "")
        .split(";")
        .map((part) => part.trim())
        .filter((part) =>
          auth
            ? part.startsWith(sessionCookie + "=")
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
  } catch {
    server?.closeAllConnections();
    server?.close();
    await rm(directory, { recursive: true, force: true });
    throw new Error("Disposable HTTPS proxy setup failed");
  }
}

export async function testAuthHttpsBrowser({ origin, pin, cert, password }) {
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
    const context = await browser.newContext();
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
      { name: "bc-theme", value: "light", url: origin },
    ]);
    const page = await context.newPage();
    const auth = ru.auth;
    const email = page.getByLabel(auth.email);
    const secret = page.getByLabel(auth.password);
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
    stage = "incorrect credential";
    await email.fill("e2e@example.invalid");
    await secret.fill("incorrect-test-password");
    await login.click();
    await page.getByRole("alert").filter({ hasText: auth.invalid }).waitFor();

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
    await page.reload();
    await signedIn.waitFor();
    assert.equal(await sessionStatus(), 200);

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
    console.log(
      "HTTPS browser: anonymous, wrong password, login, secure cookie, reload, logout, revoke all and replay PASS",
    );
  } catch {
    // Browser error details can include the input password or session token.
    throw new Error(`HTTPS browser QA failed at stage: ${stage}`);
  } finally {
    await browser.close();
  }
}
