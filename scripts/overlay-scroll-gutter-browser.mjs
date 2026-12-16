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

test("classic scrollbar compensation preserves content width", async () => {
  const browser = await chromium.launch({
    headless: false,
    channel: process.env.BC_BROWSER_CHANNEL,
    executablePath: process.env.BC_BROWSER_EXECUTABLE_PATH,
    args: ["--disable-features=OverlayScrollbar"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1024, height: 800 },
    });
    await page.setContent(
      '<!doctype html><html style="overflow-y:scroll;padding-right:7px"><body style="height:3000px"><div id="measure" style="width:100%"></div></body></html>',
    );
    const result = await page.evaluate(async (url) => {
      const { acquireScrollLock } = await import(url);
      const root = document.documentElement;
      const element = document.getElementById("measure");
      const snapshot = () => ({
        gutter: innerWidth - root.clientWidth,
        width: element.getBoundingClientRect().width,
        padding: getComputedStyle(root).paddingRight,
        overflow: root.style.overflowY,
      });
      const before = snapshot();
      const release = acquireScrollLock(document);
      const locked = snapshot();
      release();
      return { before, locked, after: snapshot() };
    }, moduleUrl);
    const { before, locked, after } = result;
    assert.ok(before.gutter > 0, "A real classic scrollbar is required");
    assert.equal(locked.gutter, 0);
    assert.equal(locked.width, before.width);
    assert.equal(locked.padding, 7 + before.gutter + "px");
    assert.equal(locked.overflow, "hidden");
    assert.deepEqual(after, before);
  } finally {
    await browser.close();
  }
});
