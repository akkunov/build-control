import assert from "node:assert/strict";
import { directorJournal } from "../src/modules/audit/journal.js";
import { readAudit } from "../src/modules/audit/service.js";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { Identity } from "../src/modules/access/service.js";
import {
  readFulfillment,
  startTracking,
} from "../src/modules/norms/fulfillment.js";
import {
  readTransfers,
  writeTransfers,
} from "../src/modules/transfers/service.js";

export function fulfillmentChecks(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Identity,
  wh: Identity,
  tenantId: string,
  foreign: string,
  warehouseId: string,
) {
  const query = { tenantId, page: 0, filter: "ALL" };
  const journal = () => readFulfillment(db, dir, query);
  const order = async (id: string) => {
    const entry = (await journal()).orders.find((r) => r.id === id);
    assert.ok(entry);
    return entry;
  };
  const options = async () =>
    (
      await readTransfers(db, wh, {
        tenantId,
        viewRole: "WH",
        fulfillments: true,
      })
    ).fulfillments ?? [];
  const post = (d: object) => writeTransfers(db, wh, d);
  return {
    async start(projectId: string) {
      await assert.rejects(readFulfillment(db, wh, query), { status: 403 });
      await assert.rejects(
        readFulfillment(db, dir, { ...query, tenantId: foreign }),
        { status: 403 },
      );
      assert.equal(
        (
          await readTransfers(db, dir, {
            tenantId,
            viewRole: "DIR",
            fulfillments: true,
          })
        ).fulfillments,
        undefined,
      );
      const page = await journal();
      const site = page.orders.find((r) => r.projectId === projectId);
      const all = page.orders.find((r) => !r.projectId);
      assert.ok(site && all);
      assert.equal(site.state, "DRAFT");
      assert.equal(all.items[0]?.ordered, "1290.5");
      const cmd = {
        tenantId,
        revisionId: site.id,
        warehouseId,
        version: site.version,
        commandKey: randomUUID(),
      };
      const send = (d: object) => startTracking(db, dir, d);
      await assert.rejects(startTracking(db, wh, cmd), { status: 403 });
      await assert.rejects(send({ ...cmd, version: cmd.version + 1 }), {
        status: 409,
      });
      await assert.rejects(send({ ...cmd, warehouseId: randomUUID() }), {
        status: 422,
      });
      await assert.rejects(send({ ...cmd, quantity: "1" }), { status: 422 });
      await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_track_fail CHECK(false) NOT VALID`;
      try {
        await assert.rejects(send(cmd));
      } finally {
        await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_track_fail`;
      }
      assert.equal((await order(site.id)).state, "DRAFT");
      const race = await Promise.allSettled([
        send(cmd),
        send({ ...cmd, commandKey: randomUUID() }),
      ]);
      assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
      if (race[0]?.status === "fulfilled")
        assert.deepEqual(await send(cmd), race[0].value);
      assert.equal((await order(site.id)).state, "OPEN");
      const selected = (await options()).find((o) => o.revisionId === site.id);
      assert.equal(selected?.remaining, "90.5");
      assert.equal(selected.version, 0);
      assert.equal(
        (
          await db.$queryRaw<
            unknown[]
          >`SELECT 1 FROM replenishment_pending WHERE tenant_id=${tenantId}::uuid AND revision_id=${site.id}::uuid`
        ).length,
        1,
      );
      const audits = await owner.$queryRaw<
        { id: string }[]
      >`SELECT a.id FROM command_audit a JOIN command_outbox o ON o.event_id=a.id WHERE a.tenant_id=${tenantId}::uuid AND a.operation='norms.TRACK' AND a.fact_id=${site.id}::uuid`;
      assert.equal(audits.length, 1);
      const [entry] = audits;
      assert.ok(entry);
      const detail = await directorJournal(db, dir, {
        tenantId,
        mode: "detail",
        event: entry.id,
      });
      const audit = await readAudit(db, dir, { tenantId, entryId: entry.id });
      assert.equal(detail.events[0]?.action, "TRACK");
      assert.equal(audit.events[0]?.action, "TRACK");
      assert.ok(JSON.stringify(detail.events[0]).includes("QA holds"));
      assert.ok(JSON.stringify(audit.events[0]).includes("QA holds"));
      console.log(
        "ROLE-SUPPLY-FULFILLMENT-31 draft, tenant, warehouse, authorization, audit, rollback and parallel start PASS",
      );
      return site.id;
    },
    async verify(
      id: string,
      delivered: string,
      remaining: string,
      corrected: string,
    ) {
      const entry = await order(id);
      assert.equal(entry.state, "PARTIAL");
      assert.deepEqual(
        [
          entry.items[0]?.ordered,
          entry.items[0]?.delivered,
          entry.items[0]?.remaining,
        ],
        ["90.5", delivered, remaining],
      );
      assert.equal(entry.items[0]?.receipts.length, 1);
      assert.equal(entry.items[0]?.receipts[0]?.corrected, corrected);
      assert.equal(entry.items[0]?.receipts[0]?.document, "EXT-1");
    },
    async finish(id: string, base: object, locationId: string, second: string) {
      const choice = (await options()).find((o) => o.revisionId === id);
      assert.ok(choice);
      assert.equal(choice.version, 2);
      assert.equal(choice.remaining, "77.5");
      const fulfillment = { revisionId: id, version: choice.version };
      const cmd = {
        ...base,
        locationId,
        tenantId,
        commandKey: randomUUID(),
        fulfillment,
        quantity: "77.5",
        document: "FINAL-31",
      };
      await assert.rejects(post({ ...cmd, quantity: "77.501" }), {
        status: 422,
      });
      await assert.rejects(
        post({ ...cmd, fulfillment: { ...fulfillment, version: 1 } }),
        { status: 409 },
      );
      await assert.rejects(
        post({
          ...cmd,
          fulfillment: { ...fulfillment, revisionId: randomUUID() },
        }),
        { status: 409 },
      );
      await assert.rejects(post({ ...cmd, unitId: randomUUID() }), {
        status: 409,
      });
      await assert.rejects(post({ ...cmd, materialId: randomUUID() }), {
        status: 409,
      });
      await assert.rejects(post({ ...cmd, document: "ext-1" }), {
        status: 409,
      });
      await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_link_fail CHECK(false) NOT VALID`;
      try {
        await assert.rejects(post(cmd));
      } finally {
        await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_link_fail`;
      }
      assert.equal((await order(id)).items[0]?.remaining, "77.5");
      const total = async () =>
        (
          await db.$queryRaw<
            { total: string }[]
          >`SELECT trim_scale(coalesce(sum(quantity),0))::text total FROM inventory_fact WHERE tenant_id=${tenantId}::uuid AND to_id IN (${locationId}::uuid,${second}::uuid) AND kind='RECEIPT'`
        )[0]?.total;
      assert.equal(await total(), "0");
      const next = {
        ...cmd,
        locationId: second,
        document: "FINAL-31-B",
        commandKey: randomUUID(),
      };
      const results = await Promise.allSettled([post(cmd), post(next)]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      const winner = results[0]?.status === "fulfilled" ? cmd : next;
      const posted = await post(winner);
      assert.equal(await total(), "77.5");
      await assert.rejects(post({ ...winner, quantity: "1" }), { status: 409 });
      await assert.rejects(
        post({ ...winner, commandKey: randomUUID(), expectedVersion: 1 }),
        { status: 409 },
      );
      assert.equal(
        (await options()).some((r) => r.revisionId === id),
        false,
      );
      const closed = await order(id);
      assert.equal(closed.state, "CLOSED");
      assert.equal(closed.items[0]?.remaining, "0");
      assert.equal(closed.items[0]?.delivered, "90.5");
      assert.ok(closed.items[0]?.receipts.some((x) => x.id === posted.id));
      assert.equal(
        (await readFulfillment(db, dir, { ...query, filter: "CLOSED" }))
          .orders[0]?.id,
        id,
      );
      await assert.rejects(
        db.$executeRaw`DELETE FROM replenishment_receipt WHERE false`,
        /42501/,
      );
      await assert.rejects(
        db.$executeRaw`UPDATE replenishment_tracking SET warehouse_id=warehouse_id WHERE false`,
        /42501/,
      );
      console.log(
        "ROLE-SUPPLY-FULFILLMENT-31 receipt 15, correction 2, divergent location race 77.5 once, closed 90.5, atomic rollback PASS",
      );
      return async () => {
        assert.equal(
          (await options()).some((x) => x.warehouseId === warehouseId),
          false,
        );
        await assert.rejects(post(winner), { status: 403 });
        console.log(
          "ROLE-SUPPLY-FULFILLMENT-31 warehouse revocation blocks replay PASS",
        );
      };
    },
  };
}
