import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { authorizeRole } from "../access/service.js";
import type { AccessFacts, Action, Intent } from "../access/matrix.js";
import type { Identity } from "../access/service.js";
import { CommandError, executeCommand } from "../../common/command.js";
import { readAttachment, scanAttachment, type MediaType } from "./content.js";
import { z } from "zod";

export type AttachmentParent = {
  kind:
    | "submission"
    | "defect"
    | "variance"
    | "assignment"
    | "stockCase"
    | "invoice";
  id: string;
};

// Implemented by the owning aggregate. Resolve the parent from PostgreSQL,
// lock it and verify live session, role, current assignments and parent state.
// No scope or access facts are accepted from a transport caller.
export type ResolveParent = (
  tx: Prisma.TransactionClient,
  identity: Identity,
  tenantId: string,
  parent: AttachmentParent,
  operation: "upload" | "download",
) => Promise<{
  action: Action;
  intent: Intent;
  facts: Omit<AccessFacts, "policyAllows">;
} | null>;

async function checkParent(
  resolve: ResolveParent,
  tx: Prisma.TransactionClient,
  identity: Identity,
  tenantId: string,
  parent: AttachmentParent,
  operation: "upload" | "download",
) {
  try {
    const target = await resolve(tx, identity, tenantId, parent, operation);
    if (
      !target ||
      target.facts.tenantId !== tenantId ||
      !target.facts.scopes.length
    )
      throw new CommandError(404, "TARGET_UNAVAILABLE");
    return await authorizeRole(
      tx,
      identity,
      target.action,
      target.intent,
      target.facts,
    );
  } catch (error) {
    if (error instanceof CommandError && error.status === 403)
      throw new CommandError(404, "TARGET_UNAVAILABLE");
    throw error;
  }
}

const receipt = z.object({
  id: z.uuid(),
  version: z.literal(1),
  state: z.enum(["available", "quarantined"]),
});

export async function uploadAttachment(
  db: PrismaClient,
  resolve: ResolveParent,
  identity: Identity,
  request: {
    tenantId: string;
    commandKey: string;
    correlationId: string;
    parent: AttachmentParent;
    size: number;
    sha256: string;
    mediaType: MediaType;
  },
  source: AsyncIterable<Uint8Array>,
  policy: { maxBytes: number; mediaTypes: readonly MediaType[] },
) {
  const { tenantId, parent, size, sha256, mediaType } = request;
  const check = (tx: Prisma.TransactionClient) =>
    checkParent(resolve, tx, identity, tenantId, parent, "upload");
  await db.$transaction(check);
  const content = await readAttachment(source, request, policy);
  const scan = await scanAttachment(content);
  return executeCommand(db, {
    tenantId,
    actorId: identity.actorId,
    operation: "attachment.upload",
    scopeId: parent.id,
    commandKey: request.commandKey,
    correlationId: request.correlationId,
    payload: { parent, size, sha256, mediaType },
    authorize: check,
    parseResult: (value) => receipt.parse(value),
    apply: async (tx) => {
      const id = randomUUID();
      await tx.$executeRaw`INSERT INTO private_attachment
        (tenant_id,id,actor_id,parent_kind,parent_id,media_type,content,digest,scan_result)
        VALUES (${tenantId}::uuid,${id}::uuid,${identity.actorId}::uuid,${parent.kind},${parent.id}::uuid,
        ${mediaType},${content},decode(${sha256},'hex'),${scan})`;
      return {
        factId: id,
        result: receipt.parse({
          id,
          version: 1,
          state: scan === "clean" ? "available" : "quarantined",
        }),
      };
    },
  });
}

export async function downloadAttachment(
  db: PrismaClient,
  resolve: ResolveParent,
  identity: Identity,
  tenantId: string,
  parent: AttachmentParent,
  id: string,
) {
  return db.$transaction(async (tx) => {
    await checkParent(resolve, tx, identity, tenantId, parent, "download");
    const [file] = await tx.$queryRaw<
      { content: Uint8Array; media_type: string }[]
    >`
      SELECT content,media_type FROM clean_attachment_content WHERE tenant_id=${tenantId}::uuid
      AND id=${id}::uuid AND parent_kind=${parent.kind} AND parent_id=${parent.id}::uuid
      AND (parent_kind<>'defect' OR NOT EXISTS (SELECT 1 FROM work_submission w WHERE w.tenant_id=${tenantId}::uuid AND w.id=${parent.id}::uuid)
        OR EXISTS(SELECT 1 FROM work_review r WHERE r.tenant_id=${tenantId}::uuid AND r.submission_id=${parent.id}::uuid AND r.photo_id=${id}::uuid))
      AND (parent_kind<>'submission' OR NOT EXISTS (SELECT 1 FROM project_assignment x WHERE x.tenant_id=${tenantId}::uuid AND x.id=${parent.id}::uuid)
      OR EXISTS(SELECT 1 FROM work_submission w WHERE w.tenant_id=${tenantId}::uuid AND w.assignment_id=${parent.id}::uuid AND w.attachment_id=${id}::uuid))
      `;
    if (!file) throw new CommandError(404, "TARGET_UNAVAILABLE");
    return file;
  });
}
