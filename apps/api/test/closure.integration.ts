import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import {
  changeAssignment,
  type Identity,
} from "../src/modules/access/service.js";
import { writeProject, readProjects } from "../src/modules/projects/service.js";
import { writePlan } from "../src/modules/projects/plans.js";
import { writeBrigade } from "../src/modules/projects/brigades.js";
import { writeStorage } from "../src/modules/storage/service.js";
import { writeCatalog } from "../src/modules/catalog/service.js";
import { postInventory } from "../src/modules/inventory/ledger.js";
type Member = Identity & { membershipId: string };
export async function exerciseClosure(
  owner: PrismaClient,
  db: PrismaClient,
  dir: Member,
  eng: Member,
  wh: Member,
  brg: Member,
  tenantId: string,
  foreign: string,
  brigadeId: string,
) {
  const key = () => ({ tenantId, commandKey: randomUUID() });
  const { projectId } = await writeProject(db, dir, {
    ...key(),
    kind: "CREATE",
    name: "LC-15",
    address: null,
    foremanId: eng.membershipId,
    layout: { blocks: 1, floors: 1 },
  });
  const read = () => readProjects(db, dir, { tenantId, projectId });
  const floor = (await read()).nodes?.find((n) => n.level === "FLOOR");
  assert.ok(floor);
  const zoneId = (
    await writeProject(db, dir, {
      ...key(),
      projectId,
      kind: "ADD_NODE",
      level: "ZONE",
      expectedVersion: 1,
      parentId: floor.id,
      label: "LC",
    })
  ).nodeId;
  await writeProject(db, dir, {
    ...key(),
    projectId,
    kind: "ACTIVATE",
    expectedVersion: 2,
  });
  const close = {
    ...key(),
    projectId,
    kind: "CLOSE_PROJECT",
    expectedVersion: 3,
    confirmed: true,
  };
  const check = async (...wanted: string[]) => {
    const groups = (await read()).closure?.blockers.map((b) => b.category);
    for (const kind of wanted)
      assert.ok(
        groups?.some((x) => x === kind),
        kind + " missing: " + groups,
      );
    await assert.rejects(writeProject(db, dir, close), { status: 409 });
  };
  await check("COUNT");
  const work = (data: object) =>
    writePlan(db, dir, { ...key(), projectId, ...data });
  const area = (await work({ kind: "UNIT", symbol: "LC-m²", scale: 2 })).id;
  const workTypeId = (
    await work({
      kind: "WORK",
      unitId: area,
      label: "LC finish",
      category: "LC",
      code: "LC15",
      labelKy: "LC иш",
    })
  ).id;
  const deadline = "2027-03-01";
  const lineId = (
    await work({
      kind: "APPROVE",
      workTypeId,
      zoneId,
      quantity: "100",
      deadline,
      note: null,
    })
  ).id;
  const assign = await writeBrigade(db, eng, {
    ...key(),
    projectId,
    brigadeId,
    kind: "ASSIGN",
    lineId,
    revision: 1,
    quantity: "100",
    description: "LC",
    segment: "LC",
    deadline,
  });
  const task = { projectId, brigadeId, assignmentId: assign.id };
  for (const [i, kind] of ["ACK", "START"].entries())
    await writeBrigade(db, brg, {
      ...key(),
      ...task,
      kind,
      expectedVersion: i + 1,
    });
  const submission = await writeBrigade(db, brg, {
    ...key(),
    ...task,
    kind: "SUBMIT",
    quantity: "100",
    started: "2026-01-01",
    finished: "2026-01-02",
    comment: "LC",
    attachmentId: null,
    expectedVersion: 3,
  });
  await check("WORK");
  await writeBrigade(db, eng, {
    ...key(),
    ...task,
    kind: "REVIEW",
    submissionId: submission.id,
    accepted: "100",
    reason: "",
    segment: "LC",
    expectedVersion: 4,
  });
  assert.equal((await read()).projects[0]?.progress?.[0]?.accepted, "100");
  const catalog = (x: object) => writeCatalog(db, dir, { ...key(), ...x });
  const unitId = (await catalog({ kind: "UNIT", symbol: "LC-pcs", scale: 0 }))
    .id;
  const categoryId = (await catalog({ kind: "CATEGORY", name: "LC equipment" }))
    .id;
  const make = async (usageType: string) =>
    (
      await catalog({
        kind: "CREATE",
        categoryId,
        unitId,
        usageType,
        name: "LC " + usageType,
        trackingMode: "QUANTITY",
      })
    ).id;
  const material = await make("CONSUMABLE"),
    tool = await make("RETURNABLE");
  async function warehouse(site: string | null) {
    const create = (x: object) =>
      writeStorage(db, dir, { ...key(), holderId: wh.membershipId, ...x });
    const w = (
      await create({
        kind: "WAREHOUSE",
        name: site ? "LC site" : "LC central",
        projectId: site,
      })
    ).id;
    await changeAssignment(db, dir, {
      ...key(),
      role: "WH",
      membershipId: wh.membershipId,
      kind: "warehouse",
      resourceId: w,
      expectedVersion: 0,
      generation: null,
      active: true,
      reason: "LC",
      policies: [],
    });
    const id = (
      await create({
        kind: "LOCATION",
        type: "ZONE",
        name: "LC zone",
        warehouseId: w,
        brigadeId: null,
      })
    ).id;
    return { id, w };
  }
  const { id: site, w } = await warehouse(projectId),
    { id: central } = await warehouse(null);
  // As in inventory.integration, supply the source fixture, never mock stock or its locks.
  const post = (
    kind: string,
    materialId: string,
    quantity: string,
    from: string | null,
    to: string | null,
    fromVersion = 0,
    toVersion = 0,
  ) => {
    const doc = {
      ...key(),
      sourceId: randomUUID(),
      reference: "LC-" + kind,
      effectiveAt: new Date().toISOString(),
      lines: [
        {
          kind,
          lineId: randomUUID(),
          materialId,
          unitId,
          quantity,
          assetId: null,
          from,
          to,
          fromVersion,
          toVersion,
        },
      ],
    };
    return postInventory(db, wh, doc, async () => doc);
  };
  await post("OPENING", material, "1000", null, site);
  await post("OPENING", tool, "1", null, site);
  await post("CONSUMPTION", material, "220", site, null, 1);
  await post("DISPOSAL", material, "10", site, null, 2);
  let v = 0;
  const count = async (lines: object[]) => {
    for (const [kind, options] of [
      ["START_COUNT", { mode: "CLOSURE" }],
      ["LOCK_ZONE", { locationId: site }],
      ["COUNT_ZONE", { locationId: site, lines }],
      ["CONFIRM_COUNT", {}],
    ] as const) {
      await writeStorage(db, kind === "CONFIRM_COUNT" ? dir : wh, {
        ...key(),
        warehouseId: w,
        kind,
        expectedVersion: v++,
        confirmed: true,
        document: "LC-" + v,
        reason: "LC",
        ...options,
      });
    }
  };
  const measured = (a: string, b: string) => [
    { materialId: material, actual: a, assetId: null },
    { materialId: tool, actual: b, assetId: null },
  ];
  await count(measured("770", "1"));
  await check("STOCK", "ASSET");
  await post("MOVE", material, "770", site, central, 3);
  await post("MOVE", tool, "1", site, central, 1);
  await check("COUNT");
  await count(measured("0", "0"));
  assert.equal((await read()).closure?.state, "READY_TO_CLOSE");
  await assert.rejects(writeProject(db, eng, close), { status: 403 });
  await assert.rejects(writeProject(db, dir, { ...close, tenantId: foreign }), {
    status: 403,
  });
  await assert.rejects(
    writeProject(db, dir, { ...close, expectedVersion: 2 }),
    { status: 409 },
  );
  await owner.$executeRaw`ALTER TABLE command_outbox ADD CONSTRAINT qa_close CHECK(false) NOT VALID`;
  try {
    await assert.rejects(writeProject(db, dir, close));
  } finally {
    await owner.$executeRaw`ALTER TABLE command_outbox DROP CONSTRAINT qa_close`;
  }
  assert.equal((await read()).projects[0]?.status, "ACTIVE");
  const receive = () => post("MOVE", material, "1", central, site, 1, 4);
  const [done, moved] = await Promise.allSettled([
    writeProject(db, dir, close),
    receive(),
  ]);
  assert.notEqual(done.status, moved.status);
  if (moved.status === "fulfilled") {
    await check("COUNT", "STOCK");
    await post("MOVE", material, "1", site, central, 5, 2);
    await check("COUNT");
    await count(measured("0", "0"));
  }
  const receipt = await writeProject(db, dir, close);
  assert.equal(receipt.version, 4);
  assert.deepEqual(await writeProject(db, dir, close), receipt);
  const closed = await read();
  assert.equal(closed.projects[0]?.status, "CLOSED");
  assert.equal(closed.history?.[0]?.kind, "CLOSE_PROJECT");
  await assert.rejects(
    post(
      "RECEIPT",
      material,
      "1",
      null,
      site,
      0,
      moved.status === "fulfilled" ? 6 : 4,
    ),
    { status: 409 },
  );
  await assert.rejects(
    writeProject(db, dir, {
      ...key(),
      kind: "EDIT_PROJECT",
      projectId,
      expectedVersion: 4,
      name: "changed",
      address: null,
    }),
    { status: 409 },
  );
  await assert.rejects(
    writeStorage(db, dir, {
      ...key(),
      kind: "LOCATION",
      holderId: wh.membershipId,
      warehouseId: w,
      name: "Late zone",
      type: "ZONE",
      brigadeId: null,
    }),
    { status: 409 },
  );
  const totals = await db.$queryRaw<
    { physical: string }[]
  >`SELECT physical::text FROM inventory_balance WHERE tenant_id=${tenantId}::uuid AND location_id=${central}::uuid ORDER BY physical`;
  assert.deepEqual(
    totals.map((x) => x.physical),
    ["1", "770"],
  );
  console.log(
    "OPS-22 AT-43 100 accepted, 770 central + 220 consumed + 10 disposed, tool 1, LC-F02 recount, race, rollback, replay and post-close guard PASS",
  );
}
