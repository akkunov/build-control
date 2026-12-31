import type { IncomingMessage, ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { personalRecovery } from "@build-control/contracts/auth";
import { clearChallenge, type createAdminFactor } from "./admin-factor.js";
import {
  IdentityDenied,
  type createIdentityLifecycle,
} from "./identity-lifecycle.js";

type Lifecycle = Awaited<ReturnType<typeof createIdentityLifecycle>>;

export function createAdminHttp(
  lifecycle: Lifecycle,
  origin: string,
  domain?: {
    factor: Awaited<ReturnType<typeof createAdminFactor>>;
    recoveryOrigin: string;
  },
) {
  function respond(res: ServerResponse, status: number, body: object) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Correlation-Id", randomUUID());
    res.end(JSON.stringify(body));
  }

  type Operation =
    | "login"
    | "verify-totp"
    | "session"
    | "directory"
    | "create-user"
    | "set-roles"
    | "deactivate"
    | "revoke-user"
    | "issue-recovery"
    | "redeem"
    | "logout";

  return async function handle(
    operation: Operation,
    req: IncomingMessage,
    res: ServerResponse,
    body: unknown,
  ) {
    const expectedOrigin =
      domain && operation === "redeem" ? domain.recoveryOrigin : origin;
    if (
      req.headers.origin !== expectedOrigin ||
      (domain && req.headers.host !== new URL(expectedOrigin).host) ||
      !/^application\/json(?:;\s*charset=utf-8)?$/i.test(
        req.headers["content-type"] ?? "",
      )
    ) {
      return respond(res, 403, { error: "FORBIDDEN" });
    }
    const headers = new Headers({ origin: expectedOrigin });
    if (req.headers.cookie) headers.set("cookie", req.headers.cookie);
    if (
      (operation === "session" || operation === "logout") &&
      !z.strictObject({}).safeParse(body).success
    ) {
      return respond(res, 400, { error: "INVALID_REQUEST" });
    }
    try {
      if (
        domain &&
        operation === "issue-recovery" &&
        !personalRecovery.safeParse(body).success
      )
        return respond(res, 400, { error: "INVALID_REQUEST" });
      if (operation === "create-user") {
        const attestation = z
          .looseObject({ verified: z.literal(true) })
          .safeParse(body);
        if (!attestation.success) {
          return respond(res, 400, { error: "INVALID_REQUEST" });
        }
        const { verified, ...payload } = attestation.data;
        if (verified) {
          return respond(
            res,
            200,
            await lifecycle.createUser(headers, payload),
          );
        }
      }
      if (
        ["set-roles", "deactivate", "revoke-user", "issue-recovery"].includes(
          operation,
        )
      ) {
        const confirmation = z
          .looseObject({ confirmed: z.literal(true) })
          .safeParse(body);
        if (!confirmation.success) {
          return respond(res, 400, { error: "INVALID_REQUEST" });
        }
        const { confirmed, ...payload } = confirmation.data;
        if (confirmed) body = payload;
      }
      switch (operation) {
        case "login": {
          if (domain) {
            res.setHeader("Set-Cookie", await domain.factor.begin(body));
            return respond(res, 202, { status: "MFA_REQUIRED" });
          }
          const cookie = await lifecycle.login(headers, body);
          res.setHeader("Set-Cookie", cookie);
          return respond(res, 200, { authenticated: true });
        }
        case "verify-totp": {
          if (!domain) return respond(res, 404, { error: "NOT_FOUND" });
          const session = await domain.factor.finish(headers, body);
          res.setHeader("Set-Cookie", [session, clearChallenge]);
          return respond(res, 200, { authenticated: true });
        }
        case "session":
          return respond(res, 200, await lifecycle.session(headers));
        case "directory":
          return respond(res, 200, await lifecycle.directory(headers, body));
        case "create-user":
          return respond(res, 400, { error: "INVALID_REQUEST" });
        case "issue-recovery":
          return respond(
            res,
            200,
            await lifecycle.issueRecovery(headers, body),
          );
        case "set-roles":
          await lifecycle.setRoles(headers, body);
          break;
        case "deactivate":
          await lifecycle.deactivate(headers, body);
          break;
        case "revoke-user":
          await lifecycle.revokeUserSessions(headers, body);
          break;
        case "redeem":
          await lifecycle.redeem(headers, body);
          break;
        case "logout":
          await lifecycle.logout(headers);
          res.setHeader(
            "Set-Cookie",
            "__Secure-build-control-admin.session_token=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax",
          );
          break;
      }
      return respond(res, 200, { ok: true });
    } catch (error) {
      if (error instanceof IdentityDenied) {
        if (error.code === "LIMITED") {
          return respond(res, 429, { error: "LIMITED" });
        }
        if (error.code === "BUSY") {
          return respond(res, 409, { error: "BUSY" });
        }
        if (error.code === "INVALID" || operation === "redeem") {
          return respond(res, 400, { error: "INVALID_REQUEST" });
        }
        return respond(
          res,
          operation === "login" ||
            operation === "session" ||
            operation === "verify-totp"
            ? 401
            : 403,
          { error: "DENIED" },
        );
      }
      return respond(res, 503, { error: "UNAVAILABLE" });
    }
  };
}

export type AdminHttp = ReturnType<typeof createAdminHttp>;
