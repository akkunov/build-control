import assert from "node:assert/strict";
import { join } from "node:path";

// Only use in the disposable authenticated browser harness. Preserve the same
// draft across sizes; restore the original theme and scroll after each state.
export async function captureDirector(page, scenario, focus) {
  const folder = process.env.DIRECTOR_CAPTURES;
  if (!folder) return;
  const original = page.viewportSize();
  const saved = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    lang: document.documentElement.lang,
    y: scrollY,
  }));
  if (saved.lang !== "ru-KG") return;
  const setTheme = (theme) =>
    page.evaluate((value) => {
      document.documentElement.dataset.theme = value;
    }, theme);
  try {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 900 : 960 });
      for (const theme of ["light", "dark"]) {
        await setTheme(theme);
        await page.evaluate(async () => {
          await document.fonts.ready;
          scrollTo(0, 0);
        });
        if (focus)
          await focus.evaluate((el) =>
            el.scrollIntoView({ block: "center", behavior: "instant" }),
          );
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            ),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          scenario + " overflow " + width,
        );
        await page.screenshot({
          animations: "disabled",
          path: join(folder, [scenario, theme, width].join("-") + ".png"),
        });
      }
    }
  } finally {
    await setTheme(saved.theme);
    await page.setViewportSize(original);
    await page.evaluate((y) => scrollTo(0, y), saved.y);
  }
}
