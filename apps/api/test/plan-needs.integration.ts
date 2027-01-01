import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import { directorJournal } from "../src/modules/audit/journal.js";
import { readAudit } from "../src/modules/audit/service.js";
import { readWorkLibrary } from "../src/modules/projects/work-library-service.js";
import { writePlan } from "../src/modules/projects/plans.js";
import { writeCatalog } from "../src/modules/catalog/service.js";
import { edition as materialEdition } from "../src/modules/catalog/library/index.js";
import { writeNorms, readNorms } from "../src/modules/norms/service.js";
import {
  readPlanNeeds,
  writePlanNeeds,
  writeReplenishment,
} from "../src/modules/norms/plan.js";

export async function exercisePlanNeeds(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  eng: Identity,
  tenantId: string,
  foreign: string,
  projectId: string,
  zoneId: string,
) {
  const scope = { tenantId, projectId };
  const facts = () =>
    db.$queryRaw`SELECT count(*) FROM inventory_fact WHERE tenant_id=${tenantId}::uuid`;
  const stock = await facts();
  const code = "BC-W12-001";
  const library = await readWorkLibrary(db, dir, {
    ...scope,
    search: code,
    language: "ru",
  });
  const work = library.items.find((w) => w.code === code);
  assert.ok(work);
  const w = await writePlan(db, dir, {
    ...scope,
    kind: "ADOPT_WORK",
    code,
    expectedUnitId: work.unitId,
    language: "ru",
    edition: library.edition,
    commandKey: randomUUID(),
  });
  const approve = (quantity: string, workTypeId = w.id) =>
    writePlan(db, dir, {
      ...scope,
      workTypeId,
      zoneId,
      kind: "APPROVE",
      quantity,
      deadline: "2027-05-06",
      note: null,
      commandKey: randomUUID(),
    });
  const a = await approve("10.01"),
    b = await approve("2");
  const adopt = (code: string) =>
    writeCatalog(db, dir, {
      tenantId,
      commandKey: randomUUID(),
      kind: "ADOPT",
      edition: materialEdition,
      language: "ru",
      code,
    });
  const concrete = await adopt("concrete.ready.250"),
    sand = await adopt("concrete.sand.200");
  const single = { ...scope, lineId: a.id };
  const query = () => readPlanNeeds(db, dir, single);
  const overview = () => readPlanNeeds(db, dir, scope);
  const save = (snapshot: string) => ({
    ...scope,
    snapshot,
    commandKey: randomUUID(),
  });
  await assert.rejects(readPlanNeeds(db, eng, single), { status: 403 });
  await assert.rejects(
    readPlanNeeds(db, dir, { ...single, tenantId: foreign }),
    { status: 403 },
  );
  await assert.rejects(
    readPlanNeeds(db, dir, { ...single, lineId: randomUUID() }),
    { status: 404 },
  );
  const page = await query();
  assert.equal(page.pending, 0);
  assert.equal(page.matches, 2);
  assert.equal(page.candidates[0]?.suggestion?.rate, "1");
  assert.equal(page.candidates[0]?.materialId, concrete.id);
  const search = await readPlanNeeds(db, dir, {
    ...single,
    search: "concrete.sand.200",
  });
  assert.equal(search.candidates[0]?.materialId, sand.id);
  assert.equal(search.candidates[0]?.suggestion, null);
  const send = (body: object) =>
    writeNorms(db, dir, {
      ...single,
      materialId: concrete.id,
      planRevision: 1,
      commandKey: randomUUID(),
      ...body,
    });
  const norm = {
    kind: "APPROVE",
    level: "BASE",
    expectedVersion: 0,
    basis: "QA 26",
    verified: true,
    materialVersion: 1,
    workVersion: 1,
    rate: "1.005",
    includesLoss: false,
    reserve: "2.5",
  };
  const base = await send(norm);
  const first = await overview();
  assert.equal(
    first.totals.find((r) => r.materialId === concrete.id)?.quantity,
    "12.37180125",
  );
  const override = await send({
    ...norm,
    level: "LINE",
    includesLoss: true,
    rate: "1.01",
    reserve: "0",
  });
  await assert.rejects(writePlanNeeds(db, dir, save(first.snapshot)), {
    status: 409,
  });
  const manual = {
    kind: "MANUAL",
    materialId: sand.id,
    reason: "QA 26",
    quantity: "1",
  };
  await send(manual);
  await send({ ...manual, quantity: "2" });
  const next = await overview();
  assert.equal(
    next.totals.find((r) => r.materialId === concrete.id)?.quantity,
    "12.17035",
  );
  assert.equal(
    next.totals.find((r) => r.materialId === sand.id)?.quantity,
    "2",
  );
  assert.equal(
    next.lines.find((r) => r.lineId === b.id)?.entries[0]?.norm?.id,
    base.id,
  );
  assert.equal(
    next.lines
      .find((r) => r.lineId === a.id)
      ?.entries.find((r) => r.materialId === concrete.id)?.norm?.id,
    override.id,
  );
  const command = save(next.snapshot);
  await assert.rejects(
    writePlanNeeds(db, dir, { ...command, quantity: "10" }),
    { status: 422 },
  );
  await assert.rejects(writePlanNeeds(db, dir, { ...command, lineId: a.id }), {
    status: 409,
  });
  await assert.rejects(writePlanNeeds(db, eng, command), { status: 403 });
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_plan_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(writePlanNeeds(db, dir, command));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_plan_fail`;
  }
  assert.equal((await overview()).snapshot, next.snapshot);
  const race = await Promise.allSettled([
    writePlanNeeds(db, dir, command),
    writePlanNeeds(db, dir, save(next.snapshot)),
  ]);
  const winner = race.find((v) => v.status === "fulfilled");
  assert.ok(winner);
  assert.equal(winner.value.saved, 2);
  assert.equal(
    race.filter(
      (v) =>
        v.status === "rejected" &&
        v.reason instanceof Error &&
        v.reason.message === "VERSION_CONFLICT",
    ).length,
    1,
  );
  const [event] = await owner.$queryRaw<
    { commandKey: string; count: bigint }[]
  >`SELECT a.command_key AS "commandKey",count(*) AS count FROM command_audit a JOIN command_outbox o ON o.event_id=a.id JOIN material_need n ON n.tenant_id=a.tenant_id AND n.calculation_id=a.fact_id WHERE a.tenant_id=${tenantId}::uuid AND a.fact_id=${winner.value.id}::uuid GROUP BY a.command_key`;
  assert.equal(event?.count, 2n);
  assert.ok(event);
  const events = await owner.$queryRaw<
    { id: string; operation: string }[]
  >`SELECT id,operation FROM command_audit WHERE tenant_id=${tenantId}::uuid AND (fact_id=${winner.value.id}::uuid OR fact_id=${override.id}::uuid)`;
  assert.equal(events.length, 2);
  for (const { id, operation } of events) {
    const journal = await directorJournal(db, dir, {
      tenantId,
      mode: "detail",
      event: id,
    });
    const audit = await readAudit(db, dir, { tenantId, entryId: id });
    const batch = operation === "norms.SAVE_PLAN";
    for (const row of [journal.events[0], audit.events[0]]) {
      assert.equal(row?.action, batch ? "SAVE_PLAN" : "NORM_APPROVAL");
      assert.equal(row.after, batch ? "2" : "1.01");
      if (!batch) assert.equal(row.reason, "QA 26");
    }
  }
  const replay = { ...command, commandKey: event.commandKey };
  assert.deepEqual(await writePlanNeeds(db, dir, replay), winner.value);
  await assert.rejects(
    writePlanNeeds(db, dir, { ...replay, snapshot: first.snapshot }),
    { code: "KEY_CONFLICT" },
  );
  await assert.rejects(
    writePlanNeeds(db, { ...dir, sessionId: randomUUID() }, replay),
    { status: 403 },
  );
  assert.equal((await overview()).pending, 0);
  assert.equal((await query()).replenishment, null);
  const ready = (await overview()).replenishment;
  assert.ok(ready && next.replenishment);
  assert.equal(ready.draft, null);
  assert.equal(ready.version, 0);
  const concreteRow = ready.rows.find((r) => r.materialId === concrete.id);
  assert.equal(concreteRow?.shortage, "12.17035");
  const draft = {
    ...scope,
    kind: "DRAFT",
    version: 0,
    snapshot: ready.snapshot,
    materialIds: [concrete.id, sand.id],
    commandKey: randomUUID(),
  };
  const store = (patch: object = {}) =>
    writeReplenishment(db, dir, { ...draft, ...patch });
  await assert.rejects(store({ snapshot: next.replenishment.snapshot }), {
    status: 409,
  });
  await assert.rejects(store({ materialIds: [randomUUID()] }), { status: 422 });
  await assert.rejects(store({ materialIds: [sand.id, sand.id] }), {
    status: 422,
  });
  await assert.rejects(store({ quantity: "12" }), { status: 422 });
  await assert.rejects(store({ materialIds: [] }), { status: 422 });
  await assert.rejects(store({ tenantId: foreign }), { status: 403 });
  await assert.rejects(store({ projectId: randomUUID() }), { status: 404 });
  await assert.rejects(writeReplenishment(db, eng, draft), { status: 403 });
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_draft_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(store());
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_draft_fail`;
  }
  assert.deepEqual((await overview()).replenishment, ready);
  const attempt = await Promise.allSettled([
    store(),
    store({ commandKey: randomUUID() }),
  ]);
  assert.equal(attempt.filter((x) => x.status === "fulfilled").length, 1);
  const result = attempt.find((x) => x.status === "fulfilled");
  assert.ok(result);
  assert.equal(result.value.saved, 2);
  const [receipt] = await owner.$queryRaw<
    { id: string; key: string }[]
  >`SELECT a.id,a.command_key AS key FROM command_audit a
    JOIN command_outbox o ON o.event_id=a.id WHERE a.tenant_id=${tenantId}::uuid AND a.fact_id=${result.value.id}::uuid`;
  assert.ok(receipt);
  const key = { commandKey: receipt.key };
  assert.deepEqual(await store(key), result.value);
  await assert.rejects(store({ ...key, materialIds: [concrete.id] }), {
    status: 409,
  });
  await assert.rejects(
    writeReplenishment(
      db,
      { ...dir, sessionId: randomUUID() },
      { ...draft, ...key },
    ),
    { status: 403 },
  );
  for (const row of [
    (
      await directorJournal(db, dir, {
        tenantId,
        mode: "detail",
        event: receipt.id,
      })
    ).events[0],
    (await readAudit(db, dir, { tenantId, entryId: receipt.id })).events[0],
  ]) {
    assert.equal(row?.action, "REPLENISH");
    assert.equal(row.after, "2");
  }
  const current = (await overview()).replenishment;
  assert.ok(current?.draft?.current);
  assert.equal(
    current.draft.items.find((i) => i.materialId === concrete.id)?.quantity,
    "12.17035",
  );
  await assert.rejects(store({ commandKey: randomUUID(), version: 1 }), {
    status: 409,
  });
  assert.equal(
    (
      await store({
        commandKey: randomUUID(),
        version: 1,
        materialIds: [sand.id],
      })
    ).version,
    2,
  );
  const history = () =>
    readNorms(db, dir, { tenantId, materialId: concrete.id });
  const prior = await history();
  assert.equal(prior.history.length, 2);
  assert.ok(prior.revisions.every((row) => row.basis === "QA 26"));
  await send({ ...norm, rate: "1.02", expectedVersion: 1 });
  const changed = await overview();
  assert.equal(changed.pending, 1);
  assert.equal(changed.replenishment?.draft?.current, false);
  assert.equal(changed.replenishment?.draft?.items.length, 1);
  await assert.rejects(store({ commandKey: randomUUID(), version: 2 }), {
    status: 409,
  });
  const latest = {
    version: 2,
    snapshot: changed.replenishment?.snapshot,
    commandKey: randomUUID(),
  };
  await assert.rejects(store(latest), { status: 422 });
  assert.equal(
    (await store({ ...latest, kind: "DISCARD", materialIds: [] })).saved,
    0,
  );
  assert.equal((await overview()).replenishment?.draft, null);
  assert.deepEqual(await store(key), result.value);
  assert.equal((await overview()).replenishment?.version, 3);
  console.log(
    "ROLE-MATERIAL-SHORTAGE-28 exact multi-line needs, draft, revisions, stale selection, actor, audit/outbox, replay, race, rollback PASS",
  );
  assert.deepEqual((await history()).history, prior.history);
  await writePlan(db, dir, {
    ...single,
    kind: "REVISE",
    expectedVersion: 1,
    quantity: "11",
    deadline: "2027-05-06",
    note: null,
    commandKey: randomUUID(),
  });
  await assert.rejects(writePlanNeeds(db, dir, save(changed.snapshot)), {
    status: 409,
  });
  assert.equal((await query()).totals.length, 1);
  assert.equal((await query()).totals[0]?.quantity, "11.11");
  await writeCatalog(db, dir, {
    tenantId,
    id: concrete.id,
    commandKey: randomUUID(),
    kind: "SET_ACTIVE",
    expectedVersion: 1,
    active: false,
  });
  assert.equal((await query()).totals.length, 0);
  assert.deepEqual((await history()).history, prior.history);
  assert.deepEqual(await facts(), stock);
  console.log(
    "OPS-09 stage 26: recommendations, totals, effective overrides, manual replacement, access, stale versions, concurrent save, replay, audit/outbox rollback, archive and immutable history PASS",
  );

  async function addWork(code: string) {
    const result = await readWorkLibrary(db, dir, {
      ...scope,
      search: code,
      language: "ky",
    });
    const card = result.items.find((x) => x.code === code);
    assert.ok(card);
    const record = await writePlan(db, dir, {
      ...scope,
      kind: "ADOPT_WORK",
      code,
      expectedUnitId: card.unitId,
      language: "ky",
      edition: result.edition,
      commandKey: randomUUID(),
    });
    const line = await approve("7", record.id);
    return { ...scope, lineId: line.id };
  }
  // The catalog conflict fixture deliberately leaves two piece aliases.
  // Use an area task here. The browser also covers the piece-based inspection.
  const optional = await addWork("BC-W04-001");
  const drain = await addWork("BC-W07-009");
  const absent = await readPlanNeeds(db, dir, drain);
  assert.equal(absent.lines[0]?.selection, "MATERIALS");
  assert.deepEqual(
    absent.suggestedSections.map((x) => x.code),
    ["siteworks"],
  );
  assert.equal(absent.suggested, 0);
  assert.equal(absent.pending, 0);
  assert.deepEqual(absent.totals, []);
  const empty = await readPlanNeeds(db, dir, optional);
  assert.equal(empty.lines[0]?.selection, "NO_CONSUMABLES");
  assert.equal(empty.matches, 0);
  assert.equal(empty.pending, 0);
  assert.deepEqual(empty.suggestedSections, []);
  await assert.rejects(readPlanNeeds(db, eng, drain), { status: 403 });
  await assert.rejects(
    readPlanNeeds(db, dir, { ...drain, selection: "NO_CONSUMABLES" }),
    { status: 422 },
  );
  const pipe = await adopt("siteworks.bare");
  const offered = await readPlanNeeds(db, dir, drain);
  assert.equal(offered.suggested, 1);
  assert.equal(offered.candidates[0]?.materialId, pipe.id);
  assert.deepEqual(offered.candidates[0]?.suggestion, {
    rule: "DRAWING",
    rate: null,
  });
  assert.deepEqual(offered.suggestedSections, []);
  assert.deepEqual(offered.totals, []);
  const approval = {
    ...norm,
    ...drain,
    planRevision: 1,
    materialId: pipe.id,
    commandKey: randomUUID(),
    basis: "QA 27",
    level: "LINE",
    rate: "1.2",
    reserve: "0",
  };
  await assert.rejects(writeNorms(db, dir, { ...approval, verified: false }), {
    status: 422,
  });
  await assert.rejects(writeNorms(db, dir, { ...approval, basis: " " }), {
    status: 422,
  });
  await assert.rejects(writeNorms(db, eng, approval), { status: 403 });
  assert.equal((await readPlanNeeds(db, dir, drain)).pending, 0);
  await writeNorms(db, dir, approval);
  const checked = await readPlanNeeds(db, dir, drain);
  assert.equal(checked.totals[0]?.quantity, "8.4");
  assert.equal(checked.pending, 1);
  const custom = await readPlanNeeds(db, dir, {
    ...optional,
    search: "siteworks.bare",
  });
  assert.equal(custom.candidates[0]?.suggestion, null);
  assert.equal(custom.candidates[0]?.materialId, pipe.id);
  const overrideAmount = {
    ...optional,
    planRevision: 1,
    materialId: pipe.id,
    kind: "MANUAL",
    commandKey: randomUUID(),
    quantity: "0.5",
    reason: "QA 27",
  };
  await assert.rejects(writeNorms(db, dir, { ...overrideAmount, reason: "" }), {
    status: 422,
  });
  await writeNorms(db, dir, overrideAmount);
  const exception = await readPlanNeeds(db, dir, optional);
  assert.equal(exception.lines[0]?.entries[0]?.quantity, "0.5");
  assert.equal(exception.lines[0]?.entries[0]?.norm, null);
  assert.equal(
    (await overview()).totals.find((x) => x.materialId === pipe.id)?.quantity,
    "8.9",
  );
  assert.deepEqual(await facts(), stock);
  console.log(
    "OPS-09 stage 27: missing section, exact drain, empty rate, verified approval, no-consumables exception, role and no stock PASS",
  );
}
