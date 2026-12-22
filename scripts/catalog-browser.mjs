import assert from "node:assert/strict";

// Only run against the disposable director session, after fixture verification.
export async function testCatalog(page, origin) {
  const main = page.getByRole("main");
  const button = (name) => main.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const input = (name) => main.locator('form [name="' + name + '"]');
  async function submit(label = "Сохранить") {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === origin + "/api/v1/auth/catalog/command",
      ),
      click(label),
    ]);
    assert.equal(response.status(), 200);
    await main.getByText("Сохранено", { exact: true }).waitFor();
    await button("Обновить").click({ trial: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("nav:visible summary").click();
  await page.locator('nav a[href="/catalog"]:visible').first().click();
  await page.setViewportSize({ width: 1440, height: 960 });
  await click("Новая категория");
  await input("name").fill("Оснастка");
  await submit();
  await click("Новая единица");
  await input("symbol").fill("шт.");
  await submit();
  await click("Добавить материал");
  await input("name").fill("Дрель");
  await input("categoryId").selectOption({ label: "Оснастка" });
  await input("unitId").selectOption({ label: "шт." });
  await input("usage").selectOption("RETURNABLE");
  await input("tracking").selectOption("INDIVIDUAL");
  await submit();
  const heading = (name) => main.getByRole("heading", { name, exact: true });
  await heading("Дрель").waitFor();
  await click("Изменить");
  assert.equal(await input("unitId").count(), 0);
  await input("name").fill("Дрель 18 В");
  await submit();
  await page.reload();
  await heading("Дрель 18 В").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  const search = main.getByRole("searchbox");
  await search.fill("Кабель");
  await click("Сбросить фильтры");
  await click("В архив");
  await submit("В архив");
  await click("Восстановить");
  await submit("Восстановить");
  await heading("Дрель 18 В").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    "OPS-08 catalog HTTPS: create, edit, reload, mobile search, archive and restore PASS",
  );
}
