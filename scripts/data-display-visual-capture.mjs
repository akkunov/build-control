import { target } from "./data-display-visual-targets.mjs";
import path from "node:path";
import fs from "node:fs/promises";
export async function capture(page, origin, variants, dir, language) {
  const toViewport = (density) =>
    density === "mobile"
      ? { width: 390, height: 900 }
      : { width: 1440, height: 960 };
  const safeId = (id) => id.replace(":", "-");
  const extractTextInfo = (locator) =>
    locator.evaluate((root) => {
      const isVisible = (el) => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return (
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const walk = (node, acc) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const trimmed = node.textContent.trim();
          const parent = node.parentElement;
          if (trimmed && parent && isVisible(parent)) {
            const style = getComputedStyle(parent);
            acc.push({
              text: trimmed,
              color: style.color,
              fontFamily: style.fontFamily,
              fontSize: style.fontSize,
              fontWeight: style.fontWeight,
              lineHeight: style.lineHeight,
            });
          }
        } else if (node.nodeType === Node.ELEMENT_NODE && isVisible(node)) {
          node.childNodes.forEach((c) => walk(c, acc));
        }
      };
      const texts = [];
      walk(root, texts);
      return {
        texts,
        background: getComputedStyle(root).backgroundColor,
        hover: root.matches(":hover"),
        selected: root.getAttribute("aria-selected"),
        data: { ...root.dataset },
        pageTheme: document.documentElement.dataset.theme,
        pageLanguage: document.documentElement.lang,
      };
    });
  const results = [];
  const groups = new Map();
  for (const v of variants) {
    const key = `${v.story}|${v.theme}|${v.density}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(v);
  }
  const actualDir = path.join(dir, "actual");
  await fs.mkdir(actualDir);
  for (const group of groups.values()) {
    const [{ story, theme, density }] = group;
    const viewport = toViewport(density);
    await page.setViewportSize(viewport);
    const url = `${origin}/iframe.html?id=${encodeURIComponent(story)}&viewMode=story&globals=language:${language};theme:${encodeURIComponent(theme)}`;
    try {
      await page.goto(url);
      await page.waitForSelector('[data-testid="data-display-page"]', {
        timeout: 15000,
      });
      await page.evaluate(() => document.fonts.ready);
    } catch (e) {
      for (const v of group)
        results.push({
          ...v,
          actual: null,
          reason: `page_ready_failed: ${e.message}`,
        });
      continue;
    }
    for (const v of group) {
      try {
        await page.mouse.move(0, 0);
        const locator = await target(page, v);
        if (!locator || !(await locator.isVisible())) {
          results.push({ ...v, actual: null, reason: "target_not_found" });
          continue;
        }
        const screenshotPath = `actual/${safeId(v.id)}.png`;
        await locator.screenshot({
          path: path.join(dir, screenshotPath),
          animations: "disabled",
        });
        const box = await locator.boundingBox();
        const textInfo = await extractTextInfo(locator);
        results.push({
          ...v,
          actual: { path: screenshotPath, box, viewport, ...textInfo },
        });
      } catch (err) {
        results.push({ ...v, actual: null, reason: err.message });
      }
    }
  }
  return results;
}
