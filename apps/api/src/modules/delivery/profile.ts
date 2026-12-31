import { deliveryResponse } from "@build-control/contracts/access";
import { Prisma } from "../../generated/prisma/client.js";
import { CommandError } from "../../common/command.js";
import type { Identity } from "../access/service.js";
import { inbox } from "./inbox.js";

// Never send the login address, session identifier or another member's contact details.
function mask(email: string) {
  const suffix = email.split(".").at(-1)?.toLowerCase() ?? "";
  const first = /^[a-z0-9]/i.test(email) ? email.charAt(0) : "•";
  return first + "•••@•••." + (/^[a-z]{2,3}$/.test(suffix) ? suffix : "••");
}

export async function readProfile(
  tx: Prisma.TransactionClient,
  actor: Identity,
  tenant: string,
  role: "BRG" | "WH",
) {
  // The role-specific inbox revalidates session, tenant and grants in this snapshot.
  // Its home data is the complete upper bound on profile visibility.
  const { home, items } = await inbox(tx, actor, tenant, role, true);
  if (!home || home.role !== role) throw new CommandError(403, "FORBIDDEN");
  const [user] = await tx.$queryRaw<
    { organization: string; name: string; email: string }[]
  >`
    SELECT o.name AS organization, u.display_name AS name, b.email
    FROM iam_membership m
    JOIN iam_organization o ON o.id=m.tenant_id AND o.is_active
    JOIN iam_user u ON u.id=m.user_id AND u.is_active
    JOIN ba_user b ON b.id=u.id AND b.email_verified
    WHERE m.tenant_id=${tenant}::uuid AND m.user_id=${actor.actorId}::uuid AND m.is_active`;
  if (!user) throw new CommandError(403, "FORBIDDEN");
  const assignments =
    role === "BRG" && home.tasks.length
      ? await tx.$queryRaw(Prisma.sql`
      SELECT x.id, u.display_name AS foreman, trim_scale(x.retained)::text AS quantity,
             trim_scale(x.accepted)::text AS accepted, unit.symbol AS unit
      FROM project_assignment_balance x
      JOIN project_plan_line l ON l.tenant_id=x.tenant_id AND l.project_id=x.project_id AND l.id=x.line_id
      JOIN catalog_measurement_unit unit ON unit.tenant_id=l.tenant_id AND unit.id=l.unit_id
      LEFT JOIN project_foreman f ON f.tenant_id=x.tenant_id AND f.project_id=x.project_id
      LEFT JOIN iam_membership m ON m.tenant_id=f.tenant_id AND m.id=f.membership_id AND m.is_active
      LEFT JOIN iam_user u ON u.id=m.user_id AND u.is_active
      WHERE x.tenant_id=${tenant}::uuid AND (x.project_id,x.brigade_id,x.id) IN
        (${Prisma.join(home.tasks.map((t) => Prisma.sql`(${t.projectId}::uuid,${t.crewId}::uuid,${t.id}::uuid)`))})
      ORDER BY x.id`)
      : [];
  // Include the authorized inbox snapshot, including project-level closure
  // messages. The profile must show the same personal counts as the inbox.
  return deliveryResponse.options[4].parse({
    action: "PROFILE",
    actorId: actor.actorId,
    tenantId: tenant,
    name: user.name,
    organization: user.organization,
    maskedEmail: mask(user.email),
    home,
    ...(role === "WH" ? { warehouseEvents: items } : {}),
    assignments,
    unread: items.filter((item) => !item.read).length,
  });
}
