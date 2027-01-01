import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import { applyFill, previewFill } from "../src/modules/catalog/fill-service.js";
import { writeCatalog } from "../src/modules/catalog/service.js";
import { readPlan } from "../src/modules/projects/plans.js";
import { directorJournal } from "../src/modules/audit/journal.js";
import { readAudit } from "../src/modules/audit/service.js";

export async function exerciseFill(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  eng: Identity,
  tenantId: string,
  foreign: string,
  projectId: string,
) {
  const row = {
    line: 2,
    code: "QA-SP-25",
    label: "Тест импорта 25",
    labelKy: "Импорт сыноосу 25",
    category: "Отдельный раздел 25",
    symbol: "км",
    usageType: "CONSUMABLE",
    trackingMode: "QUANTITY",
  };
  const input = {
    tenantId,
    language: "ru",
    target: { kind: "MATERIALS" },
    source: { kind: "EXCEL", rows: [row, { ...row, line: 3 }] },
    skip: [],
  };
  const preview = (q: object) => previewFill(db, dir, q);
  const save = (q: object) => applyFill(db, dir, q);
  const check = await preview(input);
  assert.equal(check.rows[1]?.state, "DUPLICATE");
  assert.equal(check.added, 1);
  assert.equal(check.units, 1);
  const cmd = { ...input, digest: check.digest, commandKey: randomUUID() };
  const work = {
    ...input,
    target: { kind: "WORKS", projectId },
    source: {
      kind: "EXCEL",
      rows: [
        {
          ...row,
          code: "QA-W25",
          label: "Тест вида 25",
          labelKy: "Түр сыноосу 25",
          usageType: "",
          trackingMode: "",
        },
      ],
    },
  };
  const wrong = {
    ...work,
    target: { ...work.target, projectId: randomUUID() },
  };
  for (const q of [input, work]) {
    await assert.rejects(previewFill(db, eng, q), { status: 403 });
    await assert.rejects(preview({ ...q, tenantId: foreign }), { status: 403 });
    await assert.rejects(save({ ...cmd, ...q, tenantId: foreign }), {
      status: 403,
    });
  }
  await assert.rejects(preview(wrong), { status: 404 });
  await assert.rejects(save({ ...cmd, ...wrong }), { status: 404 });
  await assert.rejects(preview({ ...input, actorId: dir.actorId }), {
    status: 422,
  });
  await assert.rejects(preview({ ...input, skip: [22] }), { status: 422 });
  await assert.rejects(save({ ...cmd, skip: [2] }), { status: 409 });
  const state = () => owner.$queryRaw`SELECT
 (SELECT count(*) FROM catalog_material WHERE tenant_id=${tenantId}::uuid) AS items,
 (SELECT count(*) FROM catalog_measurement_unit WHERE tenant_id=${tenantId}::uuid) AS units,
 (SELECT count(*) FROM catalog_category WHERE tenant_id=${tenantId}::uuid) AS categories,
 (SELECT count(*) FROM catalog_event WHERE tenant_id=${tenantId}::uuid) AS facts,
 (SELECT count(*) FROM project_work_type WHERE tenant_id=${tenantId}::uuid) AS works,
 (SELECT count(*) FROM project_work_event WHERE tenant_id=${tenantId}::uuid) AS history,
 (SELECT count(*) FROM command_audit WHERE tenant_id=${tenantId}::uuid) AS audit`;
  const inventory = () => owner.$queryRaw`SELECT
 (SELECT count(*) FROM inventory_fact WHERE tenant_id=${tenantId}::uuid) AS facts,
 (SELECT count(*) FROM inventory_balance WHERE tenant_id=${tenantId}::uuid) AS balances`;
  const initial = await state(),
    stock = await inventory();
  const plans = () => readPlan(db, dir, { tenantId, projectId });
  const prior = await plans();
  const works = {
    ...work,
    digest: (await preview(work)).digest,
    commandKey: randomUUID(),
  };
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_fill_rollback CHECK(false) NOT VALID`;
  try {
    for (const batch of [cmd, works]) {
      await assert.rejects(save(batch), { code: "P2010" });
      assert.deepEqual(await state(), initial);
    }
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_fill_rollback`;
  }
  const [one, two] = await Promise.all([save(cmd), save(cmd)]);
  assert.deepEqual(one, two);
  assert.equal(one.added, 1);
  await assert.rejects(applyFill(db, eng, cmd), { status: 403 });
  await assert.rejects(save({ ...cmd, language: "ky" }), {
    code: "KEY_CONFLICT",
  });
  await assert.rejects(save({ ...cmd, commandKey: randomUUID() }), {
    code: "VERSION_CONFLICT",
  });
  const joins = await owner.$queryRaw<
    { n: bigint }[]
  >`SELECT count(*) AS n FROM command_audit a
  JOIN command_outbox o ON o.event_id=a.id JOIN catalog_event c ON c.id=a.fact_id AND c.tenant_id=a.tenant_id
  WHERE a.command_key=${cmd.commandKey}::uuid AND c.kind='CREATE' AND c.payload->>'importId'=a.fact_id::text`;
  assert.equal(joins[0]?.n, 1n);
  const [item] = await owner.$queryRaw<
    { id: string; categoryId: string }[]
  >`SELECT id,category_id AS "categoryId" FROM catalog_material WHERE tenant_id=${tenantId}::uuid AND source_code=${row.code}`;
  assert.ok(item);
  const edited = await writeCatalog(db, dir, {
    tenantId,
    ...item,
    commandKey: randomUUID(),
    kind: "EDIT",
    name: "Название компании 25",
    expectedVersion: 1,
  });
  const repeated = await preview(input);
  assert.equal(repeated.added, 0);
  assert.equal(repeated.rows[0]?.match, "Название компании 25");
  assert.equal(
    (
      await preview({
        ...input,
        source: {
          kind: "EXCEL",
          rows: [{ ...row, code: "other", labelKy: "" }],
        },
      })
    ).rows[0]?.state,
    "NAME",
  );
  await writeCatalog(db, dir, {
    tenantId,
    id: item.id,
    commandKey: randomUUID(),
    kind: "SET_ACTIVE",
    active: false,
    expectedVersion: edited.version,
  });
  assert.equal((await preview(input)).rows[0]?.state, "INACTIVE");
  assert.deepEqual(await save(cmd), one);
  const changed = await preview(work);
  assert.equal(changed.added, 1);
  assert.equal(changed.units, 0);
  assert.notEqual(changed.digest, works.digest);
  await assert.rejects(save(works), { status: 409 });
  const race = await Promise.allSettled([
    save({ ...works, digest: changed.digest }),
    save({ ...works, commandKey: randomUUID(), digest: changed.digest }),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const loser = race.find((r) => r.status === "rejected");
  assert.ok(
    loser?.reason instanceof Error &&
      loser.reason.message === "VERSION_CONFLICT",
  );
  const history = await owner.$queryRaw<
    { n: bigint }[]
  >`SELECT count(*) AS n FROM project_work_event e
 JOIN command_audit a ON a.fact_id=e.id AND a.tenant_id=e.tenant_id
 JOIN command_outbox o ON o.event_id=a.id
 WHERE e.tenant_id=${tenantId}::uuid AND e.snapshot->>'code'='QA-W25' AND e.snapshot->>'importId'=e.id::text`;
  assert.equal(history[0]?.n, 1n);
  const events = await owner.$queryRaw<{ id: string; operation: string }[]>`
    SELECT id,operation FROM command_audit WHERE tenant_id=${tenantId}::uuid AND actor_id=${dir.actorId}::uuid
    AND operation IN ('plans.write','catalog.write') AND result->>'added' IS NOT NULL`;
  assert.equal(events.length, 2);
  for (const { id, operation } of events) {
    const expected =
      operation === "plans.write" ? "WORK_IMPORT" : "CATALOG_IMPORT";
    const detail = await directorJournal(db, dir, {
      tenantId,
      mode: "detail",
      event: id,
    });
    const entry = await readAudit(db, dir, { tenantId, entryId: id });
    for (const record of [detail.events[0], entry.events[0]]) {
      assert.equal(record?.action, expected);
      assert.equal(record.after, "1");
    }
  }
  assert.deepEqual((await plans()).lines, prior.lines);
  assert.deepEqual(await inventory(), stock);
  console.log(
    "OPS-02/08 Excel import: isolation, validation, replay, race, stale preview, edited and archived records, transactions, audit/outbox, unchanged plans and stock PASS",
  );
}
