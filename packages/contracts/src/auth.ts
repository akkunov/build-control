import { z } from "zod";

export const adminLogin = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(12).max(128),
});
export const secondFactor = z.strictObject({
  code: z.string().regex(/^[0-9]{6}$/),
});
export const challengeResponse = z.strictObject({
  status: z.literal("MFA_REQUIRED"),
});
export const verifiedSession = z.strictObject({
  authenticated: z.literal(true),
});
export const personalRecovery = z.strictObject({
  userId: z.uuid(),
  confirmed: z.literal(true),
  verified: z.literal(true),
});
export const redeemCode = z.strictObject({
  code: z.string().regex(/^[a-f0-9]{64}$/),
  password: z.string().min(12).max(128),
});
export const issuedCode = redeemCode.pick({ code: true });
export const recoveryComplete = z.strictObject({ ok: z.literal(true) });

// A configured host is a canonical DNS origin, never a request header,
// wildcard, local QA address, credential, subpath or redirect target.
function canonical(value: string) {
  try {
    const u = new URL(value);
    const labels = u.hostname.split(".");
    return (
      u.protocol === "https:" &&
      u.origin === value &&
      u.hostname.length <= 253 &&
      labels.length >= 2 &&
      labels.every((label) =>
        /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label),
      ) &&
      /^[a-z]{2,63}$/.test(labels.at(-1) ?? "") &&
      !u.hostname.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}
export function domainOrigins(
  business: string | undefined,
  admin: string | undefined,
) {
  if (business === undefined && admin === undefined) return undefined;
  if (
    !business ||
    !admin ||
    !canonical(business) ||
    !canonical(admin) ||
    new URL(business).hostname === new URL(admin).hostname
  )
    throw new Error("Invalid authentication origins");
  return { business, admin };
}
