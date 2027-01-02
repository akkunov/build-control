import assert from "node:assert/strict";

export async function testPartners({
  page,
  wh,
  tenantId,
  origin,
  axe,
  matrix,
  post,
  central,
  plaster,
  primer,
}) {
  const name = "Поставка 32";
  const field = (root, key) => root.locator('[name="' + key + '"]');
  const button = (root, text) =>
    root.getByRole("button", { name: text, exact: true });
  const directory = (p) => p.locator("[data-partners]");
  const overview = (p) => p.locator("[data-partner-overview]");
  const route = "/storage?tenant=" + tenantId + "&view=receipts";
  const open = async (p, lang, theme) => {
    await p.context().addCookies([
      { name: "bc-language", value: lang, url: origin },
      { name: "bc-theme", value: theme, url: origin },
    ]);
    await p.goto(origin + (p === wh ? route : "/projects"));
    await p.addScriptTag({ path: axe });
    if (p !== wh)
      await button(
        p,
        lang === "ru" ? "Контроль поставок" : "Жеткирүүнү көзөмөлдөө",
      ).click();
    await p.locator("[data-partners-toggle]").click();
    await directory(p).locator("[data-partner-card]").first().waitFor();
  };
  const inspect = async (p) => {
    await p
      .locator("[data-partner-card]")
      .filter({ hasText: name })
      .locator("[data-open-partner]")
      .click();
    await overview(p).waitFor();
  };
  const edit = page.locator("[data-partner-editor]");
  const apply = async (p, target) => {
    const [answer] = await Promise.all([
      p.waitForResponse((r) => r.url().endsWith("/suppliers/command")),
      target.click(),
    ]);
    assert.equal(answer.status(), 200);
    return answer.json();
  };
  await open(page, "ru", "light");
  await button(directory(page), "Добавить поставщика").click();
  await field(edit, "name").fill("QA Север");
  await field(edit, "contact").fill("QA33");
  await apply(page, edit.locator("[type=submit]"));
  await overview(page).waitFor();
  await button(directory(page), "К списку поставщиков").click();
  await field(directory(page), "search").fill("поставка");
  await button(directory(page), "Найти").click();
  await inspect(page);
  await button(directory(page), "Изменить карточку").click();
  for (const [key, value] of Object.entries({
    legalName: "ОсОО Поставка",
    registration: "001033",
    contact: "QA · Отдел отгрузки",
    address: "Бишкек",
    phone: "+996 000 000 000",
    email: "supply@example.invalid",
  })) {
    await field(edit, key).fill(value);
  }
  for (const material of [plaster, primer])
    await field(edit, "link").selectOption(material.materialId);
  assert.equal(await edit.locator("[data-linked-material]").count(), 2);
  assert.match(
    await field(edit, "link").locator("option:checked").innerText(),
    /^Выберите материал/,
  );
  await matrix("ru", "light", "partnerEdit", edit);
  const profile = await apply(page, edit.locator("[type=submit]"));
  await overview(page).getByText("001033", { exact: true }).waitFor();
  const state = async () =>
    await post("projects/transfers/suppliers", {
      viewRole: "DIR",
      partnerId: profile.id,
      search: "",
      page: 0,
    });
  const start = await state();
  const initial = start.cards[0];
  assert.deepEqual(
    [
      initial.documents,
      initial.compared,
      initial.matched,
      initial.open,
      initial.materials.length,
    ],
    [3, 3, 1, 2, 2],
  );
  const source = start.differences.find((x) => x.document === "QA32-1");
  assert.equal(source.remaining, "12.75");
  assert.equal(source.candidates.length, 0);
  const warehouseView = await post(
    "projects/transfers/suppliers",
    { viewRole: "WH", partnerId: profile.id, search: "", page: 0 },
    wh,
  );
  const { candidates } = warehouseView.differences.find(
    (x) => x.externalId === source.externalId,
  );
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].document, "QA32-2");
  console.log(
    "Stage 33 HTTPS director creates and edits, two materials assigned, previous receipts, counts and only eligible delivery PASS",
  );

  for (const lang of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      await open(wh, lang, theme);
      await inspect(wh);
      assert.equal(await wh.locator("[data-partner-editor]").count(), 0);
      assert.equal(
        await field(
          wh.locator('[data-shortage="' + source.externalId + '"]'),
          "delivery",
        )
          .locator("option:checked")
          .textContent(),
        lang === "ru" ? "Выберите накладную" : "Коштомо кагазды тандаңыз",
      );
      await matrix(lang, theme, "partnerCard", overview(wh));
    }
  const issue = wh.locator('[data-shortage="' + source.externalId + '"]');
  await field(issue, "due").fill("2020-01-01");
  const saveDue = button(issue, "Сохранить срок");
  await wh.context().setOffline(true);
  try {
    await saveDue.click();
    await issue.getByRole("alert").waitFor();
  } finally {
    await wh.context().setOffline(false);
  }
  await apply(wh, saveDue);
  await issue
    .getByText(/Срок прошёл/)
    .first()
    .waitFor();
  assert.equal((await state()).cards[0].overdue, 1);
  await matrix("ru", "light", "partnerOverdue", issue);
  await field(issue, "due").fill("2099-01-01");
  await apply(wh, saveDue);
  await issue
    .getByText(/01.01.2099/)
    .first()
    .waitFor();
  const stock = async () =>
    (
      await post("projects/storage/query", { viewRole: "WH" }, wh)
    ).balances.filter(
      (x) => x.materialId === plaster.materialId && x.locationId === central,
    );
  const before = await stock();
  await field(issue, "delivery").selectOption(candidates[0].id);
  await matrix("ru", "light", "partnerMakeup", issue);
  const sent = [];
  wh.on("request", (r) => {
    if (r.url().endsWith("/suppliers/command")) sent.push(r.postDataJSON());
  });
  await wh.evaluate(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const r = await original(...args);
      if (r.ok && r.url.endsWith("/suppliers/command")) {
        window.fetch = original;
        await r.arrayBuffer();
        throw new TypeError("Failed to fetch");
      }
      return r;
    };
  });
  await button(issue, "Зачесть довоз").click();
  await button(issue, "Повторить").click();
  await issue
    .getByText(/Довезено/)
    .first()
    .waitFor();
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
  assert.deepEqual(await stock(), before);
  const after = await state();
  assert.deepEqual(
    [
      after.cards[0].open,
      after.cards[0].overdue,
      after.cards[0].timed,
      after.cards[0].onTime,
    ],
    [1, 0, 1, 1],
  );
  const delivered = after.differences.find(
    (x) => x.externalId === source.externalId,
  );
  assert.deepEqual(
    [delivered.remaining, delivered.credited, delivered.events.length],
    ["0", "12.75", 3],
  );
  console.log(
    "Stage 33 HTTPS WH offline, late, rescheduled, makeup 12.75, lost reply, identical retry and unchanged stock PASS",
  );

  const form = wh.locator("[data-invoice-editor]");
  await button(wh, "Новая накладная").click();
  await field(form, "location").selectOption(central);
  await field(form, "material").selectOption(plaster.materialId);
  await form
    .locator("[data-selected-partner]")
    .getByText("001033", { exact: true })
    .waitFor();
  assert.equal(await field(form, "supplier").inputValue(), name);
  await field(form, "document").fill("QA33-1");
  await field(form, "reason").fill("QA");
  await field(form, "declared").fill("1");
  await field(form, "actual").fill("1");
  await matrix(
    "ru",
    "light",
    "partnerPrefill",
    form.locator("[data-selected-partner]"),
  );
  await field(form, "confirmed").check();
  await form.locator("[type=submit]").click();
  await button(form, "Готово").click();
  await form.waitFor({ state: "detached" });
  for (const lang of ["ky", "ru"])
    for (const theme of ["dark", "light"]) {
      await open(page, lang, theme);
      await inspect(page);
      const record = page.locator(
        '[data-shortage="' + source.externalId + '"]',
      );
      await record.locator("summary").click();
      assert.equal(await record.locator("li").count(), 3);
      assert.equal(await page.locator("[data-shortage] form").count(), 0);
      await matrix(lang, theme, "partnerReview", record);
    }
  await button(directory(page), "Изменить карточку").click();
  await field(edit, "registration").fill("001034");
  await apply(page, edit.locator("[type=submit]"));
  await overview(page).getByText("001034", { exact: true }).waitFor();
  await button(overview(page), "Все накладные поставщика").click();
  const snapshot = page
    .locator("[data-invoice-record]")
    .filter({ hasText: "QA33-1" });
  await snapshot.locator(":scope > summary").click();
  await snapshot.locator("[data-snapshot] summary").click();
  await snapshot.getByText("001033", { exact: true }).waitFor();
  assert.equal(await page.locator("[data-invoice-record]").count(), 4);
  await matrix("ru", "light", "partnerSnapshot", snapshot);
  console.log(
    "Stage 33 HTTPS autofill by material, preserved profile, exact supplier history and director review PASS",
  );

  await open(page, "ru", "light");
  await directory(page)
    .locator("[data-partner-card]")
    .filter({ hasText: "QA Север" })
    .locator("[data-open-partner]")
    .click();
  await overview(page).getByText("QA33", { exact: true }).waitFor();
  await button(directory(page), "Изменить карточку").click();
  await field(edit, "link").selectOption(plaster.materialId);
  await apply(page, edit.locator("[type=submit]"));
  await overview(page).waitFor();

  await open(wh, "ru", "light");
  await button(wh, "Новая накладная").click();
  await field(form, "location").selectOption(central);
  await field(form, "material").selectOption(plaster.materialId);
  const picker = form.locator("[data-partner-picker]");
  await button(picker, "QA Север").waitFor();
  await button(picker, "Поставка 32 · 001034").waitFor();
  assert.equal(await field(form, "supplier").inputValue(), "");
  await matrix("ru", "light", "partnerPicker", picker);
  await button(picker, "QA Север").click();
  assert.equal(await field(form, "supplier").inputValue(), "QA Север");
  await button(form, "Выбрать другого").click();
  await picker.getByRole("searchbox").fill("001034");
  await button(picker, "Найти").click();
  await button(picker, "QA Север").waitFor({ state: "detached" });
  await button(picker, "Поставка 32 · 001034").click();
  await form
    .locator("[data-selected-partner]")
    .getByText("001034", { exact: true })
    .waitFor();
  assert.equal(await field(form, "supplier").inputValue(), name);
  await button(form, "Отмена").click();
  await form.waitFor({ state: "detached" });
  assert.equal((await state()).cards[0].documents, 4);
  console.log(
    "Stage 33 HTTPS two eligible suppliers, explicit choice, replacement via registration and cancellation without a receipt PASS",
  );
}
