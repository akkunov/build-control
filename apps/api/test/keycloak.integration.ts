import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { createOidcProvider } from "../src/auth/oidc-client.js";
import { readOidcSettings } from "../src/auth/oidc-config.js";
import { pkceChallenge, randomSecret } from "../src/auth/secrets.js";

test("real HTTPS Keycloak authorization code and rejection checks", async () => {
  const settings = readOidcSettings(process.env);
  const origin = new URL(settings.issuer).origin;
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  const password = process.env.BC_QA_USER_PASSWORD ?? "";
  if (!password) throw new Error("Missing disposable QA password");
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    const response = await fetch(
      settings.issuer + "/.well-known/openid-configuration",
      { signal: AbortSignal.timeout(1000), redirect: "error" },
    ).catch(() => null);
    if (response?.ok) {
      ready = true;
      break;
    }
    await setTimeout(1000);
  }
  assert.ok(ready, "Keycloak HTTPS discovery unavailable");
  const provider = await createOidcProvider(settings);

  // Test fixture only: emulate the browser's login form over verified TLS.
  // Never follow cross-origin redirects or submit credentials to another host.
  async function authorizationCode() {
    const state = randomSecret();
    const nonce = randomSecret();
    const verifier = randomSecret();
    const redirect = provider.authorize({
      state,
      nonce,
      challenge: pkceChallenge(verifier),
    });
    assert.equal(redirect.origin, origin);
    const jar = new Map<string, string>();

    async function request(url: URL, body?: URLSearchParams) {
      assert.equal(url.origin, origin);
      const headers = new Headers();
      headers.set(
        "cookie",
        [...jar].map(([name, value]) => name + "=" + value).join("; "),
      );
      if (body) headers.set("content-type", "application/x-www-form-urlencoded");
      const response = await fetch(url, {
        method: body ? "POST" : "GET",
        ...(body ? { body } : {}),
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });
      for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(";")[0] ?? "";
        const equals = pair.indexOf("=");
        if (equals > 0) {
          jar.set(pair.slice(0, equals), pair.slice(equals + 1));
        }
      }
      return response;
    }

    const page = await request(redirect);
    assert.equal(page.status, 200, "Expected Keycloak login form");
    const html = await page.text();
    const form = html.match(/<form\b[^>]*\bid="kc-form-login"[^>]*>/i)?.[0];
    const action = form?.match(/\baction="([^"]+)"/i)?.[1];
    assert.ok(action, "Keycloak login form action not found");
    const actionUrl = new URL(action.replaceAll("&amp;", "&"), origin);
    const result = await request(
      actionUrl,
      new URLSearchParams({ username: "qa-user", password }),
    );
    assert.ok([302, 303].includes(result.status), "Expected login redirect");
    const location = result.headers.get("location");
    assert.ok(location, "Missing authorization response");
    const callback = new URL(location);
    const expected = new URL(settings.callbackUrl);
    assert.equal(callback.origin, expected.origin);
    assert.equal(callback.pathname, expected.pathname);
    assert.equal(callback.searchParams.get("state"), state);
    assert.ok(callback.searchParams.has("code"));
    return { callback, checks: { state, nonce, verifier } };
  }

  const valid = await authorizationCode();
  const identity = await provider.exchange(valid.callback, valid.checks);
  assert.equal(identity.issuer, settings.issuer);
  assert.ok(identity.subject);
  await assert.rejects(provider.exchange(valid.callback, valid.checks));

  const nonce = await authorizationCode();
  await assert.rejects(
    provider.exchange(nonce.callback, {
      ...nonce.checks,
      nonce: randomSecret(),
    }),
  );
  const pkce = await authorizationCode();
  await assert.rejects(
    provider.exchange(pkce.callback, {
      ...pkce.checks,
      verifier: randomSecret(),
    }),
  );
  const state = await authorizationCode();
  await assert.rejects(
    provider.exchange(state.callback, {
      ...state.checks,
      state: randomSecret(),
    }),
  );
  const logout = provider.logout();
  assert.equal(logout.origin, origin);
  assert.equal(
    logout.searchParams.get("post_logout_redirect_uri"),
    settings.logoutUrl,
  );
});
