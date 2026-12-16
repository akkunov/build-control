import { createHash, randomBytes } from "node:crypto";

export function randomSecret() {
  return randomBytes(32).toString("base64url");
}

export function hashSecret(value: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  const bytes = Buffer.from(value, "base64url");
  if (bytes.length !== 32 || bytes.toString("base64url") !== value) return null;
  return createHash("sha256").update(value, "ascii").digest("hex");
}

export function pkceChallenge(verifier: string) {
  if (!hashSecret(verifier)) throw new Error("Invalid PKCE verifier");
  return createHash("sha256").update(verifier, "ascii").digest("base64url");
}
