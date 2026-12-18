import { z } from "zod";
import type { ResolveParent } from "./service.js";
import type { Intent, Scope } from "../access/matrix.js";

const actions = {
  submission: "submitWork",
  defect: "manageDefects",
  variance: "reviewVariance",
} as const;

export const resolveAttachmentParent: ResolveParent = async (
  tx,
  _identity,
  tenantId,
  parent,
  operation,
) => {
  // Registration, revocation and assignment changes share the tenant lock.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${tenantId}::uuid::text,67812))`;
  const [rule] = await tx.$queryRaw<
    { upload_intent: Intent; download_intent: Intent }[]
  >`
    SELECT upload_intent, download_intent FROM attachment_parent
    WHERE tenant_id=${tenantId}::uuid AND kind=${parent.kind} AND id=${parent.id}::uuid`;
  if (!rule) return null;
  const scopes = await tx.$queryRaw<Scope[]>`
    SELECT tenant_id AS "tenantId",scope_kind AS kind,scope_id AS id
    FROM attachment_parent_scope
    WHERE tenant_id=${tenantId}::uuid AND parent_kind=${parent.kind}
      AND parent_id=${parent.id}::uuid ORDER BY scope_kind,scope_id`;
  if (!scopes.length) return null;
  return {
    action: actions[parent.kind],
    intent:
      operation === "download" ? rule.download_intent : rule.upload_intent,
    facts: { tenantId, scopes, conditions: new Set(), explicitlyDenied: false },
  };
};

export function readAttachmentPolicy(env: NodeJS.ProcessEnv) {
  if (
    env.ATTACHMENT_MAX_BYTES === undefined &&
    env.ATTACHMENT_MEDIA_TYPES === undefined
  )
    return undefined;
  const maxBytes = z
    .string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.int().positive().max(0x3fffffff))
    .parse(env.ATTACHMENT_MAX_BYTES);
  const mediaTypes = z
    .array(z.enum(["image/png", "image/jpeg", "application/pdf"]))
    .min(1)
    .parse(env.ATTACHMENT_MEDIA_TYPES?.split(",").map((v) => v.trim()));
  return { maxBytes, mediaTypes, resolve: resolveAttachmentParent };
}
