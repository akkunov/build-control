import { readPowers } from "../src/modules/access/powers.js";
import { readBrigades } from "../src/modules/projects/brigades.js";
import { delivery } from "../src/modules/delivery/service.js";
import { dispatch } from "../src/modules/delivery/worker.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import {
  changeAssignment,
  type Identity,
} from "../src/modules/access/service.js";
import { writeStorage } from "../src/modules/storage/service.js";
import {
  readRequests,
  writeRequests,
} from "../src/modules/requests/service.js";
type Member = Identity & { membershipId: string };
export async function exerciseRequests(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Member,
  eng: Member,
  brg: Member,
  wh: Member,
  tenantId: string,
  foreign: string,
  projectId: string,
  assignmentId: string,
  recipientId: string,
  worker?: PrismaClient,
) {
  const key = () => ({ tenantId, commandKey: randomUUID(), reason: "QA" });
  const warehouseId = (
    await writeStorage(db, dir, {
      tenantId,
      commandKey: randomUUID(),
      kind: "WAREHOUSE",
      name: "QA supply",
      holderId: wh.membershipId,
      projectId: null,
    })
  ).id;
  const [line] = await db.$queryRaw<
    { material: string; needId: string; unitId: string; unit: string }[]
  >`SELECT n.material_id AS material,n.id AS "needId",m.unit_id AS "unitId",u.symbol AS unit FROM material_need n JOIN assignment_material_norm a ON a.tenant_id=n.tenant_id AND a.norm_id=n.norm_id JOIN catalog_material m ON m.tenant_id=n.tenant_id AND m.id=n.material_id JOIN catalog_measurement_unit u ON u.tenant_id=m.tenant_id AND u.id=m.unit_id WHERE n.tenant_id=${tenantId}::uuid AND a.assignment_id=${assignmentId}::uuid`;
  assert.ok(line);
  const [grant] = await db.$queryRaw<
    { generation: string; version: number }[]
  >`SELECT generation,version FROM access_assignment WHERE tenant_id=${tenantId}::uuid AND resource_id=${projectId}::uuid AND membership_id=${eng.membershipId}::uuid AND role='ENG'`;

  const from = new Date(Date.now() - 3600000).toISOString(),
    until = new Date(Date.now() + 3600000).toISOString();
  await changeAssignment(db, dir, {
    ...key(),
    membershipId: eng.membershipId,
    resourceId: projectId,
    kind: "project",
    role: "ENG",
    active: true,
    generation: grant?.generation ?? null,
    expectedVersion: grant?.version ?? 0,
    policies: [
      {
        subject: "material",
        material: line.material,
        basis: assignmentId,
        action: "approveDemand",
        effect: "allow",
        unit: line.unit,
        absolute: "100",
        percent: "10",
        crossProject: false,
        from,
        until,
        periodStart: from,
        periodEnd: until,
      },
    ],
  });
  const submit = (quantity: string) => ({
    ...key(),
    kind: "SUBMIT",
    projectId,
    recipientId,
    assignmentId,
    warehouseId,
    priority: "QA",
    due: "2027-05-01",
    lines: [{ needId: line.needId, unitId: line.unitId, quantity }],
  });
  const command = (id: string, kind = "CHECK", expectedVersion = 1) => ({
    ...key(),
    kind,
    id,
    expectedVersion,
  });
  const view = (actor: Identity) => readRequests(db, actor, { tenantId });
  await assert.rejects(readRequests(db, dir, { tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(writeRequests(db, wh, submit("2")), { status: 403 });
  await assert.rejects(writeRequests(db, eng, submit("1.1")), { status: 422 });
  const a = await writeRequests(db, brg, submit("60")),
    b = await writeRequests(db, eng, submit("60"));
  assert.deepEqual((await view(dir)).requests, []);
  await assert.rejects(writeRequests(db, brg, command(a.id)), { status: 403 });
  const preview = async (documentId: string) =>
    (
      await readPowers(db, eng, {
        tenantId,
        projectId,
        document: "approveDemand",
        documentId,
      })
    ).documents[0];
  const pending = await preview(b.id);
  assert.equal(pending?.own, true);
  assert.equal(pending.status, "READY");
  assert.equal(pending.lines[0]?.limits[0]?.used, "0");
  assert.deepEqual(await preview(b.id), pending);
  assert.equal((await preview(a.id))?.own, false);
  await assert.rejects(preview(randomUUID()), { status: 404 });
  const cmds = [command(a.id), command(b.id)];
  const both = await Promise.all(cmds.map((c) => writeRequests(db, eng, c)));
  assert.deepEqual(both.map((r) => r.state).sort(), ["APPROVED", "REVIEW"]);
  const ordinary = both.find((r) => r.state === "APPROVED"),
    exception = both.find((r) => r.state === "REVIEW");
  assert.ok(ordinary && exception);
  assert.equal((await preview(ordinary.id))?.status, "APPROVED");
  assert.equal((await preview(exception.id))?.status, "REVIEW");
  console.log(
    "ROLE-POWERS-12: own and independent previews, no commitment, concurrent CHECK and updated result PASS",
  );
  await assert.rejects(
    delivery(db, eng, { tenantId, action: "INBOX", home: "DIR" }),
    { status: 403 },
  );
  await assert.rejects(
    delivery(db, dir, { tenantId: foreign, action: "INBOX", home: "DIR" }),
    { status: 403 },
  );
  await assert.rejects(readBrigades(db, eng, { tenantId, indexRole: "DIR" }), {
    status: 403,
  });
  await assert.rejects(
    readBrigades(db, dir, { tenantId: foreign, indexRole: "DIR" }),
    { status: 403 },
  );
  await assert.rejects(
    readBrigades(db, brg, {
      tenantId,
      indexRole: "BRG",
      withReviews: true,
      projectId,
    }),
    { status: 422 },
  );
  await assert.rejects(readBrigades(db, brg, { tenantId, withReviews: true }));
  for (const [actor, home] of [
    [dir, "DIR"],
    [eng, "ENG"],
    [brg, "BRG"],
  ] as const) {
    const page = await delivery(db, actor, { tenantId, action: "INBOX", home });
    assert.equal(page.action, "INBOX");
    assert.ok(page.home);
    assert.equal(page.home.role, home);
    const result = await readBrigades(db, actor, { tenantId, indexRole: home });
    assert.equal(result.index?.role, home);
    assert.equal(result.index?.reviews, undefined);
    const full = await readBrigades(db, actor, {
      tenantId,
      indexRole: home,
      withReviews: true,
    });
    assert.ok(Array.isArray(full.index?.reviews));
    assert.deepEqual(full.index.tasks, result.index.tasks);
    assert.ok(
      result.index?.tasks.some(
        (t) => t.id === assignmentId && t.projectId === projectId && t.zone,
      ),
    );
    if (home === "BRG") {
      const profile = await delivery(db, actor, {
        tenantId,
        action: "PROFILE",
        role: home,
      });
      assert.equal(profile.action, "PROFILE");
      assert.deepEqual(profile.home.resources, page.home.resources);
      assert.deepEqual(profile.home.tasks, page.home.tasks);
      const totals = profile.assignments.find((t) => t.id === assignmentId);
      assert.ok(totals);
      assert.equal(
        totals.accepted,
        result.index.tasks.find((t) => t.id === assignmentId)?.accepted,
      );
      assert.ok(
        profile.assignments.every((a) =>
          profile.home.tasks.some((t) => t.id === a.id),
        ),
      );
      assert.equal(result.index.sites.length, 0);
      assert.equal(result.index.plans.length, 0);
      assert.equal(result.crews.length, 0);
    } else {
      assert.ok(result.index.sites.some((p) => p.id === projectId));
      assert.ok(result.index.plans.some((p) => p.projectId === projectId));
    }
    assert.ok(
      page.home.supply.some(
        (s) => s.id === exception.id && s.kind === "REVIEW",
      ),
    );
    assert.ok(page.home.tasks.some((x) => x.id === assignmentId));
  }
  if (worker) {
    const get = async () => {
      const page = await delivery(db, dir, { tenantId, action: "INBOX" });
      assert.equal(page.action, "INBOX");
      return page.items;
    };
    await owner.$executeRaw`ALTER TABLE notice_signal ADD CONSTRAINT qa_notice CHECK(false) NOT VALID`;
    try {
      await assert.rejects(async () => {
        for (let i = 0; i < 3; i++) await dispatch(worker, db, "supply.CHECK");
      });
    } finally {
      await owner.$executeRaw`ALTER TABLE notice_signal DROP CONSTRAINT qa_notice`;
    }
    assert.equal((await view(dir)).requests[0]?.state, "REVIEW");
    for (let i = 0; i < 2; i++) {
      await owner.$executeRaw`UPDATE command_outbox o SET delivered_at=NULL,available_at=clock_timestamp() FROM command_audit a WHERE a.id=o.event_id AND a.operation='supply.CHECK' AND a.tenant_id=${tenantId}::uuid`;
      while ((await dispatch(worker, db, "supply.CHECK")) === "delivered") {}
      const items = (await get()).filter((n) => n.kind === "DEMAND");
      assert.deepEqual(
        items.map((x) => x.caseId),
        [exception.id],
      );
      assert.equal(items[0]?.read, i === 1);
      const read: {
        tenantId: string;
        action: string;
        commandKey: string;
        kind: string;
        caseId: string;
        version: number;
        overdue: boolean | undefined;
      } = {
        tenantId,
        action: "READ",
        commandKey: randomUUID(),
        kind: "DEMAND",
        caseId: exception.id,
        version: exception.version,
        overdue: items[0]?.overdue,
      };
      await assert.rejects(delivery(db, brg, read), { status: 403 });
      const scoped = await delivery(db, dir, {
        tenantId,
        action: "INBOX",
        viewAs: "DIR",
      });
      assert.equal(scoped.action, "INBOX");
      const demand: (typeof scoped.items)[number] | undefined =
        scoped.items.find((n) => n.caseId === exception.id);
      assert.equal(demand?.projectId, projectId);
      assert.equal(
        demand?.due,
        (await view(dir)).requests.find((r) => r.id === exception.id)?.due,
      );
      await assert.rejects(delivery(db, dir, { ...read, viewAs: "BRG" }), {
        status: 403,
      });
      await assert.rejects(
        delivery(db, dir, {
          ...read,
          viewAs: "DIR",
          version: exception.version + 1,
        }),
        { status: 403 },
      );
      const marked: typeof read & { viewAs: string } = {
        ...read,
        viewAs: "DIR",
      };
      assert.deepEqual(
        await delivery(db, dir, marked),
        await delivery(db, dir, marked),
      );
    }
    console.log(
      "OPS-21 AT-09/47 ordinary suppressed, failure after commit, replay and per-user read PASS",
    );
  }
  const replay = cmds.find((c) => c.id === ordinary.id);
  assert.deepEqual(await writeRequests(db, eng, replay), ordinary);
  assert.deepEqual(
    (await view(dir)).requests.map((x) => x.id),
    [exception.id],
  );
  const [approved] = await db.$queryRaw<
    { id: string }[]
  >`SELECT id FROM supply_line WHERE tenant_id=${tenantId}::uuid AND request_id=${ordinary.id}::uuid`;
  assert.ok(approved);
  await owner.$executeRaw`INSERT INTO supply_progress VALUES(${tenantId}::uuid,${approved.id}::uuid,1,25,10,5,3,2)`;
  const [detail] = (await view(dir)).requests;
  assert.equal(detail?.lines[0]?.covered, "60");
  assert.equal(detail?.lines[0]?.remaining, "138");
  await assert.rejects(
    writeRequests(db, eng, command(exception.id, "CONFIRM", 2)),
    { status: 403 },
  );
  const reject = command(exception.id, "REJECT", 2);
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_supply_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(writeRequests(db, dir, reject));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_supply_fail`;
  }
  assert.equal((await view(dir)).requests[0]?.state, "REVIEW");
  await writeRequests(db, dir, reject);
  const open = async () => {
    const x = await writeRequests(db, eng, submit("150"));
    return writeRequests(db, eng, command(x.id));
  };
  const threaded = await open();
  const ask = {
    ...command(threaded.id, "ASK", 2),
    replyBy: "2099-01-01",
    reason: "Сколько в пути?",
  };
  await assert.rejects(writeRequests(db, eng, ask), { status: 403 });
  await assert.rejects(
    writeRequests(db, dir, { ...ask, replyBy: "2000-01-01" }),
    { status: 422 },
  );
  const question = await writeRequests(db, dir, ask);
  assert.deepEqual(await writeRequests(db, dir, ask), question);
  assert.equal(question.version, 3);
  await assert.rejects(
    writeRequests(db, dir, command(threaded.id, "CONFIRM", 3)),
    { status: 409 },
  );
  const snapshot = async (actor: Member, viewAs: string) => {
    const result = await delivery(db, actor, {
      tenantId,
      action: "INBOX",
      viewAs,
    });
    assert.equal(result.action, "INBOX");
    return result.items.filter((n) => n.caseId === threaded.id);
  };
  if (worker) {
    while ((await dispatch(worker, db, "supply.ASK")) === "delivered") {}
    assert.deepEqual(await snapshot(dir, "DIR"), []);
    const pending = await snapshot(eng, "ENG");
    assert.equal(pending.length, 1);
    assert.equal(pending[0]?.due, ask.replyBy);
    assert.ok(pending[0]?.subject.includes(ask.reason));
    assert.deepEqual(await snapshot(brg, "BRG"), []);
  }
  const answer = { ...command(threaded.id, "ANSWER", 3), reason: "В пути нет" };
  await assert.rejects(writeRequests(db, brg, answer), { status: 403 });
  const response = await writeRequests(db, eng, answer);
  assert.deepEqual(await writeRequests(db, eng, answer), response);
  assert.equal(response.version, 4);
  await assert.rejects(
    writeRequests(db, eng, { ...answer, commandKey: randomUUID() }),
    { status: 409 },
  );
  const card = (await view(dir)).requests.find((x) => x.id === threaded.id);
  assert.deepEqual(
    card?.dialogue?.map((m) => m.text),
    [ask.reason, answer.reason],
  );
  assert.equal(card?.canDecide, true);
  const brigadePage = await readRequests(db, brg, {
    tenantId,
    viewRole: "BRG",
  });
  const shared = brigadePage.requests.find((r) => r.id === threaded.id);
  assert.ok(shared);
  assert.deepEqual(shared.dialogue, []);
  assert.equal(shared.decision, "");
  assert.equal(shared.replyBy, null);
  const summary = await delivery(db, brg, {
    tenantId,
    action: "INBOX",
    home: "BRG",
  });
  assert.ok(!JSON.stringify(summary).includes(answer.reason));
  assert.ok(!JSON.stringify(summary).includes(ask.reason));
  if (worker) {
    while ((await dispatch(worker, db, "supply.ANSWER")) === "delivered") {}
    while ((await dispatch(worker, db, "supply.CHECK")) === "delivered") {}
    assert.deepEqual(
      (await snapshot(dir, "DIR")).map((x) => [x.version, x.read]),
      [[4, false]],
    );
    assert.deepEqual(await snapshot(eng, "ENG"), []);
  }
  await writeRequests(db, dir, command(threaded.id, "REJECT", 4));
  console.log(
    "OPS-21 scoped clarification, version, thread, replay and out-of-order notification PASS",
  );
  const first = await open(),
    second = await open();
  assert.equal(first.state, "REVIEW");
  assert.equal(
    (await view(dir)).requests.find((r) => r.id === first.id)?.lines[0]?.extra,
    "12",
  );
  await writeRequests(db, dir, command(first.id, "CONFIRM", 2));
  await assert.rejects(
    writeRequests(db, dir, command(second.id, "CONFIRM", 2)),
    { status: 409 },
  );
  const back = await writeRequests(db, dir, command(second.id, "RETURN", 2));
  assert.equal(back.state, "NEEDS_REVISION");
  const withdrawn = await writeRequests(
    db,
    eng,
    command(second.id, "CANCEL", back.version),
  );
  assert.equal(withdrawn.state, "CANCELED_REMAINDER");
  console.log("OPS-22 documented cancellation of returned demand PASS");
  await assert.rejects(db.$executeRaw`DELETE FROM supply_event`, /42501/);
  assert.deepEqual(
    await db.$queryRaw`SELECT sum(quantity)::text AS qty FROM access_commitment WHERE tenant_id=${tenantId}::uuid AND basis=${assignmentId}::uuid`,
    [{ qty: "60.000000" }],
  );
  console.log(
    "OPS-10 AT-09/10/11: scoped approvals, cumulative concurrent limit, open claims, reserve subset, stale exception and rollback PASS",
  );
}
