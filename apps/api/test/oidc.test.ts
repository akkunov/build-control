import assert from "node:assert/strict";
import { test } from "node:test";
import { readOidcSettings } from "../src/auth/oidc-config.js";
import { createOidcFlow } from "../src/auth/oidc-flow.js";
import type { OidcProvider } from "../src/auth/oidc-client.js";

const input = {
  OIDC_ISSUER: "https://identity.example.invalid/realms/build-control",
  OIDC_CLIENT_ID: "build-control",
  OIDC_CLIENT_SECRET: "s".repeat(32),
  OIDC_CALLBACK_URL: "https://app.example.invalid/api/v1/auth/callback",
  OIDC_LOGOUT_URL: "https://app.example.invalid/login",
};

test("OIDC settings require HTTPS, exact paths and a confidential client", () => {
  const settings = readOidcSettings(input);
  assert.equal(settings.issuer, input.OIDC_ISSUER);
  const invalid = [
    { OIDC_ISSUER: "http://identity.example.invalid/realms/build-control" },
    { OIDC_ISSUER: "https://identity.example.invalid/realms/a?key=secret" },
    { OIDC_CALLBACK_URL: "https://app.example.invalid/elsewhere" },
    { OIDC_LOGOUT_URL: "https://other.example.invalid/login" },
    { OIDC_CLIENT_SECRET: "short-secret" },
  ];
  for (const change of invalid) {
    assert.throws(
      () => readOidcSettings({ ...input, ...change }),
      /^Error: Invalid OIDC setting: OIDC_[A-Z_]+$/,
    );
  }
});

test("OIDC flow consumes once before exchange and never trusts input roles", async () => {
  const settings = readOidcSettings(input);
  const attempt = {
    state: "state",
    binding: "binding",
    nonce: "nonce",
    challenge: "challenge",
  };
  let consumed = false;
  let exchanges = 0;
  let issued = 0;
  let revoked = false;
  const provider: OidcProvider = {
    authorize(request) {
      assert.equal(request.state, attempt.state);
      return new URL(settings.issuer);
    },
    async exchange(_callback, checks) {
      exchanges++;
      assert.deepEqual(checks, {
        state: attempt.state,
        nonce: attempt.nonce,
        verifier: "verifier",
      });
      return { issuer: settings.issuer, subject: "subject" };
    },
    logout() {
      assert.equal(revoked, true);
      return new URL(settings.issuer);
    },
  };
  const flow = createOidcFlow(settings, provider, {
    async beginLogin() {
      return attempt;
    },
    async consumeLogin(state, binding) {
      if (consumed || state !== attempt.state || binding !== attempt.binding) {
        return null;
      }
      consumed = true;
      return { nonce: attempt.nonce, verifier: "verifier" };
    },
    async issueForVerifiedIdentity(issuer, subject) {
      issued++;
      assert.equal(issuer, settings.issuer);
      assert.equal(subject, "subject");
      return { token: "session", expiresAt: new Date(0) };
    },
    async revoke(token) {
      assert.equal(token, "session");
      revoked = true;
    },
  });
  const started = await flow.begin();
  assert.equal(started.binding, attempt.binding);
  const callback = new URL(settings.callbackUrl);
  callback.search = "?code=code&state=state";
  assert.equal(await flow.complete(callback, "wrong"), null);
  const duplicate = new URL(callback);
  duplicate.searchParams.append("state", "state");
  assert.equal(await flow.complete(duplicate, attempt.binding), null);
  const foreign = new URL(callback);
  foreign.hostname = "other.example.invalid";
  assert.equal(await flow.complete(foreign, attempt.binding), null);
  assert.equal(exchanges, 0);
  assert.equal(issued, 0);
  const session = await flow.complete(callback, attempt.binding);
  assert.equal(session?.token, "session");
  assert.equal(await flow.complete(callback, attempt.binding), null);
  assert.equal(exchanges, 1);
  assert.equal(issued, 1);
  await flow.logout("session");
  assert.equal(revoked, true);
});
