import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
export async function prepareSite(send, projectId, card) {
  const {
    house,
    staff,
    inventory,
    works: [work],
    stock: [mix, tool],
  } = card;
  const { members } = await send("DIR", "access/directory");
  const member = (label) => members.find((m) => m.label === label).id;
  const foremanId = member(staff.foreman),
    leaderId = member(staff.leader),
    keeper = member(staff.keeper),
    receiver = member(staff.receiver);
  const update = (body) =>
    send("DIR", "projects/command", { projectId, ...body });
  const view = () => send("DIR", "projects/query", { projectId });
  const { nodes } = await view();
  const blocks = nodes.filter((n) => n.level === "BLOCK");
  assert.equal(blocks.length, Number(house.blocks));
  for (const b of blocks)
    assert.equal(
      nodes.filter((n) => n.parentId === b.id && n.level === "FLOOR").length,
      Number(house.levels),
    );
  const block = blocks.find((n) => n.label === work.block);
  const floor = nodes.find(
    (n) =>
      n.parentId === block.id && n.level === "FLOOR" && n.label === work.level,
  );
  const { nodeId: zoneId } = await update({
    kind: "ADD_NODE",
    level: "ZONE",
    parentId: floor.id,
    expectedVersion: 1,
    label: work.zone,
  });
  await update({ kind: "ACTIVATE", expectedVersion: 2 });
  await update({ kind: "ASSIGN_FOREMAN", foremanId, expectedVersion: 3 });
  const active = (await view()).projects.find((p) => p.id === projectId);
  assert.equal(active.name, house.project);
  assert.equal(active.status, "ACTIVE");
  console.log("Pilot project active, layout and zone verified");
  const reason = "Сверка по учебной ведомости " + inventory.document;
  const grant = (role, membershipId, kind, resourceId) =>
    send("DIR", "access/assignment", {
      role,
      membershipId,
      kind,
      resourceId,
      active: true,
      reason,
      policies: [],
      expectedVersion: 0,
      generation: null,
    });
  const team = (actor, body) => send(actor, "projects/brigades/command", body);
  const { id: brigadeId } = await team("DIR", {
    kind: "CREATE_BRIGADE",
    leaderId,
    label: staff.crew,
  });
  await grant("BRG", leaderId, "crew", brigadeId);
  const plan = (body) =>
    send("DIR", "projects/plans/command", { projectId, ...body });
  const { id: unitId } = await plan({
    kind: "UNIT",
    symbol: work.unit,
    scale: 2,
  });
  const { id: workTypeId } = await plan({
    kind: "WORK",
    unitId,
    label: work.work,
    labelKy: "Дубалдарды шыбоо",
    category: "Отделка",
    code: "KJ01",
  });
  const { id: lineId } = await plan({
    kind: "APPROVE",
    zoneId,
    workTypeId,
    quantity: work.volume,
    deadline: work.due,
    note: null,
  });
  const storage = (body, actor = "DIR", status) =>
    send(actor, "projects/storage/command", body, status);
  async function warehouse(name, holderId, projectId) {
    const { id } = await storage({
      kind: "WAREHOUSE",
      name,
      holderId,
      projectId,
    });
    await grant("WH", holderId, "warehouse", id);
    return id;
  }
  const warehouseId = await warehouse(staff.warehouse, keeper, projectId);
  const depot = await warehouse(staff.depot, receiver, null);
  const location = async (
    type,
    name,
    holderId = keeper,
    houseId = warehouseId,
  ) =>
    (
      await storage({
        kind: "LOCATION",
        type,
        name,
        holderId,
        warehouseId: houseId,
        brigadeId: type === "BRIGADE" ? brigadeId : null,
      })
    ).id;
  const site = await location("ZONE", mix.location);
  const transit = await location("TRANSIT", "Транзит");
  const quarantine = await location("QUARANTINE", "Карантин");
  await location("ZONE", "Приёмка", receiver, depot);
  const catalog = (body) => send("DIR", "catalog/command", body);
  const { id: categoryId } = await catalog({
    kind: "CATEGORY",
    name: "Материалы объекта",
  });
  async function item(row) {
    const { id: unitId } = await catalog({
      kind: "UNIT",
      symbol: row.unit,
      scale: 0,
    });
    const { id: materialId } = await catalog({
      kind: "CREATE",
      name: row.item,
      categoryId,
      unitId,
      usageType: row.serial ? "RETURNABLE" : "CONSUMABLE",
      trackingMode: row.serial ? "INDIVIDUAL" : "QUANTITY",
    });
    return {
      materialId,
      assetId: row.serial ? randomUUID() : null,
      actual: row.amount,
    };
  }
  const materials = [await item(mix), await item(tool)];
  console.log("Pilot brigade, plan, two warehouses and catalog verified");
  let expectedVersion = 0;
  const event = (kind, fields = {}) => ({
    kind,
    confirmed: true,
    warehouseId,
    document: inventory.document,
    reason,
    expectedVersion: expectedVersion++,
    ...fields,
  });
  await storage(event("START_COUNT", { mode: "OPENING" }), "WH");
  for (const locationId of [site, transit, quarantine]) {
    await storage(event("LOCK_ZONE", { locationId }), "WH");
    await storage(
      event("COUNT_ZONE", {
        locationId,
        lines: locationId === site ? materials : [],
      }),
      "WH",
    );
  }
  const confirm = event("CONFIRM_COUNT", { commandKey: randomUUID() });
  await storage(confirm, "WH", 403);
  const receipt = await storage(confirm);
  assert.deepEqual(await storage(confirm), receipt);
  const { assetId, materialId } = materials[1];
  await send("WH", "projects/transfers/command", {
    kind: "REGISTER_ASSET",
    assetId,
    materialId,
    inventoryNumber: tool.serial,
    kit: "Бур и кейс",
    locationId: site,
    document: inventory.document,
    reason,
    confirmed: true,
    expectedVersion: 1,
  });
  const balances = (actor) =>
    send(actor, "projects/storage/query", { viewRole: "WH" });
  const current = await balances("WH");
  for (const { materialId, actual } of materials) {
    const row = current.balances.find(
      (b) => b.materialId === materialId && b.locationId === site,
    );
    assert.equal(row?.physical, actual);
    assert.equal(row.held, "0");
  }
  assert.equal(
    current.movements.filter((m) => m.kind === "OPENING").length,
    materials.length,
  );
  assert.equal((await balances("CENTRAL")).balances.length, 0);
  console.log(
    "Pilot opening approved once, 75 bags and one tool, warehouse isolation verified",
  );
  const { id: assignmentId } = await team("ENG", {
    projectId,
    brigadeId,
    kind: "ASSIGN",
    lineId,
    revision: 1,
    segment: work.zone,
    quantity: work.volume,
    description: work.work,
    deadline: work.due,
  });
  await location("BRIGADE", "Бригада", leaderId);
  await team("BRG", {
    kind: "ACK",
    projectId,
    brigadeId,
    assignmentId,
    expectedVersion: 1,
  });
  console.log("Pilot 120 sqm task acknowledged, project ACTIVE");
}
