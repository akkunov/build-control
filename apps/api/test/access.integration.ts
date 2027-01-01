import { readPowers } from "../src/modules/access/powers.js";
import { delivery } from "../src/modules/delivery/service.js";
import { directorJournal } from "../src/modules/audit/journal.js";
import {
  auditResponse,
  auditSheet,
} from "../src/modules/audit/document-export.js";
import { readAudit } from "../src/modules/audit/service.js";
import { exerciseClosure } from "./closure.integration.js";
import { exerciseConsumption } from "./consumption.integration.js";
import { exerciseRequests } from "./requests.integration.js";
import { exercisePlanNeeds } from "./plan-needs.integration.js";
import { exerciseNorms } from "./norms.integration.js";
import { exerciseReservations } from "./reservations.integration.js";
import { exerciseInventory } from "./inventory.integration.js";
import { exerciseStorage } from "./storage.integration.js";
import { exerciseCatalog } from "./catalog.integration.js";
import { exerciseWorkLibrary } from "./work-library.integration.js";
import { exerciseFill } from "./fill.integration.js";
import {
  readBrigades,
  writeBrigade,
} from "../src/modules/projects/brigades.js";
import { readPlan, writePlan } from "../src/modules/projects/plans.js";
import { readProjects, writeProject } from "../src/modules/projects/service.js";
import { samplePdf } from "./attachment-fixture.js";
import { createHash } from "node:crypto";
import {
  uploadAttachment,
  downloadAttachment,
} from "../src/modules/attachments/service.js";
import { resolveAttachmentParent } from "../src/modules/attachments/parent.js";
import { deliverNext } from "../src/common/outbox.js";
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
  worker?: PrismaClient,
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
  async function actor(role: Role, suffix = "", organization = tenantId) {
    const user = await owner.user.create({
      data: {
        displayName:
          suffix === "-central"
            ? "QA Central"
            : suffix === "-reserve"
              ? "QA Reserve"
              : "QA " + role,
        isActive: true,
      },
    });
    const membership = await owner.membership.create({
      data: { tenantId: organization, userId: user.id, isActive: true },
    });
    await owner.membershipRole.create({
      data: { tenantId: organization, membershipId: membership.id, role },
    });
    await owner.authUser.create({
      data: {
        id: user.id,
        email: "rbac-" + role.toLowerCase() + suffix + "@example.invalid",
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
  for (const [role, self, otherRole] of [
    ["BRG", brg, wh],
    ["WH", wh, brg],
  ] as const) {
    const query = { action: "PROFILE", role, tenantId };
    const profile = await delivery(auth, self, query);
    assert.equal(profile.action, "PROFILE");
    assert.equal(profile.actorId, self.actorId);
    assert.equal(profile.organization, "Access QA");
    assert.equal(profile.name, "QA " + role);
    assert.equal(profile.maskedEmail, "r•••@•••.••");
    assert.ok(!JSON.stringify(profile).includes("example.invalid"));
    assert.deepEqual(profile.home.resources, []);
    assert.deepEqual(profile.assignments, []);
    assert.deepEqual(profile.warehouseEvents, role === "WH" ? [] : undefined);
    for (const invalid of [
      director,
      eng,
      otherRole,
      { ...self, sessionId: otherRole.sessionId },
    ])
      await assert.rejects(delivery(auth, invalid, query), { status: 403 });
    await assert.rejects(
      delivery(auth, self, { ...query, tenantId: foreign }),
      { status: 403 },
    );
    await assert.rejects(
      delivery(auth, self, { ...query, actorId: director.actorId }),
      { status: 422 },
    );
    await assert.rejects(delivery(auth, self, { ...query, role: "DIR" }), {
      status: 422,
    });
  }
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
  for (const user of [
    brg,
    wh,
    director,
    { ...eng, sessionId: director.sessionId },
  ])
    await assert.rejects(readPowers(auth, user, { tenantId }), { status: 403 });
  await assert.rejects(readPowers(auth, eng, { tenantId: foreign }), {
    status: 403,
  });
  assert.deepEqual((await readPowers(auth, eng, { tenantId })).projects, []);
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
  const [v, replayed] = await Promise.all([
    changeAssignment(auth, director, cmd),
    changeAssignment(auth, director, cmd),
  ]);
  assert.deepEqual(replayed, v);
  const auditQuery = { tenantId, mode: "page" as const };
  const journal = await directorJournal(auth, director, auditQuery);
  assert.equal(journal.events.length, 1);
  assert.equal(journal.next, null);
  const [entry] = journal.events;
  assert.ok(entry);
  assert.equal(entry.operation, "access.assignment");
  assert.equal(entry.membershipId, director.membershipId);
  assert.equal(entry.actorRole, "DIR");
  assert.equal(entry.scopeId, resourceId);
  assert.equal(entry.target, eng.membershipId);
  assert.equal(entry.reason, cmd.reason);
  assert.equal(entry.action, "GRANT");
  for (const key of [
    "commandKey",
    "requestHash",
    "result",
    "payload",
    "actorId",
  ])
    assert.ok(!(key in entry));
  for (const viewer of [
    eng,
    brg,
    wh,
    { ...director, sessionId: eng.sessionId },
  ])
    await assert.rejects(
      directorJournal(auth, viewer, { ...auditQuery, after: entry.id }),
      {
        status: 403,
      },
    );
  await assert.rejects(
    directorJournal(auth, director, { ...auditQuery, tenantId: foreign }),
    {
      status: 403,
    },
  );
  if (worker) {
    const [audit] = await owner.$queryRaw<
      { id: string; factId: string }[]
    >`SELECT a.id,a.fact_id AS "factId" FROM command_audit a JOIN access_event f ON f.id=a.fact_id WHERE a.command_key=${cmd.commandKey}::uuid AND a.scope_id=f.resource_id AND a.version=f.version AND a.actor_id=f.actor_id AND a.actor_role='DIR' AND a.correlation_id IS NOT NULL`;
    assert.ok(audit);
    const counts = () =>
      owner.$queryRaw`SELECT
        (SELECT count(*) FROM access_event WHERE tenant_id=${tenantId}::uuid) facts,
        (SELECT count(*) FROM access_assignment WHERE tenant_id=${tenantId}::uuid) projections,
        (SELECT sum(version) FROM access_assignment WHERE tenant_id=${tenantId}::uuid) versions,
        (SELECT count(*) FROM command_audit WHERE tenant_id=${tenantId}::uuid) audit,
        (SELECT count(*) FROM command_outbox o JOIN command_audit a ON a.id=o.event_id WHERE a.tenant_id=${tenantId}::uuid) outbox`;
    const committed = await counts();
    assert.deepEqual(committed, [
      { facts: 1n, projections: 1n, versions: 1n, audit: 1n, outbox: 1n },
    ]);
    await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_reject_new CHECK(false) NOT VALID`;
    try {
      await assert.rejects(
        changeAssignment(auth, director, {
          ...cmd,
          commandKey: randomUUID(),
          expectedVersion: v.version,
          generation: v.generation,
        }),
        /qa_reject_new/,
      );
      assert.deepEqual(await counts(), committed);
    } finally {
      await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_reject_new`;
    }
    await owner.membership.update({
      where: { id: director.membershipId },
      data: { isActive: false },
    });
    await assert.rejects(changeAssignment(auth, director, cmd), {
      status: 403,
    });
    await owner.membership.update({
      where: { id: director.membershipId },
      data: { isActive: true },
    });
    await assert.rejects(
      auth.$executeRaw`UPDATE command_audit SET version=2`,
      /permission denied/,
    );
    await assert.rejects(
      auth.$executeRaw`DELETE FROM command_audit`,
      /permission denied/,
    );
    await owner.$executeRaw`CREATE TABLE qa_delivery(event_id uuid PRIMARY KEY)`;
    const consume = async (event: { eventId: string; factId: string }) => {
      assert.equal(event.eventId, audit.id);
      assert.equal(event.factId, audit.factId);
      await owner.$executeRaw`INSERT INTO qa_delivery VALUES (${event.eventId}::uuid) ON CONFLICT DO NOTHING`;
    };
    await assert.rejects(
      deliverNext(worker, "access.assignment", async (event) => {
        await consume(event);
        throw new Error("delivery interrupted before acknowledgement");
      }),
      /delivery interrupted/,
    );
    assert.deepEqual(await counts(), committed);
    assert.equal(
      await deliverNext(worker, "access.assignment", consume),
      "empty",
    );
    await owner.$executeRaw`UPDATE command_outbox SET available_at=clock_timestamp() WHERE event_id=${audit.id}::uuid`;
    const attempts = await Promise.all([
      deliverNext(worker, "access.assignment", consume),
      deliverNext(worker, "access.assignment", consume),
    ]);
    assert.deepEqual(attempts.sort(), ["delivered", "empty"]);
    assert.deepEqual(
      await owner.$queryRaw`SELECT count(*) AS effects FROM qa_delivery`,
      [{ effects: 1n }],
    );
    assert.deepEqual(
      await owner.$queryRaw`SELECT attempts, delivered_at IS NOT NULL AS delivered FROM command_outbox WHERE event_id=${audit.id}::uuid`,
      [{ attempts: 2, delivered: true }],
    );
  }
  assert.deepEqual(await changeAssignment(auth, director, cmd), v);
  await assert.rejects(
    changeAssignment(auth, director, { ...cmd, reason: "different" }),
    { status: 409, code: "KEY_CONFLICT" },
  );
  await assert.rejects(
    changeAssignment(auth, director, { ...cmd, commandKey: randomUUID() }),
    { status: 409, code: "VERSION_CONFLICT" },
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
  const first = await directorJournal(auth, director, auditQuery, 2);
  assert.ok(first.next);
  const journalNext = await directorJournal(
    auth,
    director,
    { ...auditQuery, after: first.next, asOf: first.asOf },
    2,
  );
  assert.deepEqual(journalNext.events, [entry]);
  assert.equal(journalNext.next, null);
  for (const mode of ["chain", "detail"] as const) {
    const view = await directorJournal(auth, director, {
      tenantId,
      mode,
      event: entry.id,
    });
    assert.equal(view.events.length, mode === "chain" ? 3 : 1);
    assert.deepEqual(view.events[0], entry);
    if (mode === "detail")
      assert.deepEqual(view.assignment, {
        previous: [],
        current: cmd.policies,
        role: cmd.role,
      });
    else assert.equal(view.assignment, undefined);
    await assert.rejects(
      directorJournal(auth, director, { tenantId, mode, event: randomUUID() }),
      { status: 404 },
    );
  }
  const exported = await directorJournal(
    auth,
    director,
    { tenantId, mode: "export", section: "settings", role: "DIR" },
    1,
  );
  assert.deepEqual(exported.events, [...first.events, entry]);
  assert.equal(exported.events[0]?.action, "REVOKE");
  assert.equal(
    (
      await directorJournal(auth, director, {
        ...auditQuery,
        asOf: journal.asOf,
      })
    ).total,
    1,
  );
  assert.equal(
    (await directorJournal(auth, director, { ...auditQuery, query: entry.id }))
      .total,
    1,
  );
  for (const mode of ["detail", "chain", "export", "sections"] as const)
    await assert.rejects(
      directorJournal(auth, eng, {
        mode,
        tenantId,
        ...(mode === "chain" || mode === "detail" ? { event: entry.id } : {}),
      }),
      { status: 403 },
    );

  assert.equal(
    new Set([...first.events, ...journalNext.events].map((e) => e.id)).size,
    3,
  );
  for (const user of [
    eng,
    brg,
    wh,
    { ...director, sessionId: eng.sessionId },
  ]) {
    await assert.rejects(readAudit(auth, user, { tenantId }), { status: 403 });
  }
  const settings = await readAudit(auth, director, {
    tenantId,
    targetId: eng.actorId,
  });
  const latest = settings.events[0];
  assert.ok(latest);
  assert.equal(settings.total, 3);
  assert.equal(latest.role, "DIR");
  assert.equal(latest.action, "REVOKE");
  assert.equal(latest.before, "true");
  assert.equal(latest.after, "false");
  assert.equal(latest.target?.id, eng.actorId);
  const { asOf } = settings;
  for (const filters of [
    {},
    { entryId: latest.id },
    { historyOf: latest.id },
    { export: "PDF", asOf },
  ]) {
    await assert.rejects(
      readAudit(auth, director, { tenantId: foreign, ...filters }),
      { status: 403 },
    );
    await assert.rejects(readAudit(auth, wh, { tenantId, ...filters }), {
      status: 403,
    });
  }
  const log = (filters: object) =>
    readAudit(auth, director, { tenantId, ...filters });
  await assert.rejects(log({ entryId: randomUUID() }), { status: 404 });
  await assert.rejects(log({ from: "2026-12-28", through: "2026-12-27" }), {
    status: 422,
  });
  await assert.rejects(log({ export: "EXCEL" }), { status: 422 });
  await assert.rejects(log({ actorRole: "DIR" }), { status: 422 });
  assert.deepEqual(
    (await log({ historyOf: latest.id })).events.map((e) => e.action),
    ["GRANT", "POLICY", "REVOKE"],
  );
  assert.equal(
    (await log({ actorId: eng.actorId, section: "SETTINGS" })).total,
    0,
  );
  assert.equal(
    (await log({ search: latest.id, role: "DIR", action: "REVOKE" })).total,
    1,
  );
  assert.equal((await log({ entryId: latest.id })).events[0]?.id, latest.id);
  console.log(
    "Audit: scope, role, actor/target, history, detail, invalid filters PASS",
  );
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
    const parent = { kind: "submission" as const, id: randomUUID() };
    const crew = randomUUID();
    await owner.accessResource.create({
      data: { tenantId, kind: "crew", id: crew, label: "Attachment crew" },
    });
    await owner.$executeRaw`INSERT INTO attachment_parent VALUES (${tenantId}::uuid,'submission',${parent.id}::uuid,'execute','read')`;
    await owner.$executeRaw`INSERT INTO attachment_parent_scope VALUES (${tenantId}::uuid,'submission',${parent.id}::uuid,'crew',${crew}::uuid)`;
    const grant = {
      ...cmd,
      membershipId: brg.membershipId,
      role: "BRG" as const,
      kind: "crew" as const,
      resourceId: crew,
      policies: [],
      commandKey: randomUUID(),
    };
    const assigned = await changeAssignment(auth, director, grant);
    const bytes = samplePdf();
    const request = {
      tenantId,
      parent,
      commandKey: randomUUID(),
      correlationId: randomUUID(),
      size: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      mediaType: "application/pdf" as const,
    };
    async function* source() {
      yield bytes;
    }
    const upload = (user: typeof brg) =>
      uploadAttachment(auth, resolveAttachmentParent, user, request, source(), {
        maxBytes: 1024,
        mediaTypes: ["application/pdf"],
      });
    await assert.rejects(upload(eng), {
      status: 404,
      code: "TARGET_UNAVAILABLE",
    });
    await assert.rejects(
      uploadAttachment(
        auth,
        resolveAttachmentParent,
        brg,
        { ...request, sha256: "0".repeat(64) },
        source(),
        { maxBytes: 1024, mediaTypes: ["application/pdf"] },
      ),
      /INVALID_ATTACHMENT/,
    );
    await assert.rejects(
      auth.$queryRaw`SELECT content FROM private_attachment LIMIT 0`,
      /permission denied/,
    );
    const [receipt, concurrent] = await Promise.all([upload(brg), upload(brg)]);
    assert.deepEqual(concurrent, receipt);
    if (process.env.ATTACHMENT_REQUIRE_SCAN_TEST === "1") {
      assert.equal(receipt.state, "available");
      const flagged = samplePdf("BUILD_CONTROL_SCAN_TEST");
      async function* flaggedSource() {
        yield flagged;
      }
      const infected = await uploadAttachment(
        auth,
        resolveAttachmentParent,
        brg,
        {
          ...request,
          commandKey: randomUUID(),
          size: flagged.length,
          sha256: createHash("sha256").update(flagged).digest("hex"),
        },
        flaggedSource(),
        { maxBytes: 1024, mediaTypes: ["application/pdf"] },
      );
      assert.equal(infected.state, "quarantined");
      await assert.rejects(
        downloadAttachment(
          auth,
          resolveAttachmentParent,
          director,
          tenantId,
          parent,
          infected.id,
        ),
        { status: 404 },
      );
      const [row] = await owner.$queryRaw<
        { scan_result: string }[]
      >`SELECT scan_result FROM private_attachment WHERE tenant_id=${tenantId}::uuid AND id=${infected.id}::uuid`;
      assert.deepEqual(
        await auth.$queryRaw`SELECT id FROM clean_attachment_content WHERE tenant_id=${tenantId}::uuid AND id=${infected.id}::uuid`,
        [],
      );
      assert.equal(row?.scan_result, "infected");
    }
    assert.deepEqual(await upload(brg), receipt);
    const download = (org: string, target: typeof parent) =>
      downloadAttachment(
        auth,
        resolveAttachmentParent,
        director,
        org,
        target,
        receipt.id,
      );
    await assert.rejects(download(foreign, parent), { status: 404 });
    await assert.rejects(download(tenantId, { ...parent, id: randomUUID() }), {
      status: 404,
    });
    if (receipt.state === "quarantined")
      await assert.rejects(download(tenantId, parent), { status: 404 });
    else
      assert.deepEqual(
        Buffer.from((await download(tenantId, parent)).content),
        bytes,
      );
    const before = await owner.privateAttachment.count({ where: { tenantId } });
    const failedKey = randomUUID();
    await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_attachment_failure CHECK(false) NOT VALID`;
    try {
      await assert.rejects(
        uploadAttachment(
          auth,
          resolveAttachmentParent,
          brg,
          { ...request, commandKey: failedKey },
          source(),
          { maxBytes: 1024, mediaTypes: ["application/pdf"] },
        ),
        /qa_attachment_failure/,
      );
    } finally {
      await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_attachment_failure`;
    }
    assert.equal(
      await owner.privateAttachment.count({ where: { tenantId } }),
      before,
    );
    assert.equal(
      await owner.commandAudit.count({
        where: { tenantId, commandKey: failedKey },
      }),
      0,
    );

    // Revoke after the upload preflight and before its final transaction.
    async function* revokeDuringRead() {
      await changeAssignment(auth, director, {
        ...grant,
        active: false,
        expectedVersion: assigned.version,
        generation: assigned.generation,
        commandKey: randomUUID(),
      });
      yield bytes;
    }
    await assert.rejects(
      uploadAttachment(
        auth,
        resolveAttachmentParent,
        brg,
        { ...request, commandKey: randomUUID() },
        revokeDuringRead(),
        { maxBytes: 1024, mediaTypes: ["application/pdf"] },
      ),
      { status: 404 },
    );
    assert.equal(
      await owner.privateAttachment.count({ where: { tenantId } }),
      before,
    );
    await assert.rejects(upload(brg), {
      status: 404,
      code: "TARGET_UNAVAILABLE",
    });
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
    const replacement = await actor("ENG", "-replacement");
    const create = {
      tenantId,
      commandKey: randomUUID(),
      kind: "CREATE",
      name: "Project B",
      address: null,
      foremanId: null,
    };
    const write = (payload: object) => writeProject(auth, director, payload);
    const [created, replayedCreate] = await Promise.all([
      write(create),
      write(create),
    ]);
    assert.deepEqual(created, replayedCreate);
    const projectId = created.projectId;
    const detail = (user: typeof eng) =>
      scopedResources(auth, user, tenantId, "project", projectId);
    await assert.rejects(writeProject(auth, eng, create), { status: 403 });
    await assert.rejects(write({ ...create, tenantId: foreign }), {
      status: 403,
    });
    await assert.rejects(write({ ...create, name: "changed" }), {
      status: 409,
    });
    const activate = {
      tenantId,
      projectId,
      kind: "ACTIVATE",
      commandKey: randomUUID(),
      expectedVersion: 1,
    };
    assert.equal((await write(activate)).version, 2);
    await assert.rejects(detail(eng), { status: 404 });
    const assign = {
      tenantId,
      projectId,
      kind: "ASSIGN_FOREMAN",
      commandKey: randomUUID(),
      expectedVersion: 2,
      foremanId: eng.membershipId,
    };
    await assert.rejects(write({ ...assign, foremanId: brg.membershipId }), {
      status: 404,
    });
    assert.equal((await write(assign)).version, 3);
    assert.equal((await detail(eng)).resources[0]?.id, projectId);
    const mine = { tenantId, projectId, history: true };
    const initial = await readPowers(auth, eng, mine);
    assert.equal(initial.history[0]?.kind, "RESPONSIBLE");
    assert.equal(
      initial.projects.find((p) => p.id === projectId)?.additional,
      false,
    );
    await assert.rejects(readPowers(auth, replacement, mine), { status: 404 });
    const swap = {
      ...assign,
      expectedVersion: 3,
      foremanId: replacement.membershipId,
      commandKey: randomUUID(),
    };
    await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_reject_project CHECK(false) NOT VALID`;
    try {
      await assert.rejects(write(swap), /qa_reject_project/);
      assert.equal((await detail(eng)).resources.length, 1);
      await assert.rejects(detail(replacement), { status: 404 });
    } finally {
      await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_reject_project`;
    }
    const attempts = await Promise.allSettled([
      write(swap),
      write({ ...swap, commandKey: randomUUID() }),
    ]);
    assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);
    assert.equal(
      attempts.filter(
        (a) => a.status === "rejected" && a.reason.code === "VERSION_CONFLICT",
      ).length,
      1,
    );
    await assert.rejects(detail(eng), { status: 404 });
    assert.equal((await detail(replacement)).resources.length, 1);
    await assert.rejects(readPowers(auth, eng, mine), { status: 404 });
    const lost = await readPowers(auth, eng, {
      tenantId,
      history: true,
      kind: "REPLACED",
    });
    assert.equal(lost.history.length, 1);
    assert.equal(lost.history[0]?.projectId, null);
    assert.equal(lost.history[0]?.reason, null);
    assert.ok(!JSON.stringify(lost).includes(projectId));
    const first = (await readPowers(auth, replacement, mine)).history[0];
    assert.ok(first);
    assert.deepEqual(
      (
        await readPowers(auth, replacement, {
          ...mine,
          before: { id: first.id, at: first.at },
        })
      ).history,
      [],
    );
    console.log(
      "ROLE-POWERS-12: session, tenant, roles, history cursor, revocation and redaction PASS",
    );
    const history = await owner.$queryRaw<
      { version: number; prior: string | null; next: string | null }[]
    >`SELECT version,prior_foreman AS prior,next_foreman AS next FROM project_event WHERE tenant_id=${tenantId}::uuid AND project_id=${projectId}::uuid ORDER BY version`;
    assert.equal(history.length, 4);
    assert.deepEqual(history[3], {
      version: 4,
      prior: eng.membershipId,
      next: replacement.membershipId,
    });
    await changeAssignment(auth, director, {
      ...cmd,
      commandKey: randomUUID(),
      membershipId: replacement.membershipId,
      resourceId: projectId,
      policies: [],
    });
    await write({ ...assign, expectedVersion: 4, commandKey: randomUUID() });
    assert.equal((await detail(replacement)).resources.length, 1);
    await assert.rejects(
      auth.$executeRaw`DELETE FROM project_event WHERE project_id=${projectId}::uuid`,
      /permission denied/,
    );

    const edit = (expectedVersion: number, level: string, fields: object) => ({
      tenantId,
      projectId,
      commandKey: randomUUID(),
      expectedVersion,
      level,
      ...fields,
    });
    const block = edit(5, "BLOCK", {
      kind: "ADD_NODE",
      parentId: null,
      label: "A",
    });
    await assert.rejects(writeProject(auth, eng, block), { status: 403 });
    const b = await write(block);
    assert.deepEqual(await write(block), b);
    await assert.rejects(
      write(
        edit(6, "FLOOR", {
          kind: "ADD_NODE",
          parentId: randomUUID(),
          label: "1",
        }),
      ),
      { status: 404 },
    );
    const f = await write(
      edit(6, "FLOOR", { kind: "ADD_NODE", parentId: b.nodeId, label: "1" }),
    );
    const z = await write(
      edit(7, "ZONE", { kind: "ADD_NODE", parentId: f.nodeId, label: "West" }),
    );
    await write(
      edit(8, "ZONE", { kind: "RENAME_NODE", nodeId: z.nodeId, label: "East" }),
    );
    const snapshot = () => readProjects(auth, eng, { tenantId, projectId });
    const before = await snapshot();
    assert.equal(before.nodes?.find((n) => n.id === z.nodeId)?.label, "East");
    await owner.$executeRaw`CREATE TABLE qa_zone_use(tenant_id uuid,project_id uuid,zone_id uuid,FOREIGN KEY(tenant_id,project_id,zone_id) REFERENCES project_zone(tenant_id,project_id,id) ON DELETE RESTRICT)`;
    const remove = (v: number, level: string, nodeId: string | undefined) =>
      edit(v, level, { kind: "REMOVE_NODE", nodeId });
    let removed = false;
    try {
      await owner.$executeRaw`INSERT INTO qa_zone_use VALUES(${tenantId}::uuid,${projectId}::uuid,${z.nodeId}::uuid)`;
      for (const attempt of [
        remove(9, "BLOCK", b.nodeId),
        remove(9, "FLOOR", f.nodeId),
        remove(9, "ZONE", z.nodeId),
      ])
        await assert.rejects(write(attempt), {
          status: 409,
          code: "NODE_IN_USE",
        });
      assert.deepEqual(await snapshot(), before);
      await owner.$executeRaw`DELETE FROM qa_zone_use`;
      const [firstUse, deletion] = await Promise.allSettled([
        owner.$executeRaw`INSERT INTO qa_zone_use VALUES(${tenantId}::uuid,${projectId}::uuid,${z.nodeId}::uuid)`,
        write(remove(9, "ZONE", z.nodeId)),
      ]);
      assert.notEqual(firstUse.status, deletion.status);
      removed = deletion.status === "fulfilled";
      if (deletion.status === "rejected") {
        assert.equal(deletion.reason.code, "NODE_IN_USE");
        assert.deepEqual(await snapshot(), before);
      } else {
        assert.equal(
          (await snapshot()).nodes?.some((n) => n.id === z.nodeId),
          false,
        );
        assert.ok(
          firstUse.status === "rejected" &&
            /foreign key|23503/i.test(String(firstUse.reason)),
        );
      }
    } finally {
      await owner.$executeRaw`DROP TABLE qa_zone_use`;
    }
    if (!removed) await write(remove(9, "ZONE", z.nodeId));
    await write(remove(10, "FLOOR", f.nodeId));
    await write(remove(11, "BLOCK", b.nodeId));
    assert.deepEqual((await snapshot()).nodes, []);
    assert.equal((await snapshot()).history, undefined);
    await assert.rejects(
      readProjects(auth, eng, { tenantId, projectId, historyBefore: 8 }),
      { status: 403 },
    );
    const audit = (await readProjects(auth, director, { tenantId, projectId }))
      .history!;
    assert.equal(audit.length, 12);
    assert.equal(audit.find((e) => e.version === 4)?.priorId, eng.membershipId);
    assert.equal(
      audit.find((e) => e.version === 4)?.nextId,
      replacement.membershipId,
    );
    assert.equal(audit.find((e) => e.version === 9)?.node?.before, "West");
    assert.deepEqual(
      (
        await readProjects(auth, director, {
          tenantId,
          projectId,
          historyBefore: 3,
        })
      ).history?.map((e) => e.version),
      [2, 1],
    );
    const basement = await write({
      ...create,
      commandKey: randomUUID(),
      layout: {
        blocks: 1,
        floors: 4,
        numbering: { start: -2, skipZero: true },
      },
    });
    const keyB = { tenantId, projectId: basement.projectId };
    const readB = () => readProjects(auth, director, keyB);
    const original = (await readB()).nodes!;
    const floors = original.filter((n) => n.level === "FLOOR");
    assert.deepEqual(floors.map((n) => n.label).sort(), ["-1", "-2", "1", "2"]);
    const floor = floors.find((n) => n.label === "1")!;
    await write({
      ...keyB,
      commandKey: randomUUID(),
      kind: "ADD_NODE",
      expectedVersion: 1,
      level: "ZONE",
      parentId: floor.id,
      label: "Office",
    });
    const renumber = {
      ...keyB,
      commandKey: randomUUID(),
      kind: "RENUMBER",
      expectedVersion: 2,
      blockId: floor.parentId,
      start: -1,
      skipZero: false,
    };
    await assert.rejects(writeProject(auth, eng, renumber), { status: 403 });
    await assert.rejects(write({ ...renumber, blockId: b.nodeId }), {
      status: 404,
    });
    const receiptB = await write(renumber);
    assert.deepEqual(await write(renumber), receiptB);
    await assert.rejects(write({ ...renumber, commandKey: randomUUID() }), {
      status: 409,
    });
    const updated = await readB();
    assert.deepEqual(
      updated.nodes
        ?.filter((n) => n.level === "FLOOR")
        .map((n) => n.label)
        .sort(),
      ["-1", "0", "1", "2"],
    );
    assert.equal(
      updated.nodes?.find((n) => n.level === "ZONE")?.parentId,
      floor.id,
    );
    assert.deepEqual(
      updated.nodes?.filter((n) => n.level === "FLOOR").map((n) => n.id),
      floors.map((n) => n.id),
    );
    assert.equal(updated.history?.[0]?.detail?.changes?.length, 2);
    assert.equal(updated.history?.length, 3);
    const source = original.find((n) => n.level === "BLOCK")!;
    const copy = {
      ...keyB,
      kind: "COPY_BLOCK",
      blockId: source.id,
      labels: ["A", "B"],
      commandKey: randomUUID(),
      expectedVersion: 3,
      reason: "Identical layout",
    };
    await assert.rejects(writeProject(auth, eng, copy), { status: 403 });
    await assert.rejects(write({ ...copy, blockId: randomUUID() }), {
      status: 404,
    });
    await assert.rejects(write({ ...copy, projectId, expectedVersion: 12 }), {
      status: 404,
    });
    const copied = await write(copy);
    assert.deepEqual(await write(copy), copied);
    const resultB = await readB();
    assert.equal(resultB.nodes?.length, 18);
    for (const name of copy.labels) {
      const block = resultB.nodes!.find(
        (n) => n.level === "BLOCK" && n.label === name,
      )!;
      const children: typeof original = resultB.nodes!.filter(
        (n) => n.parentId === block.id,
      );
      assert.equal(children.length, 4);
      const zone: (typeof original)[number] | undefined = resultB.nodes!.find(
        (n) => children.some((f) => f.id === n.parentId),
      );
      assert.equal(zone?.label, "Office");
      assert.notEqual(zone?.parentId, floor.id);
    }
    const batch = {
      ...keyB,
      kind: "ADD_BATCH",
      commandKey: randomUUID(),
      expectedVersion: 4,
      level: "ZONE",
      parentId: floor.id,
      labels: ["North", "South"],
    };
    await assert.rejects(write({ ...batch, parentId: source.id }), {
      status: 404,
    });
    await write(batch);
    await write({
      ...keyB,
      kind: "EDIT_PROJECT",
      commandKey: randomUUID(),
      expectedVersion: 5,
      name: "Updated",
      address: "Office 2",
      reason: "Relocation",
    });
    const unit = randomUUID();
    const work = randomUUID();
    const line = randomUUID();
    const zoneId = updated.nodes?.find((n) => n.level === "ZONE")?.id;
    assert.ok(zoneId);
    const pid = basement.projectId;
    await auth.$executeRaw`INSERT INTO catalog_measurement_unit VALUES (${tenantId}::uuid,${unit}::uuid,'m2',2)`;
    const insertWork = (org: string) =>
      auth.$executeRaw`INSERT INTO project_work_type VALUES (${org}::uuid,${work}::uuid,'QA',${unit}::uuid)`;
    await assert.rejects(insertWork(foreign), /Code: `23503`/);
    await insertWork(tenantId);
    const insertLine = (project: string) =>
      auth.$executeRaw`INSERT INTO project_plan_line VALUES (${tenantId}::uuid,${project}::uuid,${line}::uuid,${zoneId}::uuid,${work}::uuid,${unit}::uuid,2)`;
    await assert.rejects(insertLine(projectId), /Code: `23503`/);
    await insertLine(pid);
    const publish = (version: number, qty: string) => auth.$executeRaw`
      INSERT INTO project_plan_revision
        (tenant_id,project_id,line_id,revision,unit_scale,quantity,deadline,approved_by)
      VALUES (${tenantId}::uuid,${pid}::uuid,${line}::uuid,${version}::integer,2,
        ${qty}::numeric,DATE '2027-03-01',${director.actorId}::uuid)`;
    for (const qty of ["-1", "0.001", "NaN", "Infinity"])
      await assert.rejects(publish(1, qty), /Code: `23514`/);
    await publish(1, "9007199254740993.01");
    await assert.rejects(publish(3, "10"), /Code: `23503`/);
    const race = await Promise.allSettled([
      publish(2, "9007199254740993.02"),
      publish(2, "9007199254740993.03"),
    ]);
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    await assert.rejects(
      auth.$executeRaw`DELETE FROM project_plan_revision WHERE line_id=${line}::uuid`,
      /Code: `42501`/,
    );
    assert.deepEqual(
      await auth.$queryRaw`SELECT quantity::text AS qty FROM project_plan_revision WHERE line_id=${line}::uuid AND revision=1`,
      [{ qty: "9007199254740993.01" }],
    );
    const scope = { tenantId, projectId: pid };
    const unitCmd = {
      ...scope,
      kind: "UNIT",
      symbol: "QA-m",
      scale: 2,
      commandKey: randomUUID(),
    };
    await assert.rejects(writePlan(auth, eng, unitCmd), { status: 403 });
    const newUnit = await writePlan(auth, director, unitCmd);
    assert.deepEqual(await writePlan(auth, director, unitCmd), newUnit);
    await assert.rejects(writePlan(auth, director, { ...unitCmd, scale: 1 }), {
      status: 409,
    });
    const newWork = await writePlan(auth, director, {
      ...scope,
      kind: "WORK",
      label: "QA work",
      code: "FIN",
      category: "QA",
      labelKy: "Сыноо",
      unitId: newUnit.id,
      commandKey: randomUUID(),
    });
    const approval = {
      ...scope,
      kind: "APPROVE",
      zoneId,
      workTypeId: newWork.id,
      quantity: "100.01",
      deadline: "2027-03-01",
      note: null,
      commandKey: randomUUID(),
    };
    await assert.rejects(
      writePlan(auth, director, { ...approval, quantity: "0.001" }),
      { status: 422 },
    );
    const statusChange = {
      ...scope,
      kind: "SET_ACTIVE",
      workTypeId: newWork.id,
      expectedVersion: 1,
      reason: "QA",
      active: false,
      commandKey: randomUUID(),
    };
    await assert.rejects(writePlan(auth, eng, statusChange), { status: 403 });
    assert.equal((await writePlan(auth, director, statusChange)).version, 2);
    await assert.rejects(writePlan(auth, director, approval), { status: 404 });
    const another = {
      ...scope,
      kind: "WORK",
      label: "Other",
      code: "fin",
      labelKy: "Башка",
      category: "QA",
      unitId: newUnit.id,
    };
    for (const values of [
      {},
      { code: "other", label: "qa WORK" },
      { code: "other", labelKy: "СЫНОО" },
    ])
      await assert.rejects(
        writePlan(auth, director, {
          ...another,
          ...values,
          commandKey: randomUUID(),
        }),
        { status: 422 },
      );
    await writePlan(auth, director, {
      ...statusChange,
      active: true,
      expectedVersion: 2,
      commandKey: randomUUID(),
    });
    const editWork = {
      ...scope,
      kind: "EDIT_WORK",
      expectedVersion: 3,
      workTypeId: newWork.id,
      label: "QA updated",
      labelKy: "Сыноо",
      code: "FIN",
      category: "Finish",
      reason: "QA",
      commandKey: randomUUID(),
    };
    await assert.rejects(
      writePlan(auth, director, { ...editWork, code: "NEW" }),
      { status: 422 },
    );
    await writePlan(auth, director, editWork);
    assert.deepEqual(
      await owner.$queryRaw`SELECT version FROM project_work_event WHERE work_id=${newWork.id}::uuid ORDER BY version`,
      [{ version: 1 }, { version: 2 }, { version: 3 }, { version: 4 }],
    );
    const savedPlan = await writePlan(auth, director, approval);
    const change = {
      ...scope,
      kind: "REVISE",
      lineId: savedPlan.id,
      expectedVersion: 1,
      quantity: "60",
      deadline: "2027-04-01",
      note: "QA",
      commandKey: randomUUID(),
    };
    await owner.$executeRaw`UPDATE project_plan_acceptance SET accepted=60.01 WHERE line_id=${savedPlan.id}::uuid`;
    await assert.rejects(writePlan(auth, director, change), { status: 422 });
    const corrected = { ...change, quantity: "60.01" };
    assert.equal((await writePlan(auth, director, corrected)).version, 2);
    await assert.rejects(
      writePlan(auth, director, { ...corrected, commandKey: randomUUID() }),
      { status: 409 },
    );
    const historyPage = await readPlan(auth, director, {
      ...scope,
      lineId: savedPlan.id,
    });
    assert.deepEqual(
      historyPage.lines.map((item) => item.quantity),
      ["60.01", "100.01"],
    );
    assert.deepEqual(
      historyPage.lines.map((item) => item.deadline),
      [change.deadline, approval.deadline],
    );
    assert.ok(historyPage.lines.every((line) => line.accepted === null));
    const balances = await readPlan(auth, director, scope);
    assert.equal(
      balances.lines.find((line) => line.id === savedPlan.id)?.accepted,
      "60.01",
    );
    console.log(
      "AT-41: current accepted quantity isolated from revision history PASS",
    );
    const otherLine = balances.lines.find((item) => item.id === line);
    assert.ok(otherLine);
    const reschedule = {
      ...corrected,
      deadline: "2027-04-03",
      expectedVersion: 2,
      commandKey: randomUUID(),
    };
    assert.equal((await writePlan(auth, director, reschedule)).version, 3);
    const afterReschedule = await readPlan(auth, director, scope);
    const rescheduled = afterReschedule.lines.find(
      (item) => item.id === savedPlan.id,
    );
    assert.equal(rescheduled?.deadline, reschedule.deadline);
    assert.equal(rescheduled?.accepted, "60.01");
    assert.equal(rescheduled?.quantity, corrected.quantity);
    assert.deepEqual(
      afterReschedule.lines.find((item) => item.id === line),
      otherLine,
    );
    console.log(
      "ROLE-FLOWS-19 deadline-only revision preserves accepted volume and the other line PASS",
    );
    await assert.rejects(readPlan(auth, eng, scope), { status: 404 });
    const changesB = await readB();
    assert.equal(changesB.projects[0]?.name, "Updated");
    assert.equal(changesB.projects[0]?.zones, 5);
    assert.equal(changesB.history?.[0]?.detail?.oldName, create.name);
    assert.equal(changesB.history?.[0]?.detail?.reason, "Relocation");
    const alias = await owner.accessResource.findFirst({
      where: { tenantId, id: basement.projectId, kind: "project" },
    });
    assert.equal(alias?.label, "Updated");
    const filtered = await readProjects(auth, director, {
      ...keyB,
      historyFilter: {
        person: "qa dir",
        from: "2000-01-01",
        to: "2100-01-01",
        kind: "COPY_BLOCK",
      },
    });
    assert.deepEqual(
      filtered.history?.map((e) => e.version),
      [4],
    );
    assert.equal(filtered.history?.[0]?.detail?.reason, copy.reason);
    await assert.rejects(
      readProjects(auth, director, {
        ...keyB,
        historyFilter: { from: "2027-01-02", to: "2027-01-01" },
      }),
      { status: 422 },
    );
    await assert.rejects(
      readProjects(auth, eng, { tenantId, projectId, historyFilter: {} }),
      { status: 403 },
    );
    await write({
      ...activate,
      projectId: pid,
      expectedVersion: 6,
      commandKey: randomUUID(),
    });
    const newCrew = {
      tenantId,
      kind: "CREATE_BRIGADE",
      label: "QA crew",
      leaderId: brg.membershipId,
      commandKey: randomUUID(),
    };
    await assert.rejects(writeBrigade(auth, eng, newCrew), { status: 403 });
    const team = await writeBrigade(auth, director, newCrew);
    assert.deepEqual(await writeBrigade(auth, director, newCrew), team);
    const plan100 = await writePlan(auth, director, {
      ...approval,
      quantity: "100",
      commandKey: randomUUID(),
    });
    const verifyNorm = await exerciseNorms(
      owner,
      auth,
      director,
      eng,
      tenantId,
      foreign,
      pid,
      plan100.id,
      await exerciseCatalog(owner, auth, director, eng, tenantId, foreign),
    );
    if (!password)
      await exerciseWorkLibrary(
        owner,
        auth,
        director,
        eng,
        tenantId,
        foreign,
        pid,
      );
    if (!password)
      await exerciseFill(owner, auth, director, eng, tenantId, foreign, pid);
    if (!password)
      await exercisePlanNeeds(
        owner,
        auth,
        director,
        eng,
        tenantId,
        foreign,
        pid,
        zoneId,
      );
    const issue = {
      ...scope,
      kind: "ASSIGN",
      lineId: plan100.id,
      revision: 1,
      brigadeId: team.id,
      quantity: "60",
      description: "QA segment",
      segment: "West",
      deadline: "2027-02-01",
      commandKey: randomUUID(),
    };
    await assert.rejects(writeBrigade(auth, director, issue), { status: 404 });
    const crewAccess = {
      ...cmd,
      role: "BRG" as const,
      membershipId: brg.membershipId,
      kind: "crew" as const,
      resourceId: team.id,
      policies: [],
      commandKey: randomUUID(),
    };
    const accessVersion = await changeAssignment(auth, director, crewAccess);
    await assert.rejects(writeBrigade(auth, eng, issue), { status: 403 });
    await write({
      ...assign,
      projectId: pid,
      foremanId: eng.membershipId,
      expectedVersion: 7,
      commandKey: randomUUID(),
    });
    const east = { ...issue, segment: "East", commandKey: randomUUID() };
    const concurrentIssues = await Promise.allSettled([
      writeBrigade(auth, eng, issue),
      writeBrigade(auth, director, east),
    ]);
    assert.equal(
      concurrentIssues.filter((x) => x.status === "fulfilled").length,
      1,
    );
    const winner = concurrentIssues[0]?.status === "fulfilled" ? issue : east;
    const issued = await writeBrigade(
      auth,
      winner === issue ? eng : director,
      winner,
    );
    assert.equal(issued.state, "ASSIGNED");
    const plansPreview = await readPowers(auth, eng, {
      ...scope,
      document: "assignCrews",
      documentId: plan100.id,
    });
    assert.equal(plansPreview.documents[0]?.status, "AVAILABLE");
    assert.equal(plansPreview.documents[0]?.amount, "40");
    await verifyNorm(issued.id);
    await exerciseRequests(
      owner,
      auth,
      director,
      eng,
      brg,
      wh,
      tenantId,
      foreign,
      pid,
      issued.id,
      team.id,
      password ? undefined : worker,
    );
    if (!password) {
      await exerciseStorage(
        owner,
        auth,
        director,
        eng,
        wh,
        await actor("WH", "-next"),
        brg,
        tenantId,
        foreign,
        pid,
        team.id,
      );
      await exerciseInventory(
        owner,
        auth,
        director,
        wh,
        eng,
        tenantId,
        foreign,
        false,
        worker,
      );
      await exerciseClosure(
        owner,
        auth,
        director,
        eng,
        wh,
        brg,
        tenantId,
        foreign,
        team.id,
      );
      await exerciseReservations(
        owner,
        auth,
        director,
        eng,
        wh,
        brg,
        tenantId,
        foreign,
        pid,
        issued.id,
        team.id,
        plan100.id,
        await actor("BRG", "-direct"),
      );
    }
    await assert.rejects(
      writeBrigade(auth, director, {
        ...issue,
        segment: "Another",
        quantity: "40.01",
        commandKey: randomUUID(),
      }),
      { status: 422 },
    );
    await assert.rejects(
      writeBrigade(auth, director, {
        ...winner,
        segment: winner.segment.toUpperCase(),
        quantity: "1",
        commandKey: randomUUID(),
      }),
      { status: 422 },
    );
    await assert.rejects(
      writePlan(auth, director, {
        ...change,
        lineId: plan100.id,
        quantity: "59.99",
        commandKey: randomUUID(),
      }),
      { status: 422 },
    );
    const remainder = {
      ...issue,
      segment: "Last section",
      quantity: "40",
      commandKey: randomUUID(),
    };
    await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_reject_brigade CHECK(false) NOT VALID`;
    try {
      await assert.rejects(writeBrigade(auth, eng, remainder), /Code: `23514`/);
    } finally {
      await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_reject_brigade`;
    }
    assert.deepEqual(
      await owner.$queryRaw`SELECT id FROM project_assignment WHERE line_id=${plan100.id}::uuid`,
      [{ id: issued.id }],
    );
    const concurrentRevision = await Promise.allSettled([
      writeBrigade(auth, eng, remainder),
      writePlan(auth, director, {
        ...change,
        lineId: plan100.id,
        quantity: "80",
        commandKey: randomUUID(),
      }),
    ]);
    assert.equal(
      concurrentRevision.filter((r) => r.status === "fulfilled").length,
      1,
    );
    const revisionWon = concurrentRevision[1]?.status === "fulfilled";
    if (revisionWon)
      await assert.rejects(writeBrigade(auth, eng, remainder), { status: 409 });
    else
      assert.equal(
        (await writeBrigade(auth, eng, remainder)).state,
        "ASSIGNED",
      );
    const ack = {
      ...scope,
      kind: "ACK",
      brigadeId: team.id,
      assignmentId: issued.id,
      commandKey: randomUUID(),
      expectedVersion: 1,
    };
    await assert.rejects(writeBrigade(auth, brg, { ...ack, kind: "START" }), {
      status: 422,
    });
    assert.equal((await writeBrigade(auth, brg, ack)).state, "ACKNOWLEDGED");
    const drawingParent = { kind: "assignment" as const, id: issued.id };
    const drawingBytes = samplePdf();
    const drawingRequest = {
      tenantId,
      parent: drawingParent,
      commandKey: randomUUID(),
      correlationId: randomUUID(),
      size: drawingBytes.length,
      sha256: createHash("sha256").update(drawingBytes).digest("hex"),
      mediaType: "application/pdf" as const,
    };
    async function* drawingStream() {
      yield drawingBytes;
    }
    const sendDrawing = (user: typeof brg) =>
      uploadAttachment(
        auth,
        resolveAttachmentParent,
        user,
        drawingRequest,
        drawingStream(),
        { maxBytes: 1024, mediaTypes: ["application/pdf"] },
      );
    await assert.rejects(sendDrawing(brg), { status: 404 });
    const drawing = await sendDrawing(eng);
    if (process.env.ATTACHMENT_REQUIRE_SCAN_TEST === "1")
      assert.equal(drawing.state, "available");
    const getDrawing = (user: typeof brg) =>
      downloadAttachment(
        auth,
        resolveAttachmentParent,
        user,
        tenantId,
        drawingParent,
        drawing.id,
      );
    if (drawing.state === "available")
      assert.deepEqual(
        Buffer.from((await getDrawing(brg)).content),
        Buffer.from(drawingBytes),
      );
    else await assert.rejects(getDrawing(brg), { status: 404 });
    await assert.rejects(getDrawing(wh), { status: 404 });
    const blocker = {
      ...ack,
      kind: "OBSTACLE",
      reason: "QA",
      expectedVersion: 2,
      commandKey: randomUUID(),
    };
    assert.equal((await writeBrigade(auth, brg, blocker)).version, 3);
    assert.equal(
      (
        await writeBrigade(auth, brg, {
          ...ack,
          kind: "START",
          expectedVersion: 3,
          commandKey: randomUUID(),
        })
      ).state,
      "IN_PROGRESS",
    );
    const secondTeam = await writeBrigade(auth, director, {
      ...newCrew,
      label: "Second",
      commandKey: randomUUID(),
    });
    await changeAssignment(auth, director, {
      ...crewAccess,
      resourceId: secondTeam.id,
      commandKey: randomUUID(),
    });
    const handover = {
      ...scope,
      kind: "HANDOVER",
      sourceId: issued.id,
      brigadeId: secondTeam.id,
      expectedVersion: 4,
      quantity: "45",
      segment: "Transfer sector",
      reason: "QA handover",
      commandKey: randomUUID(),
    };
    await assert.rejects(writeBrigade(auth, eng, handover), { status: 422 });
    await owner.$executeRaw`UPDATE project_assignment SET accepted=10 WHERE tenant_id=${tenantId}::uuid AND id=${issued.id}::uuid`;
    await owner.$executeRaw`UPDATE project_plan_acceptance SET accepted=10 WHERE tenant_id=${tenantId}::uuid AND line_id=${plan100.id}::uuid`;
    await owner.$executeRaw`INSERT INTO assignment_reconciliation VALUES(${tenantId}::uuid,${pid}::uuid,${issued.id}::uuid,4,5,false)`;
    await assert.rejects(writeBrigade(auth, eng, handover), { status: 422 });
    await owner.$executeRaw`UPDATE assignment_reconciliation SET materials_clear=true WHERE tenant_id=${tenantId}::uuid AND assignment_id=${issued.id}::uuid`;
    await assert.rejects(
      writeBrigade(auth, eng, { ...handover, quantity: "45.01" }),
      { status: 422 },
    );
    const moved = await writeBrigade(auth, eng, handover);
    assert.deepEqual(await writeBrigade(auth, eng, handover), moved);
    await assert.rejects(
      writeBrigade(auth, eng, { ...handover, commandKey: randomUUID() }),
      { status: 409 },
    );
    assert.deepEqual(
      await owner.$queryRaw`SELECT retained::text AS qty FROM project_assignment_balance WHERE tenant_id=${tenantId}::uuid AND id IN (${issued.id}::uuid,${moved.id}::uuid) ORDER BY retained`,
      [{ qty: "15" }, { qty: "45" }],
    );
    const crewHistory = (brigadeId: string, assignmentId: string) =>
      readBrigades(auth, brg, { tenantId, brigadeId, assignmentId });
    const sourceHistory = await crewHistory(team.id, issued.id);
    const targetHistory = await crewHistory(secondTeam.id, moved.id);
    assert.deepEqual(
      sourceHistory.events.map((e) => [e.version, e.state, e.handover]),
      [
        [5, "IN_PROGRESS", handover.reason],
        [4, "IN_PROGRESS", null],
        [3, "ACKNOWLEDGED", null],
        [2, "ACKNOWLEDGED", null],
        [1, "ASSIGNED", null],
      ],
    );
    assert.equal(sourceHistory.events[2]?.obstacle, blocker.reason);
    assert.deepEqual(
      targetHistory.events.map((e) => [e.version, e.state, e.handover]),
      [[1, "ASSIGNED", handover.reason]],
    );
    for (const view of [sourceHistory, targetHistory]) {
      assert.equal(view.tasks.length, 1);
      assert.equal(view.tasks[0]?.lineId, plan100.id);
      assert.equal(view.tasks[0]?.transferable, null);
    }
    assert.equal(sourceHistory.tasks[0]?.quantity, "15");
    assert.equal(targetHistory.tasks[0]?.quantity, "45");
    await assert.rejects(crewHistory(team.id, moved.id), { status: 404 });
    await assert.rejects(crewHistory(secondTeam.id, issued.id), {
      status: 404,
    });
    await assert.rejects(
      writeBrigade(auth, eng, {
        ...handover,
        commandKey: randomUUID(),
        expectedVersion: 5,
        quantity: "1",
        segment: "Another transfer",
      }),
      { status: 422 },
    );
    const reportBase = {
      ...scope,
      brigadeId: secondTeam.id,
      assignmentId: moved.id,
    };
    const report = {
      ...reportBase,
      kind: "SUBMIT",
      quantity: "30",
      started: "2026-01-01",
      finished: "2026-01-02",
      comment: "First",
      attachmentId: null,
      commandKey: randomUUID(),
      expectedVersion: 1,
    };
    await assert.rejects(writeBrigade(auth, brg, report), { status: 422 });
    for (const [i, kind] of ["ACK", "START"].entries()) {
      await writeBrigade(auth, brg, {
        ...reportBase,
        kind,
        expectedVersion: i + 1,
        commandKey: randomUUID(),
      });
    }
    report.expectedVersion = 3;
    await assert.rejects(writeBrigade(auth, eng, report), { status: 403 });
    for (const patch of [
      { quantity: "45.01" },
      { quantity: "0" },
      { quantity: "2.001" },
      { finished: "2025-01-01" },
      { attachmentId: drawing.id },
    ]) {
      await assert.rejects(
        writeBrigade(auth, brg, {
          ...report,
          ...patch,
          commandKey: randomUUID(),
        }),
        { status: 422 },
      );
    }
    const competingReports = [report, { ...report, commandKey: randomUUID() }];
    const outcomes = await Promise.allSettled(
      competingReports.map((r) => writeBrigade(auth, brg, r)),
    );
    assert.equal(outcomes.filter((x) => x.status === "fulfilled").length, 1);
    const acceptedIndex = outcomes.findIndex((x) => x.status === "fulfilled");
    const repeated = await writeBrigade(
      auth,
      brg,
      competingReports[acceptedIndex],
    );
    assert.equal(repeated.version, 4);
    await assert.rejects(
      writeBrigade(auth, brg, competingReports[1 - acceptedIndex]),
      { status: 409 },
    );
    await assert.rejects(
      writeBrigade(auth, brg, {
        ...report,
        quantity: "15.01",
        expectedVersion: 4,
        commandKey: randomUUID(),
      }),
      { status: 422 },
    );
    const proof = await readBrigades(auth, eng, {
      ...scope,
      assignmentId: moved.id,
    });
    const inspections = async (indexRole: "ENG" | "BRG" | "DIR") => {
      const actor =
        indexRole === "ENG" ? eng : indexRole === "BRG" ? brg : director;
      const result = await readBrigades(auth, actor, {
        tenantId,
        indexRole,
        withReviews: true,
      });
      assert.ok(result.index?.reviews);
      return result.index.reviews.filter((r) => r.assignmentId === moved.id);
    };
    for (const role of ["DIR", "ENG", "BRG"] as const) {
      const rows = await inspections(role);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]?.id, repeated.id);
      assert.equal(rows[0]?.quantity, "30");
      assert.equal(rows[0]?.decision, null);
      assert.equal(rows[0]?.defect, null);
      assert.ok(!("attachmentId" in rows[0]));
    }
    assert.equal(proof.tasks[0]?.pending, "30");
    assert.equal(proof.tasks[0]?.available, "15");
    assert.equal(proof.events[0]?.submission?.id, repeated.id);
    assert.equal(proof.events.filter((x) => x.submission).length, 1);
    assert.equal(
      (await readPlan(auth, director, scope)).lines.find(
        (x) => x.id === plan100.id,
      )?.accepted,
      "10",
    );
    console.log(
      "OPS-04: concurrent submissions, stale version, replay, pending and unchanged acceptance PASS",
    );
    const review = {
      ...reportBase,
      kind: "REVIEW",
      submissionId: repeated.id,
      accepted: "24",
      segment: "North",
      reason: "Repair edge",
      defect: { due: "2099-12-31", action: "Work suspended", photo: null },
      expectedVersion: 4,
      commandKey: randomUUID(),
    };
    await assert.rejects(writeBrigade(auth, brg, review), { status: 403 });
    await assert.rejects(writeBrigade(auth, director, review), { status: 403 });
    for (const invalidDecision of [
      { reason: "" },
      { accepted: "31" },
      { segment: "" },
    ]) {
      await assert.rejects(
        writeBrigade(auth, eng, {
          ...review,
          ...invalidDecision,
          commandKey: randomUUID(),
        }),
        { status: 422 },
      );
    }
    const reviewAttempts = [review, { ...review, commandKey: randomUUID() }];
    const decisions = await Promise.allSettled(
      reviewAttempts.map((x) => writeBrigade(auth, eng, x)),
    );
    assert.equal(decisions.filter((x) => x.status === "fulfilled").length, 1);
    const applied = await writeBrigade(
      auth,
      eng,
      reviewAttempts[decisions.findIndex((x) => x.status === "fulfilled")],
    );
    assert.equal(applied.version, 5);
    const reviewSnapshot = async () =>
      (await readBrigades(auth, eng, { ...scope, assignmentId: moved.id }))
        .tasks[0]!;
    assert.equal((await reviewSnapshot()).returned, "6");
    assert.equal((await reviewSnapshot()).available, "15");
    assert.equal((await reviewSnapshot()).pending, "0");
    assert.equal((await reviewSnapshot()).defects[0]?.status, "OPEN");
    const partial = (await inspections("BRG"))[0]!;
    assert.equal(partial.decision?.accepted, "24");
    assert.equal(partial.decision?.returned, "6");
    assert.equal(partial.decision?.segment, "North");
    assert.deepEqual(partial.defect, {
      status: "OPEN",
      due: "2099-12-31",
      action: "Work suspended",
    });
    await assert.rejects(
      writeBrigade(auth, brg, {
        ...report,
        quantity: "1",
        expectedVersion: 5,
        commandKey: randomUUID(),
      }),
      { status: 422 },
    );
    const repair = {
      ...report,
      quantity: "6",
      expectedVersion: 5,
      commandKey: randomUUID(),
      correctionOf: repeated.id,
    };
    await assert.rejects(
      writeBrigade(auth, brg, {
        ...repair,
        quantity: "7",
        commandKey: randomUUID(),
      }),
      { status: 422 },
    );
    const fixed = await writeBrigade(auth, brg, repair);
    assert.equal((await reviewSnapshot()).defects[0]?.status, "CHECK");
    const recheck = await inspections("ENG");
    assert.equal(
      recheck.find((r) => r.id === repeated.id)?.defect?.status,
      "CHECK",
    );
    assert.equal(
      recheck.find((r) => r.id === fixed.id)?.correctionOf,
      repeated.id,
    );
    const finalDecision = {
      ...reportBase,
      kind: "REVIEW",
      segment: "North",
      submissionId: fixed.id,
      accepted: "6",
      expectedVersion: 6,
      commandKey: randomUUID(),
      reason: "",
    };
    await assert.rejects(writeBrigade(auth, eng, finalDecision), {
      status: 422,
    });
    await writeBrigade(auth, eng, {
      ...finalDecision,
      segment: "Edge",
      commandKey: randomUUID(),
    });
    assert.equal((await reviewSnapshot()).accepted, "30");
    assert.equal((await reviewSnapshot()).available, "15");
    assert.equal(
      (await readPlan(auth, director, scope)).lines.find(
        (x) => x.id === plan100.id,
      )?.accepted,
      "40",
    );
    assert.equal((await reviewSnapshot()).defects[0]?.status, "CLOSED");
    const closed = await inspections("DIR");
    assert.equal(
      closed.find((r) => r.id === repeated.id)?.defect?.status,
      "CLOSED",
    );
    assert.equal(
      closed.find((r) => r.id === fixed.id)?.decision?.accepted,
      "6",
    );
    console.log(
      "ROLE-ACCEPTANCE-03: scoped queue, 30 submitted, 24 accepted + 6 corrected, OPEN/CHECK/CLOSED PASS",
    );
    const fresh = await writeBrigade(auth, brg, {
      ...report,
      quantity: "15",
      commandKey: randomUUID(),
      expectedVersion: 7,
    });
    const rejectAll = {
      ...review,
      submissionId: fresh.id,
      accepted: "0",
      segment: "",
      reason: "Incorrect surface",
      expectedVersion: 8,
      commandKey: randomUUID(),
    };
    await assert.rejects(
      writeBrigade(auth, eng, {
        ...rejectAll,
        defect: undefined,
        commandKey: randomUUID(),
      }),
      { status: 422 },
    );
    await assert.rejects(
      writeBrigade(auth, eng, {
        ...rejectAll,
        defect: { ...review.defect, photo: randomUUID() },
        commandKey: randomUUID(),
      }),
      { status: 422 },
    );
    await writeBrigade(auth, eng, rejectAll);
    assert.equal((await reviewSnapshot()).accepted, "30");
    assert.equal((await reviewSnapshot()).returned, "15");
    assert.equal((await reviewSnapshot()).available, "0");
    await assert.rejects(
      writeBrigade(auth, eng, {
        ...rejectAll,
        commandKey: randomUUID(),
        expectedVersion: 9,
      }),
      { status: 422 },
    );
    await assert.rejects(
      writeBrigade(auth, brg, {
        ...repair,
        commandKey: randomUUID(),
        expectedVersion: 9,
      }),
      { status: 422 },
    );
    const extraCmd = {
      ...reportBase,
      kind: "REQUEST_EXTRA",
      as: "BRG",
      quantity: "5",
      reason: "New section",
      expectedVersion: 9,
      commandKey: randomUUID(),
    };
    const currentPlan = async () =>
      (await readPlan(auth, director, scope)).lines.find(
        (x) => x.id === plan100.id,
      )!;
    const beforeExtra = await currentPlan();
    const extraReceipt = await writeBrigade(auth, brg, extraCmd);
    assert.equal((await currentPlan()).quantity, beforeExtra.quantity);
    const extraDecision = {
      ...reportBase,
      kind: "DECIDE_EXTRA",
      requestId: extraReceipt.id,
      approve: true,
      reason: "Approved change",
      expectedVersion: 10,
      commandKey: randomUUID(),
    };
    await assert.rejects(writeBrigade(auth, eng, extraDecision), {
      status: 403,
    });
    await assert.rejects(writeBrigade(auth, brg, extraDecision), {
      status: 403,
    });
    const extraResults = await Promise.allSettled(
      [extraDecision, { ...extraDecision, commandKey: randomUUID() }].map((x) =>
        writeBrigade(auth, director, x),
      ),
    );
    assert.equal(
      extraResults.filter((x) => x.status === "fulfilled").length,
      1,
    );
    const updatedPlan = await currentPlan();
    assert.equal(updatedPlan.version, beforeExtra.version + 1);
    assert.equal(
      BigInt(updatedPlan.quantity),
      BigInt(beforeExtra.quantity) + BigInt(5),
    );
    assert.equal(updatedPlan.accepted, "40");
    assert.equal(updatedPlan.accepted, beforeExtra.accepted);
    assert.equal(updatedPlan.deadline, beforeExtra.deadline);
    assert.equal((await reviewSnapshot()).quantity, "45");
    const more = await writeBrigade(auth, eng, {
      ...extraCmd,
      as: "ENG",
      expectedVersion: 11,
      commandKey: randomUUID(),
    });
    await writeBrigade(auth, director, {
      ...extraDecision,
      requestId: more.id,
      approve: false,
      expectedVersion: 12,
      commandKey: randomUUID(),
    });
    assert.equal((await currentPlan()).version, updatedPlan.version);
    console.log(
      "OPS-02/06: critical hold, verified closure and independent plan revision PASS",
    );
    console.log(
      "OPS-05: race, replay, unique segment and linked correction PASS",
    );
    console.log(
      "AT-30: both crew histories, isolated reads and expired clearance PASS",
    );
    console.log(
      "AT-30: 60 minus 10 accepted and 5 pending, 45 transferred after material clearance PASS",
    );
    if (!password)
      await exerciseConsumption(
        owner,
        auth,
        director,
        eng,
        brg,
        tenantId,
        foreign,
        pid,
        issued.id,
        team.id,
      );
    await changeAssignment(auth, director, {
      ...crewAccess,
      active: false,
      generation: accessVersion.generation,
      expectedVersion: accessVersion.version,
      commandKey: randomUUID(),
    });
    await assert.rejects(getDrawing(brg), { status: 404 });
    await assert.rejects(writeBrigade(auth, brg, ack), { status: 403 });
    console.log(
      "OPS-03: concurrent 60 + 60 / 100, capacity, lifecycle and revoked replay PASS",
    );
  }

  const initial = await log({});
  const second = await log({ asOf: initial.asOf, page: 2 });
  const all = await log({ asOf: initial.asOf, export: "EXCEL" });
  assert.ok(all.total > 5);
  assert.equal(all.total, all.events.length);
  assert.equal(new Set(all.events.map((e) => e.id)).size, all.total);
  assert.deepEqual(
    [...initial.events, ...second.events],
    all.events.slice(0, 10),
  );
  assert.equal((await log({ asOf, export: "PDF" })).total, settings.total);
  assert.doesNotMatch(
    JSON.stringify(all),
    /commandKey|request_hash|policies|attachment\.upload|@example|correlation_id|sessionId/,
  );
  if (!password) {
    assert.equal(all.sections.length, 7);
    const incoming = all.events.filter(
      (e) => e.document === "EXT-1" && e.action === "EXTERNAL",
    );
    assert.equal(incoming.length, 1, "retried receipt is one event");
    assert.equal(incoming[0]?.after, "15");
    assert.ok(incoming[0]?.subject);
    const isolated = all.events.find(
      (e) => e.operation === "custody.ISOLATE" && e.after === "5",
    );
    assert.ok(isolated?.deviation);
    const movement = await log({ historyOf: isolated.id });
    assert.deepEqual(
      movement.events.map((e) => [e.action, e.after]),
      [
        ["PREPARE", "30"],
        ["SHIP", "30"],
        ["ACCEPT", "25"],
        ["ISOLATE", "5"],
      ],
    );
    assert.equal((await log({ sourceId: isolated.sourceId })).total, 4);
    const accepted = all.events.find((e) => e.action === "APPROVE_EXTENSION");
    assert.ok(
      accepted?.before && accepted.after && accepted.after > accepted.before,
    );
    const rejected = all.events.find((e) => e.action === "REJECT_EXTENSION");
    assert.ok(rejected?.before && rejected.before === rejected.after);
    assert.ok(
      all.events.some((e) => e.action === "COUNT_ZONE" && e.counts.length > 0),
    );
    const day = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Bishkek",
    }).format(new Date(isolated.time));
    assert.equal(
      (await log({ from: day, through: day, search: isolated.id })).total,
      1,
    );
    console.log(
      "Audit: receipt replay, 30 shipped, 25 received, 5 isolated, count, extension decisions and local day PASS",
    );
  }
  const team = all.brigades.at(0);
  if (team) {
    const crew = await log({ brigadeId: team.id });
    assert.ok(
      crew.events.length && crew.events.every((e) => e.brigade?.id === team.id),
    );
  }
  for (const value of [initial, all]) {
    const report = JSON.stringify(auditSheet(value, "ru"));
    for (const event of value.events) {
      assert.ok(!report.includes(event.actor.id) && !report.includes(event.id));
    }
  }
  const excel = await auditResponse(auth, director, {
    tenantId,
    export: "EXCEL",
    asOf,
    language: "ky",
  });
  assert.deepEqual(excel.events, []);
  assert.equal(
    Buffer.from(excel.file ?? "", "base64")
      .subarray(0, 2)
      .toString(),
    "PK",
  );
  const deviations = await log({ asOf: initial.asOf, deviations: true });
  assert.equal(deviations.total, initial.deviations);
  console.log(
    "Audit: snapshot, unique pages, export and deviations PASS",
    all.total,
    all.sections,
  );
  if (password && process.env.FOUNDATION_TEST_INVENTORY_FIXTURE === "1")
    await exerciseInventory(
      owner,
      auth,
      director,
      wh,
      eng,
      tenantId,
      foreign,
      Boolean(password),
    );
  if (
    process.env.FOUNDATION_LIFECYCLE === "1" ||
    (password && process.env.FOUNDATION_TEST_INVENTORY_FIXTURE === "1")
  )
    await actor("WH", "-central");
  if (!password) {
    const full = await directorJournal(auth, director, {
      tenantId,
      mode: "export",
    });
    const sections = await directorJournal(auth, director, {
      tenantId,
      mode: "sections",
      asOf: full.asOf,
    });
    assert.equal(full.total, sections.total);
    assert.equal(
      new Set(full.events.map((event) => event.id)).size,
      full.total,
    );
    assert.ok(
      full.events.every(
        (event) =>
          !event.operation.startsWith("attachment.") &&
          event.operation !== "delivery.READ",
      ),
    );
    const bySubject = await directorJournal(auth, director, {
      tenantId,
      mode: "page",
      person: "QA ENG",
      subject: true,
      section: "settings",
      role: "DIR",
    });
    assert.ok(bySubject.total >= 3);
    assert.equal(
      (
        await directorJournal(auth, director, {
          tenantId,
          mode: "page",
          person: "QA ENG",
          section: "settings",
          role: "DIR",
        })
      ).total,
      0,
    );
    const day = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Bishkek",
    }).format(new Date(entry.occurredAt));
    assert.equal(
      (
        await directorJournal(auth, director, {
          tenantId,
          mode: "page",
          from: day,
          to: day,
          query: entry.id,
        })
      ).total,
      1,
    );
    const flagged = await directorJournal(auth, director, {
      tenantId,
      mode: "page",
      deviations: true,
    });
    assert.ok(flagged.total > 0 && flagged.events.every((e) => e.deviation));
    const cross = await directorJournal(auth, director, {
      tenantId,
      mode: "page",
      kind: "cross",
    });
    assert.ok(cross.total > 0);
    assert.ok(
      (
        await directorJournal(auth, director, {
          tenantId,
          mode: "page",
          site: "QA project",
          kind: "access",
        })
      ).total >= 3,
    );
    assert.ok(
      (
        await directorJournal(auth, director, {
          tenantId,
          mode: "page",
          crew: "QA crew",
        })
      ).total > 0,
    );
    const delivered = full.events.find((e) => e.operation === "transfer.GOOD");
    assert.ok(delivered?.before && delivered.after);
    const flow = await directorJournal(auth, director, {
      tenantId,
      mode: "chain",
      event: delivered.id,
    });
    assert.ok(flow.events.some((e) => e.action === "DISPATCH"));
    const count = full.events.find(
      (e) => e.action === "COUNT_ZONE" && e.deviation,
    );
    assert.ok(count);
    const counted = await directorJournal(auth, director, {
      tenantId,
      mode: "detail",
      event: count.id,
    });
    assert.ok(counted.comparisons?.some((row) => row.before !== row.after));
    console.log(
      "Director audit: unique events",
      full.total,
      sections.sections,
      "deviations",
      flagged.total,
      "delivery chain and count comparison PASS",
    );
  }
  if (password) await actor("ENG", "-reserve");
  if (password && process.env.FOUNDATION_TEST_IMPORT_FIXTURE === "1") {
    const org = await owner.organization.create({
      data: { name: "Import QA", isActive: true },
    });
    await actor("DIR", "-import", org.id);
    if (process.env.FOUNDATION_TEST_PLAN_FIXTURE === "1")
      await actor("WH", "-import", org.id);
  }
  await assert.rejects(auth.accessEvent.deleteMany({ where: { tenantId } }));
}
