// Inputs are live, server-resolved memberships, never role claims from the request.
export type Member = Readonly<{
  tenantId: string;
  membershipId: string;
  active: boolean;
  roles: readonly string[];
}>;

export type Project = Readonly<{
  tenantId: string;
  id: string;
  name: string;
  address: string | null;
  version: number;
  status:
    "DRAFT" | "ACTIVE" | "SUSPENDED" | "READY_TO_CLOSE" | "CLOSED" | "ARCHIVED";
  foremanId: string | null;
}>;

export class ProjectError extends Error {
  constructor(
    readonly code:
      | "FORBIDDEN"
      | "TARGET_UNAVAILABLE"
      | "VERSION_CONFLICT"
      | "INVALID_TRANSITION"
      | "INVALID_NAME",
  ) {
    super(code);
  }
}

function requireDirector(actor: Member, tenantId: string) {
  if (
    !actor.active ||
    actor.tenantId !== tenantId ||
    !actor.roles.includes("DIR")
  )
    throw new ProjectError("FORBIDDEN");
}

function eligible(member: Member, tenantId: string) {
  return (
    member.tenantId === tenantId &&
    member.active &&
    member.roles.includes("ENG")
  );
}

function selected(member: Member, tenantId: string) {
  if (!eligible(member, tenantId)) throw new ProjectError("TARGET_UNAVAILABLE");
  return member.membershipId;
}

// This predicate covers only the responsibility grant. Other scoped grants
// are evaluated independently by the access service.
export function holdsForemanGrant(project: Project, member: Member) {
  return (
    eligible(member, project.tenantId) &&
    project.foremanId === member.membershipId
  );
}

export function createDraft(
  actor: Member,
  input: Pick<Project, "tenantId" | "id" | "name" | "address">,
  foreman: Member | null,
): Project {
  requireDirector(actor, input.tenantId);
  const name = input.name.trim();
  if (!name) throw new ProjectError("INVALID_NAME");
  return {
    tenantId: input.tenantId,
    id: input.id,
    name,
    address: input.address?.trim() || null,
    status: "DRAFT",
    version: 1,
    foremanId: foreman === null ? null : selected(foreman, input.tenantId),
  };
}

type Change =
  | { kind: "ACTIVATE"; currentForeman: Member | null }
  | { kind: "ASSIGN_FOREMAN"; next: Member };

// Re-read project and memberships under the transaction locks before calling.
// Persist the returned fact and updated project together with audit and outbox.
export function changeProject(
  project: Project,
  actor: Member,
  expectedVersion: number,
  change: Change,
) {
  requireDirector(actor, project.tenantId);
  if (project.version !== expectedVersion)
    throw new ProjectError("VERSION_CONFLICT");
  let status = project.status;
  let foremanId = project.foremanId;
  if (change.kind === "ACTIVATE") {
    if (status !== "DRAFT") throw new ProjectError("INVALID_TRANSITION");
    const current = change.currentForeman;
    if (
      (current === null ? null : selected(current, project.tenantId)) !==
      foremanId
    )
      throw new ProjectError("TARGET_UNAVAILABLE");
    status = "ACTIVE";
  } else {
    if (status !== "DRAFT" && status !== "ACTIVE")
      throw new ProjectError("INVALID_TRANSITION");
    foremanId = selected(change.next, project.tenantId);
  }
  const updated: Project = {
    ...project,
    version: project.version + 1,
    status,
    foremanId,
  };
  return {
    project: updated,
    fact: {
      tenantId: project.tenantId,
      projectId: project.id,
      actorMembershipId: actor.membershipId,
      kind: change.kind,
      version: updated.version,
      previousForemanId: project.foremanId,
      foremanId,
      previousStatus: project.status,
      status,
    },
  };
}
