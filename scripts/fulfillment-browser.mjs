import assert from "node:assert/strict";

export async function testFulfillment({
  page,
  wh,
  tenantId,
  origin,
  post,
  axe,
  matrix,
  plaster,
  central,
}) {
  const journal = page.locator('section[aria-labelledby="fulfillment-title"]');
  const order = (state) =>
    journal
      .locator('[data-fulfillment="' + state + '"]')
      .filter({ hasText: /Все объекты|Бардык объекттер/ });
  const read = async () =>
    (
      await post("projects/norms/fulfillment", { filter: "ALL", page: 0 })
    ).orders.find((o) => !o.projectId);
  const errors = [];
  wh.on("pageerror", (e) => errors.push(e.name));
  wh.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      errors.push(m.text().slice(0, 120));
  });
  wh.setDefaultTimeout(16000);
  const themeFor = async (p, lang, theme) => {
    await p.context().addCookies([
      { name: "bc-language", value: lang, url: origin },
      { name: "bc-theme", value: theme, url: origin },
    ]);
  };
  const open = async (lang, theme, state) => {
    await themeFor(page, lang, theme);
    await page.goto(origin + "/projects");
    await page
      .getByRole("button", {
        name: lang === "ru" ? "Контроль поставок" : "Жеткирүүнү көзөмөлдөө",
        exact: true,
      })
      .click();
    await page.addScriptTag({ path: axe });
    const card = order(state);
    await card.locator(":scope > summary").click();
    return card;
  };
  const draft = await open("ru", "light", "DRAFT");
  const saved = await read();
  assert.equal(saved.state, "DRAFT");
  const store = (
    await post("projects/storage/query", { viewRole: "WH" }, wh)
  ).locations.find((l) => l.id === central);
  await draft.locator("select").selectOption(store.warehouseId);
  await matrix("ru", "light", "deliveryDraft", draft);
  const sent = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/fulfillment/start")) sent.push(r.postDataJSON());
  });
  await page.evaluate(() => {
    const fetch = window.fetch;
    window.fetch = async (...args) => {
      const response = await fetch(...args);
      if (response.ok && response.url.endsWith("/fulfillment/start")) {
        window.fetch = fetch;
        await response.arrayBuffer();
        throw new TypeError("Failed to fetch");
      }
      return response;
    };
  });
  await draft.getByRole("button", { name: "Начать контроль" }).click();
  const repeat = journal.getByRole("button", { name: "Повторить" });
  await repeat.waitFor();
  await matrix("ru", "light", "deliveryRetry", journal);
  await repeat.click();
  await order("OPEN").waitFor();
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
  assert.equal((await read()).state, "OPEN");
  console.log("Stage 31 HTTPS director start and lost response replay PASS");

  const form = wh.locator("[data-supply-form=EXTERNAL]");
  async function prepare(lang, theme, materialId, qty, doc) {
    await themeFor(wh, lang, theme);
    await wh.goto(origin + "/storage?tenant=" + tenantId + "&view=receipts");
    await wh.addScriptTag({ path: axe });
    const select = form.locator('[name="fulfillment"]');
    const pending = wh.locator("[data-expected-list]");
    await pending.waitFor();
    const action = pending.locator('[data-expected="' + materialId + '"]');
    if (doc !== "QA31-2")
      await pending
        .locator("details")
        .filter({ has: action })
        .locator("summary")
        .click();
    if (doc === "QA31-1") await matrix(lang, theme, "deliveryPending", pending);
    if (doc === "QA31-2") {
      await wh
        .getByRole("button", { name: "Новый приход", exact: true })
        .first()
        .click();
      await form.locator('[name="material"]').selectOption(materialId);
      await form.locator('[name="location"]').selectOption(central);
      await select.waitFor();
      assert.equal(await select.locator("option").count(), 2);
      await select.selectOption({ index: 1 });
    } else {
      if (doc === "QA31-3")
        assert.equal(await pending.locator("[data-expected]").count(), 1);
      await action.click();
      await select.waitFor();
      assert.equal(
        await form.locator('[name="material"]').inputValue(),
        materialId,
      );
      assert.equal(
        await form.locator('[name="location"]').inputValue(),
        central,
      );
    }
    await form.locator('[name="supplier"]').fill("QA");
    assert.ok((await select.inputValue()).startsWith(saved.id + "/"));
    await form.locator('[name="document"]').fill(doc);
    await form.locator('[name="reason"]').fill("QA 31");
    await form.locator('[name="quantity"]').fill(qty);
  }
  async function submit() {
    await form.locator('[name="confirmed"]').check();
    const result = wh.waitForResponse((r) =>
      r.url().endsWith("/projects/transfers/command"),
    );
    await form.locator('[type="submit"]').click();
    assert.equal((await result).status(), 200);
    await form.waitFor({ state: "detached" });
  }
  for (const lang of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      await prepare(lang, theme, plaster.materialId, "30,25", "QA31-1");
      await matrix(
        lang,
        theme,
        "deliveryReceipt",
        form.locator("[data-receiving]"),
      );
    }
  await form.locator('[name="quantity"]').fill("80,01");
  await form.getByRole("alert").waitFor();
  assert.ok(await form.locator('[type="submit"]').isDisabled());
  await matrix(
    "ru",
    "light",
    "deliveryExcess",
    form.locator("[data-receiving]"),
  );
  await form.locator('[name="quantity"]').fill("30,25");
  await submit();
  const partial = await read();
  const first = partial.items.find((x) => x.materialId === plaster.materialId);
  assert.equal(partial.state, "PARTIAL");
  assert.deepEqual(
    [first.ordered, first.delivered, first.remaining],
    ["80", "30.25", "49.75"],
  );
  assert.equal(first.receipts.length, 1);
  for (const lang of ["ru", "ky"])
    for (const theme of ["light", "dark"]) {
      const card = await open(lang, theme, "PARTIAL");
      await card.locator("details summary").click();
      const text = await card.innerText();
      for (const value of ["30,25", "49,75", "QA31-1", "0,75"])
        assert.ok(text.includes(value), text);
      await matrix(lang, theme, "deliveryPartial", card);
    }
  await prepare("ru", "light", plaster.materialId, "49,75", "QA31-2");
  await submit();
  const filtered = await open("ru", "light", "PARTIAL");
  await filtered.getByRole("checkbox").check();
  assert.equal(await filtered.locator("[data-fulfillment-item]").count(), 1);
  assert.ok((await filtered.innerText()).includes("0,75"));
  await matrix("ru", "light", "deliveryMissing", filtered);
  console.log(
    "Stage 31 HTTPS WH receipt, excess blocked, two partial documents 30.25 + 49.75 and one remaining line PASS",
  );
  return async () => {
    const rag = saved.items.find((i) => i.materialId !== plaster.materialId);
    await prepare("ky", "dark", rag.materialId, "0,75", "QA31-3");
    await submit();
    const closed = (
      await post("projects/norms/fulfillment", { filter: "CLOSED", page: 0 })
    ).orders;
    assert.equal(closed.length, 1);
    assert.equal(closed[0].id, saved.id);
    assert.ok(closed[0].items.every((i) => i.remaining === "0"));
    assert.equal(closed[0].items.flatMap((i) => i.receipts).length, 3);
    const card = await open("ru", "light", "CLOSED");
    await journal
      .getByRole("button", { name: "Закрытые", exact: true })
      .click();
    await card.locator(":scope > summary").click();
    await card
      .locator("details")
      .filter({ hasText: "QA31-2" })
      .locator("summary")
      .click();
    await matrix("ru", "light", "deliveryClosed", card);
    await journal
      .getByRole("button", { name: "К получению", exact: true })
      .click();
    await journal.getByText("Заявок с таким статусом нет.").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Stage 31 HTTPS preserved tracked version after draft change, three documents, two lines, auto closure and filters PASS",
    );
  };
}
