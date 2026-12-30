import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";

const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
export async function testClosure(page, origin) {
  const main = page.getByRole("main");
  const dir = process.env.STORAGE_SCREENSHOTS;
  for (const language of ["ru", "ky"])
    for (const theme of ["light", "dark"]) {
      await page.context().addCookies([
        { name: "bc-language", value: language, url: origin },
        { name: "bc-theme", value: theme, url: origin },
      ]);
      await page.goto(origin + "/projects");
      await main.locator("[data-project-card] h2 button").first().click();
      await main.locator("[data-closure-tab]").click();
      const panel = main.locator("[data-closure]");
      await panel.waitFor();
      const first = panel.locator("details").first();
      await first.waitFor();
      const expanded = await first.evaluate((node) => node.open);
      await first.locator("summary").click();
      assert.equal(await first.evaluate((node) => node.open), !expanded);
      await first.locator("summary").click();
      assert.equal(await panel.locator("dl dd").count(), 3);
      assert.equal(
        await panel.locator('nav a[href*="group=TRANSIT"]').count(),
        1,
      );
      assert.equal(
        await panel.locator('nav a[href*="group=COUNT"]').count(),
        1,
      );
      const items = panel.locator("[data-group]");
      assert.equal(await items.count(), 8);
      const blocked = await panel.locator("details[data-group]").count();
      assert.ok(blocked >= 1);
      assert.equal(
        await panel.locator("[data-check-total] strong").innerText(),
        8 - blocked + (language === "ru" ? " из " : " / ") + "8",
      );
      assert.ok(await panel.locator("[data-review-close]").isDisabled());
      assert.equal(await panel.locator("input[type=checkbox]").count(), 0);
      await panel.locator("[data-refresh-closure]").click();
      await panel.locator("details").first().waitFor();
      await page.addScriptTag({ path: axe });
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        await page.evaluate(() =>
          document.fonts.ready.then(() =>
            document
              .querySelector("[data-closure]")
              .scrollIntoView({ block: "start" }),
          ),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(
          await main.evaluate(async (node) =>
            (
              await window.axe.run(node, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          ),
          [],
        );
        const key = ["OPS-22", language, theme, width].join("-");
        if (dir) await page.screenshot({ path: join(dir, key + ".png") });
        console.log(key, "PASS");
      }
    }
}
