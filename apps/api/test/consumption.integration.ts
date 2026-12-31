import { readPowers } from "../src/modules/access/powers.js";
import { delivery } from "../src/modules/delivery/service.js";
import { readReports } from "../src/modules/reports/service.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import {
  readConsumption,
  writeConsumption,
} from "../src/modules/consumption/service.js";
import { writeBrigade } from "../src/modules/projects/brigades.js";
import { readStorage } from "../src/modules/storage/service.js";
export async function exerciseConsumption(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  eng: Identity,
  brg: Identity,
  tenantId: string,
  foreign: string,
  projectId: string,
  assignmentId: string,
  brigadeId: string,
) {
  const [source] = await db.$queryRaw<
    { id: string; location: string; material: string; version: number }[]
  >`SELECT a.id,a.location_id AS location,a.material_id AS material,(SELECT max(version) FROM project_assignment_event WHERE tenant_id=a.tenant_id AND project_id=a.project_id AND assignment_id=a.assignment_id) AS version FROM brigade_segment a WHERE a.tenant_id=${tenantId}::uuid AND a.assignment_id=${assignmentId}::uuid AND a.remaining>=10 AND a.kind='ALLOCATE' LIMIT 1`;
  assert.ok(source);
  const norm = randomUUID();
  await owner.$executeRaw`INSERT INTO material_norm(tenant_id,id,material_id,work_type_id,project_id,line_id,revision,rate,reserve,includes_loss,actor_id)
 SELECT x.tenant_id,${norm}::uuid,${source.material}::uuid,l.work_type_id,x.project_id,x.line_id,1,20,0,false,${dir.actorId}::uuid FROM project_assignment x JOIN project_plan_line l ON l.tenant_id=x.tenant_id AND l.project_id=x.project_id AND l.id=x.line_id WHERE x.tenant_id=${tenantId}::uuid AND x.id=${assignmentId}::uuid`;
  await owner.$executeRaw`INSERT INTO assignment_material_norm VALUES(${tenantId}::uuid,${projectId}::uuid,${assignmentId}::uuid,${source.material}::uuid,${norm}::uuid)`;
  const snapshot = async () => {
    const b = (await readStorage(db, dir, { tenantId })).balances.find(
      (x) =>
        x.locationId === source.location && x.materialId === source.material,
    );
    assert.ok(b);
    return [
      b.physical,
      b.held,
      b.available,
      b.allocation.allocated,
      b.allocation.expense,
      b.totals.consumed,
    ];
  };
  const base = { tenantId, projectId, assignmentId, brigadeId };
  const line = (quantity: string, sourceId: string | null = null) => ({
    locationId: source.location,
    materialId: source.material,
    quantity,
    sourceId,
    reason: "QA",
    confirmed: true,
  });
  const submit = {
    ...base,
    kind: "SUBMIT",
    started: "2026-01-01",
    finished: "2026-01-02",
    quantity: "1",
    comment: "QA",
    attachmentId: null,
    expectedVersion: source.version,
    commandKey: randomUUID(),
    consumption: [
      line("10", source.id),
      line("3"),
      line("5"),
      line("20"),
      line("999"),
    ],
  };
  const initial = await snapshot();
  await assert.rejects(
    writeBrigade(db, brg, {
      ...submit,
      consumption: [line("3"), { ...line("25"), reason: null }],
    }),
    { status: 422 },
  );
  assert.deepEqual(await snapshot(), initial);
  const work = await writeBrigade(db, brg, submit);
  assert.deepEqual(await writeBrigade(db, brg, submit), work);
  assert.deepEqual(await snapshot(), ["285", "148", "137", "60", "88", "0"]);
  const balanceQuery = {
    tenantId,
    report: "R02",
    locationId: source.location,
    materialId: source.material,
  };
  const crew = await readReports(db, eng, balanceQuery);
  assert.deepEqual(
    crew.rows[0]?.measures
      .filter((m) =>
        ["physical", "free", "allocated", "pending"].includes(m.key),
      )
      .map((m) => m.value),
    ["285", "137", "148", "88"],
  );
  const list = async () =>
    (await readConsumption(db, dir, { tenantId, assignmentId })).reports;
  const reports = await list();
  assert.equal(reports.length, 5);
  const row = (q: string) => {
    const r = reports.find((r) => r.quantity === q);
    assert.ok(r);
    return r;
  };
  const verify = (q: string, quantity = q, expectedVersion = 1) => ({
    kind: "VERIFY",
    reportId: row(q).id,
    quantity,
    expectedVersion,
    commandKey: randomUUID(),
  });
  const send = async (items: object[], actor = eng, t = tenantId) =>
    (await writeConsumption(db, actor, { tenantId: t, items })).results;
  const one = async (item: object, actor = eng) =>
    (await send([item], actor))[0];
  assert.ok(row("999").disputed);
  assert.equal((await one(verify("999")))?.ok, false);
  assert.deepEqual(await snapshot(), ["285", "148", "137", "60", "88", "0"]);
  assert.equal((await list()).find((r) => r.id === row("999").id)?.posted, "0");
  console.log("AT-24 disputed 999, no posting or stock change PASS");
  assert.equal((await one(verify("10"), brg))?.ok, false);
  assert.equal((await send([verify("10")], eng, foreign))[0]?.ok, false);
  const partial = verify("10", "5");
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_expense_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(one(partial));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_expense_fail`;
  }
  assert.deepEqual(await snapshot(), ["285", "148", "137", "60", "88", "0"]);
  const first = await one(partial);
  assert.ok(first?.ok);
  assert.equal(first.result.remaining, "5");
  for (const [actor, home] of [
    [eng, "ENG"],
    [brg, "BRG"],
  ] as const) {
    const page = await delivery(db, actor, { tenantId, action: "INBOX", home });
    assert.equal(page.action, "INBOX");
    const checks = page.home?.tasks.find((x) => x.id === assignmentId)?.checks;
    assert.equal(
      checks?.find((c) => c.kind === "EXPENSE" && c.id === row("10").id)
        ?.quantity,
      "5",
    );
    assert.ok(checks?.some((c) => c.kind === "ACCEPT"));
  }
  assert.deepEqual(await one(partial), first);
  assert.deepEqual(await snapshot(), ["280", "143", "137", "60", "83", "5"]);
  console.log(
    "AT-19/20 allocated expense 5 of 10, free 137, replay unchanged PASS",
  );
  // One stale report between two valid ones. Verify each receipt against
  // its report and check the committed quantities again after replay.
  const mixed = [verify("3", "1"), verify("10", "5"), verify("5", "2")];
  const reviewed = await send(mixed);
  assert.deepEqual(
    reviewed.map((r) => [r.reportId, r.ok ? r.result.remaining : r.code]),
    [
      [row("3").id, "2"],
      [row("10").id, "VERSION_CONFLICT"],
      [row("5").id, "3"],
    ],
  );
  assert.deepEqual(await send(mixed), reviewed);
  assert.deepEqual(await snapshot(), ["277", "140", "137", "60", "80", "8"]);
  console.log("AT-21 two posted, one VERSION_CONFLICT, replay unchanged PASS");
  const batch = [
    verify("3", "2", 2),
    verify("10"),
    verify("999", "-5"),
    verify("5", "3", 2),
  ];
  const results = await send(batch);
  assert.deepEqual(
    results.map((x) => x.ok),
    [true, false, false, true],
  );
  assert.deepEqual(await send(batch), results);
  assert.deepEqual(await snapshot(), ["272", "135", "137", "60", "75", "13"]);
  const race = await Promise.all([
    one(verify("10", "5", 2)),
    one(verify("10", "5", 2)),
  ]);
  assert.equal(race.filter((r) => r?.ok).length, 1);
  const over = await one(verify("20"));
  assert.ok(over?.ok);
  assert.equal(over.result.excess, "18");
  const beforeDecision = await snapshot();
  assert.deepEqual(beforeDecision, ["247", "110", "137", "60", "50", "38"]);
  const resolve = {
    kind: "RESOLVE",
    reportId: row("20").id,
    expectedVersion: 2,
    commandKey: randomUUID(),
    reason: "QA",
  };
  assert.equal((await one(resolve))?.ok, false);
  assert.equal((await one(resolve, dir))?.ok, true);
  const actual = await snapshot();
  assert.deepEqual(actual, ["247", "110", "137", "60", "50", "38"]);
  assert.deepEqual(actual, beforeDecision);
  console.log("AT-23 excess 18, consumed 38 before and after decision PASS");
  await writeBrigade(db, eng, {
    ...base,
    kind: "REVIEW",
    submissionId: work.id,
    accepted: "0",
    segment: "",
    reason: "QA",
    defect: { due: "2099-12-31", action: null, photo: null },
    expectedVersion: work.version,
    commandKey: randomUUID(),
  });
  assert.deepEqual(await snapshot(), actual);
  console.log("AT-06 zero work accepted, consumed 38 unchanged PASS");
  const correction = await writeBrigade(db, brg, {
    ...submit,
    expectedVersion: work.version + 1,
    commandKey: randomUUID(),
    correctionOf: work.id,
    consumption: [line("2")],
  });
  const repeat = (await list()).find((r) => r.submissionId === correction.id);
  assert.ok(repeat?.repeat);
  assert.equal(repeat.allowance, "0");
  const currentReport = async () =>
    (
      await readPowers(db, eng, {
        tenantId,
        projectId,
        document: "confirmUsage",
        documentId: repeat.id,
      })
    ).documents[0];
  assert.equal((await currentReport())?.status, "READY");
  assert.equal(
    (
      await readPowers(db, eng, {
        tenantId,
        projectId,
        document: "acceptWork",
        documentId: correction.id,
      })
    ).documents[0]?.status,
    "READY",
  );
  assert.equal(
    (
      await one({
        kind: "CLARIFY",
        commandKey: randomUUID(),
        reportId: repeat.id,
        expectedVersion: 1,
        reason: "QA",
      })
    )?.ok,
    true,
  );
  assert.equal((await currentReport())?.status, "CLARIFY");
  assert.equal(
    (
      await one({
        kind: "PRESENT",
        commandKey: randomUUID(),
        reportId: repeat.id,
        expectedVersion: 2,
        quantity: "2",
        confirmed: true,
        reason: "QA",
      })
    )?.ok,
    true,
  );
  assert.deepEqual(await snapshot(), actual);
  const summary = await readReports(db, eng, {
    tenantId,
    report: "R04",
    projectId,
    materialId: source.material,
  });
  const returned = summary.rows.find((r) =>
    r.documents.some((doc) => doc.id === repeat.id),
  );
  assert.equal(returned?.status, "RETURNED");
  assert.equal(
    returned.measures.find((m) => m.key === "deviationPercent")?.value,
    null,
  );
  assert.deepEqual(
    await readReports(db, eng, { ...balanceQuery, asOf: crew.asOf }),
    crew,
  );
  console.log(
    "ROLE-REPORTS-16 R02 historical work holds include pending, R04 zero denominator PASS",
  );
  assert.equal(returned.measures.find((m) => m.key === "posted")?.value, "0");
  assert.equal(
    returned.measures.find((m) => m.key === "allowance")?.value,
    "0",
  );
  assert.ok(
    summary.rows.some((r) => r.documents.some((doc) => doc.kind === "VERIFY")),
  );
  console.log(
    "OPS-20 R04 verified and unposted quantities, zero allowance PASS",
  );
  await assert.rejects(db.$executeRaw`DELETE FROM consumption_event`, /42501/);
  console.log(
    "OPS-14 AT-06/19/20/21/22/23/24 PASS partial, mixed batch, rollback, overrun, dispute, technical rejection, repeat and physical check",
  );
}
