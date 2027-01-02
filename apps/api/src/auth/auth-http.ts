import { readPowers } from "../modules/access/powers.js";
import { readJournal } from "../modules/audit/export.js";
import {
  readConsumption,
  writeConsumption,
} from "../modules/consumption/service.js";
import {
  readAllocations,
  writeAllocations,
} from "../modules/allocations/service.js";
import {
  readSuppliers,
  writeSupplier,
} from "../modules/transfers/suppliers.js";
import { readInvoices, receiveInvoice } from "../modules/transfers/invoices.js";
import { readTransfers, writeTransfers } from "../modules/transfers/service.js";
import {
  readReservations,
  writeReservations,
} from "../modules/reservations/service.js";
import { readRequests, writeRequests } from "../modules/requests/service.js";
import {
  readPlanNeeds,
  writePlanNeeds,
  writeReplenishment,
} from "../modules/norms/plan.js";
import {
  readConsolidated,
  writeConsolidated,
} from "../modules/norms/consolidated.js";
import {
  readFulfillment,
  startTracking,
} from "../modules/norms/fulfillment.js";
import { readNorms, writeNorms } from "../modules/norms/service.js";
import { delivery } from "../modules/delivery/service.js";
import { auditResponse } from "../modules/audit/document-export.js";
import { readReports } from "../modules/reports/service.js";
import { readStorage, writeStorage } from "../modules/storage/service.js";
import { readCatalog, writeCatalog } from "../modules/catalog/service.js";
import { readLibrary } from "../modules/catalog/library-service.js";
import { previewFill, applyFill } from "../modules/catalog/fill-service.js";
import { readBrigades, writeBrigade } from "../modules/projects/brigades.js";
import { readPlan, writePlan } from "../modules/projects/plans.js";
import { readWorkLibrary } from "../modules/projects/work-library-service.js";
import { readProjects, writeProject } from "../modules/projects/service.js";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import type { PrismaClient } from "../generated/prisma/client.js";
import {
  createBetterAuth,
  getAuthenticatedPrincipal,
  getAuthenticatedSession,
} from "./better-auth.js";
import { revokeOwnSessions } from "./revoke-sessions.js";
import { createLoginLimiter } from "./login-limit.js";
import { tryIdentityLock } from "./identity-lock.js";
import { changeOwnPassword } from "./change-password.js";
import {
  type CommandErrorCode,
  assignmentSchema,
  powersRequest,
  auditRequest,
  directoryRequest,
  directoryResponse,
  scopeRequest,
  scopeResponse,
} from "@build-control/contracts/access";
import {
  directory,
  changeAssignment,
  scopedResources,
  AccessError,
} from "../modules/access/service.js";

import {
  uploadAttachment,
  downloadAttachment,
  type ResolveParent,
} from "../modules/attachments/service.js";
import {
  InvalidAttachment,
  type MediaType,
} from "../modules/attachments/content.js";
const attachmentMedia = z.enum(["image/jpeg", "image/png", "application/pdf"]);
const attachmentId = z.uuid().toLowerCase();
const parentPath = z.object({
  tenantId: attachmentId,
  kind: z.enum([
    "submission",
    "defect",
    "variance",
    "assignment",
    "stockCase",
    "invoice",
  ]),
  parentId: attachmentId,
});
const cookieName = "__Secure-build-control.session_token";
const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(12).max(128),
});

const passwordChangeSchema = z
  .strictObject({
    currentPassword: z.string().min(12).max(128),
    newPassword: z.string().min(12).max(128),
  })
  .refine((value) => value.currentPassword !== value.newPassword);

function respond(res: ServerResponse, status: number, body: object) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function sessionHeaders(req: IncomingMessage) {
  const headers = new Headers();
  const matches = (req.headers.cookie ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${cookieName}=`));
  const cookie = matches[0];
  if (matches.length === 1 && cookie && cookie.length <= 4096) {
    headers.set("cookie", cookie);
  }
  return headers;
}

function sessionCookie(response: Response) {
  const cookies = response.headers
    .getSetCookie()
    .filter((value) => value.startsWith(`${cookieName}=`));
  const cookie = cookies[0];
  if (
    cookies.length !== 1 ||
    !cookie ||
    !/;\s*HttpOnly\b/i.test(cookie) ||
    !/;\s*Secure\b/i.test(cookie) ||
    !/;\s*Path=\/(?:;|$)/i.test(cookie) ||
    !/;\s*SameSite=(?:Lax|Strict)(?:;|$)/i.test(cookie) ||
    /;\s*Domain=/i.test(cookie)
  ) {
    return null;
  }
  return cookie;
}

// Only explicit application operations are exposed by the optional controller.
// No raw Better Auth response or generic handler is forwarded to clients.
export function createAuthHttp(
  db: PrismaClient,
  settings: { origin: string; secret: string },
  attachmentPolicy?: {
    resolve: ResolveParent;
    maxBytes: number;
    mediaTypes: readonly MediaType[];
  },
) {
  const auth = createBetterAuth(db, settings);
  const allowLogin = createLoginLimiter(db, settings.secret);
  const allowPasswordChange = createLoginLimiter(
    db,
    settings.secret,
    "password-change",
  );
  const origin = settings.origin;

  function trustedJson(req: IncomingMessage) {
    return (
      req.headers.origin === origin &&
      /^application\/json(?:;\s*charset=utf-8)?$/i.test(
        req.headers["content-type"] ?? "",
      )
    );
  }

  async function postNative(
    path: "sign-in/email" | "sign-out",
    body: object,
    headers: Headers,
  ) {
    headers.set("origin", origin);
    headers.set("content-type", "application/json");
    return auth.handler(
      new Request(`${origin}/api/v1/auth/${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
    );
  }

  function clearSessionCookie(res: ServerResponse) {
    res.setHeader(
      "Set-Cookie",
      `${cookieName}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`,
    );
  }

  // Bound in-flight file buffers per API runtime, including slow responses.
  let activeTransfers = 0;
  return {
    async attachment(
      req: IncomingMessage,
      res: ServerResponse,
      params: unknown,
      operation: "upload" | "download",
    ) {
      const correlationId = randomUUID();
      res.setHeader("X-Correlation-Id", correlationId);
      res.setHeader("Cache-Control", "private, no-store");
      const fail = (status: number, error: CommandErrorCode) =>
        respond(res, status, { error, correlationId });
      if (operation === "upload" && req.headers.origin !== origin)
        return fail(403, "FORBIDDEN");
      let reserved = false;
      let completed = false;
      let closed = res.destroyed;
      const release = () => {
        if (reserved && completed && closed) {
          reserved = false;
          activeTransfers--;
        }
      };
      res.once("close", () => {
        closed = true;
        release();
      });
      try {
        const session = await getAuthenticatedSession(
          auth,
          db,
          sessionHeaders(req),
        );
        if (!session) return fail(401, "UNAUTHORIZED");
        const path = parentPath.safeParse(params);
        if (!path.success) return fail(422, "INVALID_REQUEST");
        if (!attachmentPolicy) return fail(404, "TARGET_UNAVAILABLE");
        if (closed || activeTransfers >= 4) return fail(503, "UNAVAILABLE");
        activeTransfers++;
        reserved = true;
        const identity = {
          actorId: session.principal.id,
          sessionId: session.sessionId,
        };
        const { tenantId, kind, parentId } = path.data;
        const parent = { kind, id: parentId };
        if (operation === "download") {
          const fileId = z.object({ attachmentId }).safeParse(params);
          if (!fileId.success) return fail(422, "INVALID_REQUEST");
          const file = await downloadAttachment(
            db,
            attachmentPolicy.resolve,
            identity,
            tenantId,
            parent,
            fileId.data.attachmentId,
          );
          res.setHeader("Content-Disposition", "attachment");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Content-Type", file.media_type);
          res.end(file.content);
          return;
        }
        const meta = z
          .object({
            commandKey: attachmentId,
            sha256: z.string().regex(/^[a-f0-9]{64}$/),
            mediaType: attachmentMedia,
            size: z
              .string()
              .regex(/^[1-9][0-9]*$/)
              .transform(Number),
          })
          .safeParse({
            commandKey: req.headers["idempotency-key"],
            sha256: req.headers["x-content-sha256"],
            mediaType: req.headers["content-type"],
            size: req.headers["content-length"],
          });
        if (!meta.success || req.headers["content-encoding"])
          return fail(422, "INVALID_REQUEST");
        const result = await uploadAttachment(
          db,
          attachmentPolicy.resolve,
          identity,
          { ...meta.data, correlationId, tenantId, parent },
          req,
          attachmentPolicy,
        );
        return respond(res, 200, result);
      } catch (error) {
        if (error instanceof AccessError) return fail(error.status, error.code);
        if (error instanceof InvalidAttachment)
          return fail(422, "INVALID_REQUEST");
        return fail(503, "UNAVAILABLE");
      } finally {
        completed = true;
        release();
      }
    },
    async access(
      req: IncomingMessage,
      res: ServerResponse,
      body: unknown,
      operation:
        | "powers"
        | "journal"
        | "directory"
        | "assignment"
        | "scopes"
        | "catalog"
        | "library"
        | "fillPreview"
        | "fillCommand"
        | "consumption"
        | "consumptionCommand"
        | "allocations"
        | "allocationsCommand"
        | "transfers"
        | "transfersCommand"
        | "reservations"
        | "reservationsCommand"
        | "requests"
        | "requestsCommand"
        | "planNeeds"
        | "planNeedsCommand"
        | "replenishment"
        | "consolidated"
        | "consolidatedCommand"
        | "suppliers"
        | "supplierCommand"
        | "invoices"
        | "receiveInvoice"
        | "fulfillment"
        | "startTracking"
        | "norms"
        | "normsCommand"
        | "delivery"
        | "audit"
        | "reports"
        | "storage"
        | "storageCommand"
        | "catalogCommand"
        | "projects"
        | "projectCommand"
        | "plans"
        | "workLibrary"
        | "planCommand"
        | "brigadeQuery"
        | "brigadeCommand",
    ) {
      const correlationId = randomUUID();
      res.setHeader("X-Correlation-Id", correlationId);
      const fail = (status: number, error: CommandErrorCode) =>
        respond(res, status, { error, correlationId });
      if (!trustedJson(req)) return fail(403, "FORBIDDEN");
      try {
        const session = await getAuthenticatedSession(
          auth,
          db,
          sessionHeaders(req),
        );
        if (!session) return fail(401, "UNAUTHORIZED");
        const id = {
          actorId: session.principal.id,
          sessionId: session.sessionId,
        };
        if (operation === "plans")
          return respond(res, 200, await readPlan(db, id, body));
        if (operation === "workLibrary")
          return respond(res, 200, await readWorkLibrary(db, id, body));
        if (operation === "brigadeQuery")
          return respond(res, 200, await readBrigades(db, id, body));
        if (operation === "brigadeCommand")
          return respond(
            res,
            200,
            await writeBrigade(db, id, body, correlationId),
          );
        if (operation === "planCommand")
          return respond(
            res,
            200,
            await writePlan(db, id, body, correlationId),
          );
        if (operation === "consumption")
          return respond(res, 200, await readConsumption(db, id, body));
        if (operation === "consumptionCommand")
          return respond(
            res,
            200,
            await writeConsumption(db, id, body, correlationId),
          );
        if (operation === "allocations")
          return respond(res, 200, await readAllocations(db, id, body));
        if (operation === "allocationsCommand")
          return respond(
            res,
            200,
            await writeAllocations(db, id, body, correlationId),
          );
        if (operation === "transfers")
          return respond(res, 200, await readTransfers(db, id, body));
        if (operation === "transfersCommand")
          return respond(
            res,
            200,
            await writeTransfers(db, id, body, correlationId),
          );
        if (operation === "reservations")
          return respond(res, 200, await readReservations(db, id, body));
        if (operation === "reservationsCommand")
          return respond(
            res,
            200,
            await writeReservations(db, id, body, correlationId),
          );
        if (operation === "requests")
          return respond(res, 200, await readRequests(db, id, body));
        if (operation === "requestsCommand")
          return respond(
            res,
            200,
            await writeRequests(db, id, body, correlationId),
          );
        if (operation === "planNeeds")
          return respond(res, 200, await readPlanNeeds(db, id, body));
        if (operation === "suppliers")
          return respond(res, 200, await readSuppliers(db, id, body));
        if (operation === "supplierCommand")
          return respond(
            res,
            200,
            await writeSupplier(db, id, body, correlationId),
          );
        if (operation === "invoices")
          return respond(res, 200, await readInvoices(db, id, body));
        if (operation === "receiveInvoice")
          return respond(
            res,
            200,
            await receiveInvoice(db, id, body, correlationId),
          );
        if (operation === "fulfillment")
          return respond(res, 200, await readFulfillment(db, id, body));
        if (operation === "startTracking")
          return respond(
            res,
            200,
            await startTracking(db, id, body, correlationId),
          );
        if (operation === "consolidated")
          return respond(res, 200, await readConsolidated(db, id, body));
        if (operation === "consolidatedCommand")
          return respond(
            res,
            200,
            await writeConsolidated(db, id, body, correlationId),
          );
        if (operation === "replenishment")
          return respond(
            res,
            200,
            await writeReplenishment(db, id, body, correlationId),
          );
        if (operation === "planNeedsCommand")
          return respond(
            res,
            200,
            await writePlanNeeds(db, id, body, correlationId),
          );
        if (operation === "norms")
          return respond(res, 200, await readNorms(db, id, body));
        if (operation === "normsCommand")
          return respond(
            res,
            200,
            await writeNorms(db, id, body, correlationId),
          );
        if (operation === "delivery")
          return respond(res, 200, await delivery(db, id, body, correlationId));
        if (operation === "audit")
          return respond(res, 200, await auditResponse(db, id, body));
        if (operation === "reports")
          return respond(res, 200, await readReports(db, id, body));
        if (operation === "storage")
          return respond(res, 200, await readStorage(db, id, body));
        if (operation === "storageCommand")
          return respond(
            res,
            200,
            await writeStorage(db, id, body, correlationId),
          );
        if (operation === "library")
          return respond(res, 200, await readLibrary(db, id, body));
        if (operation === "fillPreview")
          return respond(res, 200, await previewFill(db, id, body));
        if (operation === "fillCommand")
          return respond(
            res,
            200,
            await applyFill(db, id, body, correlationId),
          );
        if (operation === "catalog")
          return respond(res, 200, await readCatalog(db, id, body));
        if (operation === "catalogCommand")
          return respond(
            res,
            200,
            await writeCatalog(db, id, body, correlationId),
          );
        if (operation === "projects")
          return respond(res, 200, await readProjects(db, id, body));
        if (operation === "projectCommand")
          return respond(
            res,
            200,
            await writeProject(db, id, body, correlationId),
          );
        if (operation === "scopes") {
          const parsed = scopeRequest.safeParse(body);
          if (!parsed.success) return fail(422, "INVALID_REQUEST");
          const { tenantId, kind, id: resource, after } = parsed.data;
          return respond(
            res,
            200,
            scopeResponse.parse(
              await scopedResources(db, id, tenantId, kind, resource, after),
            ),
          );
        }
        if (operation === "powers") {
          const parsed = powersRequest.safeParse(body);
          if (!parsed.success) return fail(422, "INVALID_REQUEST");
          return respond(res, 200, await readPowers(db, id, parsed.data));
        }
        if (operation === "journal") {
          const parsed = auditRequest.safeParse(body);
          if (!parsed.success) return fail(422, "INVALID_REQUEST");
          return respond(res, 200, await readJournal(db, id, parsed.data));
        }
        if (operation === "directory") {
          const parsed = directoryRequest.safeParse(body);
          if (!parsed.success) return fail(422, "INVALID_REQUEST");
          return respond(
            res,
            200,
            directoryResponse.parse(
              await directory(db, id, parsed.data.tenantId, parsed.data.page),
            ),
          );
        }
        const parsed = assignmentSchema.safeParse(body);
        if (!parsed.success) return fail(422, "INVALID_REQUEST");
        return respond(
          res,
          200,
          await changeAssignment(db, id, parsed.data, correlationId),
        );
      } catch (error) {
        if (error instanceof AccessError) return fail(error.status, error.code);
        return fail(503, "UNAVAILABLE");
      }
    },
    async changePassword(
      req: IncomingMessage,
      res: ServerResponse,
      body: unknown,
    ) {
      if (!trustedJson(req)) return respond(res, 403, { error: "FORBIDDEN" });
      const parsed = passwordChangeSchema.safeParse(body);
      if (!parsed.success) {
        return respond(res, 400, { error: "INVALID_REQUEST" });
      }
      try {
        const current = await getAuthenticatedSession(
          auth,
          db,
          sessionHeaders(req),
        );
        if (!current) return respond(res, 401, { error: "UNAUTHORIZED" });
        const profile = await db.authUser.findUnique({
          where: { id: current.principal.id },
          select: { email: true },
        });
        if (!profile) return respond(res, 401, { error: "UNAUTHORIZED" });
        if (!(await allowPasswordChange(profile.email))) {
          return respond(res, 429, { error: "LOGIN_LIMIT" });
        }
        const result = await changeOwnPassword(
          db,
          current.principal.id,
          current.sessionId,
          profile.email,
          parsed.data.currentPassword,
          parsed.data.newPassword,
        );
        if (result === "INVALID_CURRENT") {
          return respond(res, 422, { error: "INVALID_CURRENT_PASSWORD" });
        }
        if (result === "BUSY") {
          return respond(res, 503, { error: "UNAVAILABLE" });
        }
        if (result !== "CHANGED") {
          return respond(res, 401, { error: "UNAUTHORIZED" });
        }
        clearSessionCookie(res);
        return respond(res, 200, { authenticated: false });
      } catch {
        return respond(res, 503, { error: "UNAVAILABLE" });
      }
    },
    async revokeAll(req: IncomingMessage, res: ServerResponse, body: unknown) {
      if (!trustedJson(req)) return respond(res, 403, { error: "FORBIDDEN" });
      if (!z.strictObject({}).safeParse(body).success) {
        return respond(res, 400, { error: "INVALID_REQUEST" });
      }
      try {
        const current = await getAuthenticatedSession(
          auth,
          db,
          sessionHeaders(req),
        );
        if (
          !current ||
          !(await revokeOwnSessions(
            db,
            current.principal.id,
            current.sessionId,
          ))
        ) {
          return respond(res, 401, { error: "UNAUTHORIZED" });
        }
        clearSessionCookie(res);
        return respond(res, 200, { authenticated: false });
      } catch {
        return respond(res, 503, { error: "UNAVAILABLE" });
      }
    },
    async login(req: IncomingMessage, res: ServerResponse, body: unknown) {
      if (!trustedJson(req)) return respond(res, 403, { error: "FORBIDDEN" });
      const parsed = loginSchema.safeParse(body);
      if (!parsed.success) {
        return respond(res, 400, { error: "INVALID_REQUEST" });
      }
      try {
        if (!(await allowLogin(parsed.data.email))) {
          return respond(res, 429, { error: "LOGIN_LIMIT" });
        }
        const native = await db.$transaction(async (tx) => {
          if (!(await tryIdentityLock(tx, parsed.data.email))) return null;
          return postNative(
            "sign-in/email",
            { ...parsed.data, rememberMe: false },
            new Headers(),
          );
        });
        if (!native) return respond(res, 503, { error: "UNAVAILABLE" });
        if (native.status === 429) {
          return respond(res, 429, { error: "LOGIN_LIMIT" });
        }
        if (!native.ok) {
          return respond(res, 401, { error: "INVALID_CREDENTIALS" });
        }
        const cookie = sessionCookie(native);
        if (!cookie) return respond(res, 503, { error: "UNAVAILABLE" });
        res.setHeader("Set-Cookie", cookie);
        return respond(res, 200, { authenticated: true });
      } catch {
        return respond(res, 503, { error: "UNAVAILABLE" });
      }
    },
    async session(req: IncomingMessage, res: ServerResponse) {
      if (req.headers.origin && req.headers.origin !== origin) {
        return respond(res, 403, { error: "FORBIDDEN" });
      }
      try {
        const principal = await getAuthenticatedPrincipal(
          auth,
          db,
          sessionHeaders(req),
        );
        if (!principal) return respond(res, 401, { error: "UNAUTHORIZED" });
        return respond(res, 200, { principal });
      } catch {
        return respond(res, 503, { error: "UNAVAILABLE" });
      }
    },
    async logout(req: IncomingMessage, res: ServerResponse, body: unknown) {
      if (!trustedJson(req)) return respond(res, 403, { error: "FORBIDDEN" });
      if (!z.strictObject({}).safeParse(body).success) {
        return respond(res, 400, { error: "INVALID_REQUEST" });
      }
      try {
        const native = await postNative("sign-out", {}, sessionHeaders(req));
        if (!native.ok) return respond(res, 503, { error: "UNAVAILABLE" });
        clearSessionCookie(res);
        return respond(res, 200, { authenticated: false });
      } catch {
        return respond(res, 503, { error: "UNAVAILABLE" });
      }
    },
  };
}

export type AuthHttp = ReturnType<typeof createAuthHttp>;
