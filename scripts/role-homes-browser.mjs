import assert from "node:assert/strict";
import { join } from "node:path";

// Run before the demo sessions close. These are the same projects and stock
// that were just created through the application, with a separate login per role.
export async function checkPopulatedHome(context, origin, role) {
  const saved = (await context.cookies(origin)).filter(
    (c) => c.name === "bc-language" || c.name === "bc-theme",
  );
  const page = await context.newPage();
  try {
    for (const language of ["ru", "ky"])
      for (const theme of ["light", "dark"]) {
        await context.addCookies([
          { name: "bc-language", value: language, url: origin },
          { name: "bc-theme", value: theme, url: origin },
        ]);
        const response = page.waitForResponse(
          (r) =>
            r.url().endsWith("/projects/delivery") &&
            r.request().postDataJSON()?.home === role,
        );
        await page.goto(origin + "/home");
        const { home: snapshot } = await (await response).json();
        const panel = page.locator('[data-overview="' + role + '"]');
        await panel.waitFor();
        assert.equal(snapshot.role, role);
        const { tasks, supply } = snapshot;
        const counts = panel.locator("dd > span");
        const values = await counts.allTextContents();
        const checks = tasks.flatMap((t) => t.checks);
        const pending = checks.filter((c) => c.kind === "ACCEPT").length;
        if (role !== "ENG") {
          const delivery = supply.find(
            (s) => s.kind === "TRANSIT" && s.document === "QA-OUT",
          );
          assert.equal(delivery?.quantity, "12");
          if (role === "BRG") assert.equal(values[3], "12 г");
        }
        if (role === "WH") {
          assert.ok(snapshot.resources.some((w) => w.hasLocations));
          assert.ok(
            supply.some((s) => s.kind === "RECEIVE" && s.quantity === "2"),
          );
          for (const [index, kind] of ["RECEIVE", "ISSUE", "TRANSIT"].entries())
            assert.equal(
              values[index],
              String(supply.filter((s) => s.kind === kind).length),
            );
        } else {
          assert.ok(tasks.length >= 100 && pending >= 10);
          const open = tasks.filter((t) => !t.completed);
          const expenses = checks.filter((c) => c.kind === "EXPENSE");
          assert.ok(expenses.some((c) => c.quantity === "3"));
          if (role === "ENG") {
            assert.equal(values[0], String(pending));
            assert.equal(values[1], String(expenses.length));
          } else {
            assert.equal(values[0], String(open.length));
            assert.equal(values[1], String(pending + expenses.length));
            assert.equal(
              values[2],
              String(open.filter((t) => t.obstacle).length),
            );
          }
        }
        for (const width of [390, 768, 1440]) {
          await page.setViewportSize({
            width,
            height: width === 390 ? 900 : 960,
          });
          await page.evaluate(() =>
            document.fonts.ready.then(() => window.scrollTo(0, 0)),
          );
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
          if (process.env.HOME_SHOTS)
            await page.screenshot({
              path: join(
                process.env.HOME_SHOTS,
                [role, language, theme, width].join("-") + ".png",
              ),
            });
        }
        if (role === "WH") {
          await panel.getByRole("searchbox").fill("цемент");
          await panel
            .locator('[data-results] a[href^="/storage?"]')
            .filter({ hasText: "Цемент М400" })
            .first()
            .waitFor();
        } else {
          const selected = tasks.find((t) =>
            t.checks.some((c) => c.kind === "ACCEPT"),
          );
          const scoped = tasks.filter(
            (t) => t.projectId === selected.projectId,
          );
          await panel.getByRole("combobox").selectOption(selected.projectId);
          assert.equal(
            await counts.first().textContent(),
            String(
              role === "ENG"
                ? scoped
                    .flatMap((t) => t.checks)
                    .filter((c) => c.kind === "ACCEPT").length
                : scoped.filter((t) => !t.completed).length,
            ),
          );
          await panel.locator("dt button").first().click();
          const rows = panel.locator("[data-expanded] a");
          assert.equal(
            await rows.count(),
            Number(await counts.first().textContent()),
          );
          if (language === "ru" && theme === "light") {
            const row = rows.first();
            const id = (await row.getAttribute("href"))
              .split("#")
              .at(-1)
              .replace("review-", "task-");
            await row.click();
            await page.locator("#" + id).waitFor();
          }
        }
        console.log(
          "AT-48 populated",
          role,
          language,
          theme,
          values.join(" / "),
          "390,768,1440 PASS",
        );
      }
  } finally {
    await page.close();
    await context.addCookies(saved);
  }
}
