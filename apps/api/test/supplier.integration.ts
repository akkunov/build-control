import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { supplierForm } from "@build-control/contracts/reports";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import { delivery } from "../src/modules/delivery/service.js";
import { processExport } from "../src/modules/delivery/worker.js";

type Selection = { version: number; snapshot: string };
export async function exerciseSupplier(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  other: Identity,
  tenantId: string,
  foreign: string,
  projectId: string,
  all: Selection,
  local: Selection,
) {
  const request = (view: Selection, scope: string | null) => ({
    action: "EXPORT",
    tenantId,
    language: "ru",
    format: "XLSX",
    commandKey: randomUUID(),
    query: {
      document: "REPLENISHMENT",
      tenantId,
      projectId: scope,
      version: view.version,
      snapshot: view.snapshot,
    },
  });
  const send = (body: object) => delivery(db, dir, body);
  const command = request(all, null);
  const download = (jobId: string) => ({ action: "DOWNLOAD", tenantId, jobId });
  await assert.rejects(delivery(db, other, command), { status: 403 });
  await assert.rejects(send({ ...command, tenantId: foreign }), {
    status: 422,
  });
  await assert.rejects(
    send({
      ...command,
      tenantId: foreign,
      query: { ...command.query, tenantId: foreign },
    }),
    { status: 403 },
  );
  for (const extra of [
    { quantity: "1" },
    { rows: [] },
    { actorId: dir.actorId },
    { materialId: randomUUID() },
  ]) {
    await assert.rejects(
      send({ ...command, query: { ...command.query, ...extra } }),
      { status: 422 },
    );
  }
  await assert.rejects(
    send(request({ ...all, version: all.version + 1 }, null)),
    { status: 409 },
  );
  await assert.rejects(send(request(all, projectId)), { status: 409 });
  await assert.rejects(send(request(local, null)), { status: 409 });
  await assert.rejects(send(request(local, randomUUID())), { status: 404 });
  const count = async () => {
    const [total] = await owner.$queryRaw<{ n: number }[]>`
       SELECT count(*)::int n FROM report_job WHERE tenant_id=${tenantId}::uuid AND query->>'document'='REPLENISHMENT'`;
    return total?.n;
  };
  assert.equal(await count(), 0);
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_supplier_fail CHECK(false) NOT VALID`;
  try {
    await assert.rejects(send(command));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_supplier_fail`;
  }
  assert.equal(await count(), 0);
  const [first, second] = await Promise.all([send(command), send(command)]);
  assert.equal(first.action, "EXPORT");
  assert.deepEqual(first, second);
  assert.equal(await count(), 1);
  const get = download(first.id);
  await assert.rejects(send({ ...command, language: "ky" }), { status: 409 });
  await assert.rejects(send({ ...command, format: "PDF" }), { status: 409 });
  await assert.rejects(send({ ...get, forPrint: true }), { status: 422 });
  const frozen = async (id: string, qty: string) => {
    const jobs = await owner.$queryRaw<{ snapshot: unknown }[]>`
      SELECT j.snapshot FROM report_job j JOIN command_audit a ON (a.tenant_id,a.fact_id)=(j.tenant_id,j.id)
      JOIN command_outbox o ON o.event_id=a.id
      WHERE a.operation='delivery.EXPORT' AND j.id=${id}::uuid AND j.tenant_id=${tenantId}::uuid`;
    assert.equal(jobs.length, 1);
    const form = supplierForm.parse(jobs[0]?.snapshot);
    assert.deepEqual(
      form.rows.map((x) => x.quantity),
      [qty],
    );
    assert.ok(form.rows[0]?.category && form.rows[0].unit);
    for (const internal of [
      tenantId,
      dir.actorId,
      projectId,
      all.snapshot,
      local.snapshot,
    ])
      assert(!JSON.stringify(form).includes(internal));
  };
  await frozen(first.id, "1290.5");
  await owner.$executeRaw`UPDATE report_job SET snapshot=jsonb_set(snapshot,'{rows,0,quantity}',to_jsonb('1'::text)) WHERE id=${first.id}::uuid`;
  let called = false;
  await assert.rejects(
    processExport(db, tenantId, first.id, async () => {
      called = true;
      return Buffer.alloc(0);
    }),
    /export retry/,
  );
  assert.equal(called, false);
  await owner.$executeRaw`UPDATE report_job SET snapshot=jsonb_set(snapshot,'{rows,0,quantity}',to_jsonb('1290.5'::text)) WHERE id=${first.id}::uuid`;
  await assert.rejects(
    processExport(db, tenantId, first.id, async () => {
      throw Error("QA renderer error");
    }),
    /export retry/,
  );
  const retry = await send(get);
  assert.equal(retry.action, "DOWNLOAD");
  assert.equal(retry.state, "RETRY");
  await processExport(db, tenantId, first.id);
  const ready = await send(get);
  assert.equal(ready.action, "DOWNLOAD");
  assert.equal(ready.state, "READY");
  assert.ok(
    ready.content &&
      Buffer.from(ready.content, "base64").subarray(0, 2).toString() === "PK",
  );
  await assert.rejects(delivery(db, other, get), { status: 403 });
  await assert.rejects(send({ ...get, tenantId: foreign }), { status: 403 });
  const invalid = { ...dir, sessionId: randomUUID() };
  await assert.rejects(delivery(db, invalid, get), { status: 403 });
  await assert.rejects(delivery(db, invalid, command), { status: 403 });
  const site = { ...request(local, projectId), language: "ky", format: "PDF" };
  const pdf = await send(site);
  assert.equal(pdf.action, "EXPORT");
  await frozen(pdf.id, "90.5");
  await processExport(db, tenantId, pdf.id);
  const paper = { ...download(pdf.id), forPrint: true };
  const output = await send(paper);
  assert.equal(output.action, "DOWNLOAD");
  assert.equal(output.content, null);
  assert.equal(output.form?.language, "ky");
  assert.equal(output.form?.rows[0]?.quantity, "90.5");
  assert.equal(await count(), 2);
  console.log(
    "ROLE-SUPPLIER-DOCUMENTS-30 exact shared and project drafts, authority, payload, audit/outbox, rollback, concurrent retry and rendering PASS",
  );
  return async () => {
    await assert.rejects(send(get), { status: 409 });
    await assert.rejects(send(paper), { status: 409 });
    await assert.rejects(send({ ...command, commandKey: randomUUID() }), {
      status: 409,
    });
    assert.deepEqual(await send(command), first);
    assert.equal(await count(), 2);
    console.log(
      "ROLE-SUPPLIER-DOCUMENTS-30 changed demand blocks export, print and download after rendering PASS",
    );
  };
}
