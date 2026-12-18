import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { type Role, type AccessFacts } from "../src/modules/access/matrix.js";
import {
  directory,
  scopedResources,
  changeAssignment,
  authorize,
  reserveAuthority,
} from "../src/modules/access/service.js";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Assignment, Delegation } from "@build-control/contracts/access";

export async function exerciseAccess(
  owner: PrismaClient,
  auth: PrismaClient,
  password?: string,
) {
  const tenantId = (
    await owner.organization.create({
      data: { name: "Access QA", isActive: true },
    })
  ).id;
  const foreign = (
    await owner.organization.create({
      data: { name: "Separate organization", isActive: true },
    })
  ).id;
  const passwordHash = password ? await hashPassword(password) : null;
  async function actor(role: Role) {
    const user = await owner.user.create({
      data: { displayName: "QA " + role, isActive: true },
    });
    const membership = await owner.membership.create({
      data: { tenantId, userId: user.id, isActive: true },
    });
    await owner.membershipRole.create({
      data: { tenantId, membershipId: membership.id, role },
    });
    await owner.authUser.create({
      data: {
        id: user.id,
        email: "rbac-" + role.toLowerCase() + "@example.invalid",
        emailVerified: true,
        name: user.displayName,
      },
    });
    if (passwordHash)
      await owner.authAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: passwordHash,
        },
      });
    const sessionId = randomUUID();
    await owner.authSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        token: randomUUID(),
        expiresAt: new Date(Date.now() + 600000),
      },
    });
    return { actorId: user.id, sessionId, membershipId: membership.id };
  }
  const director = await actor("DIR"),
    eng = await actor("ENG"),
    brg = await actor("BRG"),
    wh = await actor("WH");
  const resourceId = randomUUID(),
    other = randomUUID();
  await owner.accessResource.createMany({
    data: [
      { tenantId, kind: "project", id: resourceId, label: "QA project" },
      { tenantId, kind: "project", id: other, label: "Other project" },
      {
        tenantId: foreign,
        kind: "project",
        id: resourceId,
        label: "Foreign project",
      },
    ],
  });
  for (const user of [eng, brg, wh])
    await assert.rejects(directory(auth, user, tenantId), { status: 403 });
  await assert.rejects(directory(auth, director, foreign), { status: 403 });
  assert.equal((await directory(auth, director, tenantId)).members.length, 4);
  // A live session belonging to another actor never authorizes directory access.
  await assert.rejects(
    directory(auth, { ...director, sessionId: eng.sessionId }, tenantId),
    { status: 403 },
  );
  const now = Date.now(),
    start = new Date(now - 60000).toISOString(),
    end = new Date(now + 3600000).toISOString();
  const policy: Delegation = {
    action: "approveDemand",
    effect: "allow",
    material: randomUUID(),
    subject: "material",
    basis: randomUUID(),
    unit: "kg",
    from: start,
    until: end,
    periodStart: start,
    periodEnd: end,
    absolute: "10",
    percent: "1",
    crossProject: false,
  };
  const cmd: Assignment = {
    tenantId,
    membershipId: eng.membershipId,
    role: "ENG",
    kind: "project",
    resourceId,
    expectedVersion: 0,
    generation: null,
    commandKey: randomUUID(),
    reason: "QA",
    active: true,
    policies: [
      policy,
      {
        subject: "scope",
        action: "approveStructure",
        effect: "allow",
        from: start,
        until: end,
      },
    ],
  };
  const v = await changeAssignment(auth, director, cmd);
  assert.deepEqual(await changeAssignment(auth, director, cmd), v);
  await assert.rejects(
    changeAssignment(auth, director, { ...cmd, reason: "different" }),
    { status: 409 },
  );
  await assert.rejects(
    changeAssignment(auth, director, { ...cmd, commandKey: randomUUID() }),
    { status: 409 },
  );
  assert.deepEqual(
    (await scopedResources(auth, eng, tenantId, "project")).resources.map(
      (r) => r.id,
    ),
    [resourceId],
  );
  await assert.rejects(scopedResources(auth, eng, tenantId, "project", other), {
    status: 404,
  });
  await assert.rejects(
    scopedResources(auth, eng, foreign, "project", resourceId),
    { status: 403 },
  );
  const facts: Omit<AccessFacts, "policyAllows"> = {
    tenantId,
    scopes: [{ tenantId, id: resourceId, kind: "project" }],
    conditions: new Set(),
    explicitlyDenied: false,
    review: { kind: "technicalRequest", originatorId: eng.actorId },
  };
  const demand = {
    action: policy.action,
    material: policy.material,
    basis: policy.basis,
    unit: policy.unit,
    baseline: "10",
    quantity: "6.000001",
    crossProject: false,
  };
  assert.deepEqual(
    await auth.$transaction((tx) =>
      authorize(tx, eng, "approveStructure", "execute", {
        tenantId,
        scopes: facts.scopes,
        conditions: new Set(),
        explicitlyDenied: false,
      }),
    ),
    [v],
  );
  const ids = [randomUUID(), randomUUID()] as const;
  const run = (operation: string) =>
    auth.$transaction((tx) =>
      reserveAuthority(tx, eng, facts, demand, operation, [v]),
    );
  const results = await Promise.allSettled(ids.map(run));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const failure = results.find((r) => r.status === "rejected");
  assert.ok(failure?.status === "rejected");
  assert.equal(failure.reason.code, "POLICY_DENIED");
  const won = results[0]?.status === "fulfilled" ? ids[0] : ids[1];
  assert.equal(await run(won), "REPLAY");
  await assert.rejects(
    auth.$transaction((tx) =>
      reserveAuthority(tx, eng, facts, { ...demand, quantity: "5" }, won, [v]),
    ),
    { status: 409 },
  );
  await assert.rejects(
    auth.$transaction((tx) =>
      authorize(
        tx,
        eng,
        "approveDemand",
        "execute",
        { ...facts, review: { kind: "shortage", originatorId: eng.actorId } },
        { ...demand, quantity: "1" },
      ),
    ),
    { status: 403 },
  );
  await assert.rejects(
    auth.$transaction(async (tx) => {
      await reserveAuthority(
        tx,
        eng,
        facts,
        { ...demand, quantity: "1" },
        randomUUID(),
        [v],
      );
      throw new Error("rollback");
    }),
    /rollback/,
  );
  assert.equal(await owner.accessCommitment.count({ where: { tenantId } }), 1);
  const next = await changeAssignment(auth, director, {
    ...cmd,
    expectedVersion: v.version,
    generation: v.generation,
    commandKey: randomUUID(),
    policies: [{ ...policy, absolute: "20" }],
  });
  await assert.rejects(
    auth.$transaction((tx) =>
      reserveAuthority(
        tx,
        eng,
        facts,
        { ...demand, quantity: "1" },
        randomUUID(),
        [v],
      ),
    ),
    { status: 409 },
  );
  await changeAssignment(auth, director, {
    ...cmd,
    generation: next.generation,
    expectedVersion: next.version,
    commandKey: randomUUID(),
    active: false,
    policies: [],
  });
  await assert.rejects(run(won), { status: 403 });
  await assert.rejects(
    scopedResources(auth, eng, tenantId, "project", resourceId),
    { status: 404 },
  );
  assert.equal((await directory(auth, director, tenantId)).history.length, 3);
  for (const [actor, role, kind] of [
    [brg, "BRG", "crew"],
    [wh, "WH", "warehouse"],
  ] as const) {
    const resource = await owner.accessResource.create({
      data: { tenantId, kind, id: randomUUID(), label: "QA " + kind },
    });
    const grant = {
      ...cmd,
      membershipId: actor.membershipId,
      role,
      kind,
      resourceId: resource.id,
      commandKey: randomUUID(),
      policies: [],
    };
    const competing = await Promise.allSettled([
      changeAssignment(auth, director, grant),
      changeAssignment(auth, director, { ...grant, commandKey: randomUUID() }),
    ]);
    assert.equal(competing.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(
      competing.filter(
        (r) => r.status === "rejected" && r.reason.code === "VERSION_CONFLICT",
      ).length,
      1,
    );
    assert.deepEqual(
      (await scopedResources(auth, actor, tenantId, kind)).resources.map(
        (r) => r.id,
      ),
      [resource.id],
    );
    const v = (await directory(auth, director, tenantId)).assignments.find(
      (a) => a.resourceId === resource.id,
    )!;
    await changeAssignment(auth, director, {
      ...grant,
      commandKey: randomUUID(),
      expectedVersion: v.version,
      generation: v.generation,
      active: false,
    });
    await assert.rejects(
      scopedResources(auth, actor, tenantId, kind, resource.id),
      { status: 404 },
    );
  }
  if (!password) {
    await owner.accessResource.createMany({
      data: Array.from({ length: 51 }, (_, i) => ({
        tenantId,
        kind: "project",
        id: randomUUID(),
        label: "Page " + i,
      })),
    });
    const page1 = await scopedResources(auth, director, tenantId, "project");
    assert.equal(page1.resources.length, 50);
    assert.ok(page1.next);
    const page2 = await scopedResources(
      auth,
      director,
      tenantId,
      "project",
      undefined,
      page1.next,
    );
    assert.equal(page2.next, null);
    assert.equal(
      new Set([...page1.resources, ...page2.resources].map((r) => r.id)).size,
      53,
    );
    assert.equal((await directory(auth, director, tenantId)).nextPage, 1);
    assert.equal((await directory(auth, director, tenantId, 1)).nextPage, null);
  }
  await assert.rejects(auth.accessEvent.deleteMany({ where: { tenantId } }));
}
