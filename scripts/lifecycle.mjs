import { request } from "node:https";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { chromium } from "playwright";
import { createRequire } from "node:module";
const { Client } = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
)("pg");

export async function testLifecycle(
  { origin, cert, pin },
  password,
  connectionString,
  assurance,
) {
  const url = new URL(connectionString);
  assert.equal(url.hostname, "127.0.0.1");
  assert.match(url.pathname, /^\/foundation_test_[a-f0-9]{16}$/);
  const db = new Client({ connectionString });
  const browser = await chromium.launch({
    args: ["--ignore-certificate-errors-spki-list=" + pin],
  });
  try {
    await db.connect();
    await db.query("SET default_transaction_read_only=on");
    assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
    async function api(context, route, data) {
      const session = (await context.cookies(origin)).find(
        (c) => c.name === "__Secure-build-control.session_token",
      );
      assert.ok(
        session?.secure && session.httpOnly,
        "Missing lifecycle session",
      );
      const payload = data ? JSON.stringify(data) : undefined;
      return new Promise((resolve, reject) => {
        const req = request(
          origin + "/api/v1/auth/" + route,
          {
            method: payload ? "POST" : "GET",
            ca: cert,
            headers: {
              origin,
              cookie: session.name + "=" + session.value,
              ...(payload
                ? {
                    "content-type": "application/json",
                    "content-length": Buffer.byteLength(payload),
                  }
                : {}),
            },
          },
          (response) => {
            let raw = "";
            response.setEncoding("utf8");
            response.on("data", (part) => {
              raw += part;
            });
            response.on("error", reject);
            response.on("end", () => {
              try {
                resolve({ status: response.statusCode, body: JSON.parse(raw) });
              } catch {
                reject(
                  Error(
                    "Lifecycle response " +
                      route +
                      " HTTP " +
                      response.statusCode,
                  ),
                );
              }
            });
          },
        );
        req.on("error", reject);
        req.setTimeout(15000, () => req.destroy(Error("Timeout on " + route)));
        req.end(payload);
      });
    }
    async function signIn(context, email) {
      await context.addCookies([
        { name: "bc-language", value: "ru", url: origin },
      ]);
      const leader = await context.newPage();
      await leader.goto(origin + "/login");
      await leader.getByLabel(ru.auth.email).fill(email);
      for (let i = 0; i < 4; i++) {
        await leader
          .getByLabel(ru.auth.password)
          .and(leader.locator("input"))
          .fill(password);
        const [login] = await Promise.all([
          leader.waitForResponse(origin + "/api/v1/auth/login"),
          leader
            .getByRole("button", { name: ru.auth.submit, exact: true })
            .click(),
        ]);
        if (login.status() !== 429) {
          assert.equal(login.status(), 200);
          break;
        }
        await delay(11000);
      }
      await leader.getByText(ru.auth.signedIn, { exact: true }).waitFor();
    }

    const roles = {};
    const ids = new Set();
    let tenant;
    for (const name of ["dir", "eng", "brg", "wh", "wh-central"]) {
      const context = await browser.newContext({ locale: "ru-KG" });
      await signIn(context, "rbac-" + name + "@example.invalid");
      const session = await api(context, "session");
      assert.equal(session.status, 200);
      const member = session.body.principal.memberships[0];
      tenant ??= member.tenantId;
      assert.equal(member.tenantId, tenant);
      assert.ok(
        member.roles.some((r) => r.role === name.split("-")[0].toUpperCase()),
      );
      const cookie = (await context.cookies(origin)).find(
        (c) => c.name === "__Secure-build-control.session_token",
      );
      assert.ok(!ids.has(cookie.value));
      ids.add(cookie.value);
      roles[name] = context;
    }
    assert.equal(ids.size, 5);
    console.log("LC sessions DIR ENG BRG WH + independent central WH PASS");
    async function send(role, route, body = {}, expected = 200) {
      const data = { tenantId: tenant, ...body };
      if (
        route === "access/assignment" ||
        (route.endsWith("/command") && !route.includes("consumption"))
      )
        data.commandKey ??= randomUUID();
      for (let i = 0; ; i++) {
        const response = await api(roles[role], route, data);
        if (response.status === 429 && i < 3) {
          await delay(11000);
          continue;
        }
        assert.equal(
          response.status,
          expected,
          [
            role,
            route,
            body.kind,
            expected,
            response.status,
            response.body.error,
          ].join(" "),
        );
        return response.body;
      }
    }
    const read = async (sql, params = []) =>
      (await db.query(sql, [tenant, ...params])).rows;
    const { exercise } = await import("./lifecycle-flow.mjs");
    const projectId = await exercise(
      send,
      read,
      randomUUID,
      roles.dir.pages()[0],
      origin,
      tenant,
      roles,
    );
    if (assurance) {
      const { benchmark } = await import("./assurance.mjs");
      await benchmark(
        (route, data) =>
          api(roles.dir, "projects/" + route, { tenantId: tenant, ...data }),
        projectId,
      );
    }
  } finally {
    await browser.close();
    await db.end();
  }
}
