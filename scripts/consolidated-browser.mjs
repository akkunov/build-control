import assert from "node:assert/strict";
import { testInvoices } from "./invoice-browser.mjs";
import { testSupplier } from "./supplier-browser.mjs";
import { testFulfillment } from "./fulfillment-browser.mjs";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";

// A second signed-in browser records genuine stock on the disposable stand.
export async function testConsolidation({
  page,
  origin,
  browser,
  password,
  axe,
  matrix,
}) {
  const { tenantId } = await page.evaluate(
    async () =>
      (await (await fetch("/api/v1/auth/session")).json()).principal
        .memberships[0],
  );
  const post = async (route, input = {}, actor = page) =>
    actor.evaluate(
      async ({ tenantId, route, input }) => {
        const body = { tenantId, ...input };
        if (route.endsWith("/command") || route === "access/assignment")
          body.commandKey = crypto.randomUUID();
        const res = await fetch("/api/v1/auth/" + route, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok)
          throw Error(
            route + " " + input.kind + " " + res.status + " " + data.code,
          );
        return data;
      },
      { tenantId, route, input },
    );
  const before = await post("projects/norms/consolidated");
  assert.equal(before.projects.length, 1);
  const plaster = before.rows.find((x) => x.quantity === "170");
  const primer = before.rows.find((x) => x.quantity === "4.25");
  assert.ok(plaster && primer);
  const { projectId } = await post("projects/command", {
    kind: "CREATE",
    name: "QA Восток",
    address: "Бишкек",
    foremanId: null,
    layout: { blocks: 1, floors: 1, numbering: { start: 1, skipZero: true } },
  });
  assert.equal((await post("projects/norms/consolidated")).projects.length, 1);
  const { nodes } = await post("projects/query", { projectId });
  const { nodeId: zoneId } = await post("projects/command", {
    projectId,
    kind: "ADD_NODE",
    level: "ZONE",
    label: "Холл",
    parentId: nodes.find((x) => x.level === "FLOOR").id,
    expectedVersion: 1,
  });
  await post("projects/command", {
    projectId,
    kind: "ACTIVATE",
    expectedVersion: 2,
  });
  const source = await post("projects/norms/plan", {
    projectId: before.projects[0].projectId,
  });
  const work = source.lines.find((x) =>
    x.entries.some((y) => y.materialId === plaster.materialId),
  );
  const { id: lineId } = await post("projects/plans/command", {
    projectId,
    workTypeId: work.workId,
    kind: "APPROVE",
    zoneId,
    quantity: "10",
    deadline: "2099-01-01",
    note: null,
  });
  await post("projects/norms/command", {
    kind: "MANUAL",
    materialId: plaster.materialId,
    quantity: "110",
    projectId,
    lineId,
    planRevision: 1,
    reason: "QA 29",
  });
  const holderId = (await post("access/directory")).members.find(
    (x) => x.label === "QA WH",
  ).id;
  const warehouse = async (name, site) => {
    const { id: warehouseId } = await post("projects/storage/command", {
      kind: "WAREHOUSE",
      name,
      projectId: site,
      holderId,
    });
    await post("access/assignment", {
      membershipId: holderId,
      role: "WH",
      kind: "warehouse",
      resourceId: warehouseId,
      expectedVersion: 0,
      generation: null,
      active: true,
      policies: [],
      reason: "QA 29",
    });
    return (
      await post("projects/storage/command", {
        kind: "LOCATION",
        name,
        warehouseId,
        type: "ZONE",
        brigadeId: null,
        holderId,
      })
    ).id;
  };
  const central = await warehouse("Общий склад", null);
  const local = await warehouse("Восточный склад", projectId);
  const context = await browser.newContext({ locale: "ru-KG" });
  try {
    await context.addCookies([
      { name: "bc-language", value: "ru", url: origin },
    ]);
    const wh = await context.newPage();
    await wh.goto(origin + "/login");
    await wh.getByLabel(ru.auth.email).fill("rbac-wh-import@example.invalid");
    await wh
      .getByLabel(ru.auth.password)
      .and(wh.locator("input"))
      .fill(password);
    await wh.getByRole("button", { name: ru.auth.submit, exact: true }).click();
    await wh.getByText(ru.auth.signedIn, { exact: true }).waitFor();
    const { catalog } = await post(
      "projects/storage/query",
      { viewRole: "WH" },
      wh,
    );
    const receive = (
      material,
      locationId,
      quantity,
      document,
      expectedVersion = 0,
    ) =>
      post(
        "projects/transfers/command",
        {
          kind: "EXTERNAL",
          locationId,
          unitId: catalog.find((x) => x.id === material.materialId).unitId,
          materialId: material.materialId,
          assetId: null,
          document,
          quantity,
          expectedVersion,
          supplier: "QA",
          confirmed: true,
          reason: "QA 29",
        },
        wh,
      );
    await receive(plaster, central, "180", "QA29-1");
    await receive(plaster, local, "20", "QA29-2");
    await receive(primer, central, "5", "QA29-3");
    const main = page.getByRole("main");
    const panel = main.locator('section[aria-labelledby="consolidated-title"]');
    const button = (name, root = panel) =>
      root.getByRole("button", { name, exact: true });
    const find = panel
      .locator("[data-stock]")
      .filter({ has: page.locator("[data-planned]", { hasText: "280 кг" }) });
    const draft = panel.locator("[data-draft]");
    const selection = panel.locator("[data-selection]");
    const open = async (lang, theme) => {
      await page.context().addCookies([
        { name: "bc-language", value: lang, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.goto(origin + "/projects?q=Norms");
      await main.locator("[data-project-card]").first().waitFor();
      assert.equal(await main.locator("[data-project-card]").count(), 1);
      await button(
        lang === "ru" ? "Общее пополнение" : "Жалпы толуктоо",
        main,
      ).click();
      await find.waitFor();
      await page.addScriptTag({ path: axe });
      assert.equal(await panel.locator("[data-source-project]").count(), 2);
      assert.equal(await panel.locator("[data-stock]").count(), 3);
    };
    for (const lang of ["ru", "ky"])
      for (const theme of ["light", "dark"]) {
        await open(lang, theme);
        await find.locator("summary").click();
        assert.equal(await find.locator("[data-site]").count(), 2);
        for (const qty of [
          "170 кг",
          "110 кг",
          "20 кг",
          "90 кг",
          "260 кг",
          "180 кг",
          "80 кг",
        ])
          assert.ok((await find.innerText()).includes(qty), qty);
        await matrix(lang, theme, "combined", find);
        await button(
          lang === "ru"
            ? "Подготовить сводную заявку"
            : "Жыйынтык өтүнмөнү даярдоо",
        ).click();
        assert.equal(
          await selection.getByRole("checkbox", { checked: true }).count(),
          2,
        );
        await matrix(lang, theme, "combinedSelect", selection);
      }
    await open("ru", "light");
    await button("Только дефицит").click();
    assert.equal(await panel.locator("[data-stock]").count(), 2);
    await button("Все позиции").click();
    await button("Подготовить сводную заявку").click();
    const attempts = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/norms/consolidated/command"))
        attempts.push(r.postDataJSON());
    });
    await page.evaluate(() => {
      const send = window.fetch;
      window.fetch = async (...args) => {
        const res = await send(...args);
        if (res.ok && res.url.endsWith("/norms/consolidated/command")) {
          window.fetch = send;
          await res.arrayBuffer();
          throw new TypeError("Failed to fetch");
        }
        return res;
      };
    });
    await button("Сохранить сводную заявку").click();
    await button("Повторить").click();
    await draft.waitFor();
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.equal(attempts[0].projectId, undefined);
    assert.equal(attempts[0].materialIds.includes(primer.materialId), false);
    for (const lang of ["ru", "ky"])
      for (const theme of ["light", "dark"]) {
        await open(lang, theme);
        await draft.waitFor();
        assert.deepEqual(
          (await draft.locator("strong").allInnerTexts()).sort(),
          ["0,75 кг", "80 кг"],
        );
        await matrix(lang, theme, "combinedDraft", draft);
        await testSupplier({
          page,
          draft,
          lang,
          theme,
          matrix,
          combined: true,
        });
      }
    const finish = await testFulfillment({
      page,
      wh,
      tenantId,
      origin,
      post,
      axe,
      matrix,
      plaster,
      central,
    });
    await open("ru", "light");
    await button("Обновить").click();
    await draft.getByRole("status").waitFor();
    await matrix("ru", "light", "combinedStale", draft);
    assert.equal(await draft.locator("[data-supplier]").count(), 0);
    await button("Обновить заявку").click();
    assert.equal(await selection.getByRole("checkbox").count(), 1);
    await button("Обновить заявку").click();
    await panel
      .getByText("Сводная заявка сохранена как черновик.", { exact: true })
      .waitFor();
    assert.deepEqual(await draft.locator("strong").allInnerTexts(), [
      "0,75 кг",
    ]);
    await button("Снять заявку").click();
    await button("Подтвердить снятие").click();
    await button("Подготовить сводную заявку").waitFor();
    await panel
      .locator("details")
      .filter({ has: page.locator("[data-source-project]") })
      .locator("summary")
      .click();
    await panel
      .locator("[data-source-project]")
      .filter({ hasText: "QA Восток" })
      .getByRole("button")
      .click();
    await main
      .locator("[data-planned]")
      .filter({ hasText: "110 кг" })
      .waitFor();
    await button("К общему пополнению", main).click();
    await find.waitFor();
    assert.equal(await draft.count(), 0);
    console.log(
      "Stage 29 HTTPS: two sessions, registry filters, 280 planned, site 20, common 180 once, shortage 80, covered items excluded, replay, receipt, stale draft and withdrawal PASS",
    );
    await finish();
    await testInvoices({
      page,
      wh,
      origin,
      tenantId,
      post,
      axe,
      matrix,
      plaster,
      primer,
      central,
      work,
    });
  } finally {
    await context.close();
  }
}
