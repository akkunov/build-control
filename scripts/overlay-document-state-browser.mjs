import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { chromium } from "playwright";

const source = await readFile(
  new URL("../packages/ui/src/overlay/document-state.ts", import.meta.url),
  "utf8",
);
const encoded = Buffer.from(stripTypeScriptTypes(source)).toString("base64");
const moduleUrl = "data:text/javascript;base64," + encoded;

test("document stack and nested scroll lock in Chromium", async () => {
  const browser = await chromium.launch({
    channel: process.env.BC_BROWSER_CHANNEL,
    executablePath: process.env.BC_BROWSER_EXECUTABLE_PATH,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await page.setContent(
      '<html style="overflow-x: auto !important; overflow-y: scroll; padding-right: 7px"><body><div style="height:3000px"></div><iframe></iframe></body></html>',
    );
    const checks = await page.evaluate(async (url) => {
      const overlay = await import(url);
      const { registerOverlay, isTopOverlay, acquireScrollLock } = overlay;
      const a = Symbol();
      const b = Symbol();
      const c = Symbol();
      const other = document.querySelector("iframe").contentDocument;
      const results = {};
      const releaseA = registerOverlay(document, a);
      results.firstTop = isTopOverlay(document, a);
      const releaseB = registerOverlay(document, b);
      const topB = isTopOverlay(document, b);
      results.nestedTop = topB && !isTopOverlay(document, a);
      const releaseC = registerOverlay(other, c);
      const topC = isTopOverlay(other, c);
      results.documentIsolation = topC && isTopOverlay(document, b);
      try {
        registerOverlay(document, b);
        results.duplicateRejected = false;
      } catch {
        results.duplicateRejected = true;
      }
      releaseA();
      results.outOfOrder = isTopOverlay(document, b);
      releaseA();
      releaseB();
      releaseC();
      results.cleanup = !isTopOverlay(document, b) && !isTopOverlay(other, c);
      const remount = registerOverlay(document, a);
      results.remount = isTopOverlay(document, a);
      remount();

      const style = document.documentElement.style;
      const snapshot = () =>
        ["overflow-x", "overflow-y", "padding-right"].map((name) => [
          style.getPropertyValue(name),
          style.getPropertyPriority(name),
        ]);
      const original = JSON.stringify(snapshot());
      const releaseFirst = acquireScrollLock(document);
      const releaseSecond = acquireScrollLock(document);
      const hiddenY = style.overflowY === "hidden";
      results.locked = hiddenY && style.overflowX === "hidden";
      releaseFirst();
      releaseFirst();
      results.refcount = style.overflowY === "hidden";
      releaseSecond();
      results.restored = original === JSON.stringify(snapshot());
      window.releaseTestLock = acquireScrollLock(document);
      results.relock = style.overflowY === "hidden";
      return results;
    }, moduleUrl);
    for (const [name, passed] of Object.entries(checks)) {
      assert.equal(passed, true, name);
    }
    await page.mouse.move(100, 100);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.evaluate(() => window.releaseTestLock());
    await page.mouse.wheel(0, 500);
    await page.waitForFunction(() => scrollY > 0);
  } finally {
    await browser.close();
  }
});
