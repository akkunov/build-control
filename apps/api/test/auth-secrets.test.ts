import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  hashSecret,
  pkceChallenge,
  randomSecret,
} from "../src/auth/secrets.js";

test("opaque 256-bit secrets and PKCE S256", () => {
  const secret = randomSecret();
  assert.equal(Buffer.from(secret, "base64url").length, 32);
  assert.notEqual(secret, randomSecret());
  assert.match(hashSecret(secret) ?? "", /^[a-f0-9]{64}$/);
  assert.equal(
    pkceChallenge(secret),
    createHash("sha256").update(secret).digest("base64url"),
  );
  assert.equal(hashSecret(""), null);
  assert.equal(hashSecret("a".repeat(44)), null);
  assert.equal(hashSecret("a".repeat(43)), null);
  assert.throws(() => pkceChallenge("invalid"));
});
