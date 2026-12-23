import { captureDirector } from "./director-capture.mjs";
import assert from "node:assert/strict";

// Only use the authenticated, disposable HTTPS stand. No response overrides.
export async function captureVariants(page, origin, investigate) {
  const main = page.getByRole("main");
  const expand = async (text) =>
    main.locator("summary").filter({ hasText: text }).first().click();
  const shot = async (tag, focus) => {
    await focus.waitFor();
    await captureDirector(page, tag, focus);
    console.log("Director HTTPS", tag, "PASS");
  };
  const submit = async (form) => {
    await form.locator("input[type=checkbox]").check();
    const [response] = await Promise.all([
      page.waitForResponse((r) =>
        r.url().endsWith("/projects/transfers/command"),
      ),
      form.getByRole("button").click(),
    ]);
    assert.equal(response.status(), 200);
  };
  await page.goto(origin + "/requests");
  await expand("Возвраты и прямые передачи");
  const detail = main.locator("[data-director-detail]");
  const open = async (name) => {
    await main.getByRole("button", { name, exact: true }).first().click();
    await detail.waitFor();
  };
  const title = (name) =>
    detail.getByRole("heading", { level: 1, name, exact: true });
  const back = async () => {
    await detail.getByRole("button", { name: "Назад", exact: true }).click();
    await detail.waitFor({ state: "hidden" });
  };
  await open("Передача между объектами");
  await shot("route", title("Передача между объектами"));
  const permit = detail.locator("summary").filter({ hasText: "Разрешить" });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.ok(
    await permit.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return box.top >= 0 && box.bottom < innerHeight - 70;
    }),
  );
  await permit.click();
  const decision = detail.locator("form");
  await decision.locator("input[name=document]").fill("QA-32-OK");
  await decision
    .locator("input[name=reason]")
    .fill("Дефицит по заявке подтверждён");
  await submit(decision);
  await shot("allowed", title("Передача разрешена"));
  await back();
  await page.goto(origin + "/requests");
  await expand("Расхождения по материалам");
  await open("Выбрать проверяющего");
  const form = detail.locator("form");
  await form.locator("select").selectOption({ label: "QA ENG" });
  await form.locator("input[name=reason]").fill("Независимый пересчёт по акту");
  await shot("reviewer-choice", title("Проверяющий"));
  await submit(form);
  await title("Проверка назначена").waitFor();
  await page.reload();
  await expand("Расхождения по материалам");
  await open("Проверка назначена");
  await shot("investigation", title("Проверка назначена"));
  await investigate();
  await page.reload();
  await expand("Расхождения по материалам");
  await expand("Остальные дела");
  await open("Конфликт полномочий");
  await shot("conflict", title("Конфликт полномочий"));
  assert.equal(await detail.locator("form").count(), 0);
  await back();
  await page.goto(origin + "/catalog");
  await expand("Оборудование и инструменты");
  await main.getByText("№ INS-0027", { exact: true }).waitFor();
  await open("Ремонт оборудования");
  await shot("repair", title("Ремонт оборудования"));
  await back();
  await page.goto(origin + "/storage");
  await main.getByRole("button", { name: /QA Межобъектный/ }).click();
  await main
    .getByRole("button", { name: "Места хранения", exact: true })
    .click();
  await main
    .getByRole("button", { name: /Смена ответственного/ })
    .first()
    .click();
  await open("Ожидается передача");
  await shot("pending", title("Ожидается передача"));
  await back();
}
