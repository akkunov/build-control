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
    for (const zoom of [1, 1.25, 1.5, 0.9]) {
      await page.setContent(
        '<!doctype html><html style="overflow-y:scroll;padding-right:7px"><body style="height:3000px"><div id="measure" style="width:100%"></div></body></html>',
      );
      const result = await page.evaluate(
        async ({ url, zoom }) => {
          const { acquireScrollLock } = await import(url);
          const root = document.documentElement;
          root.style.zoom = String(zoom);
          const element = document.getElementById("measure");
          const snapshot = () => ({
            gutter: innerWidth - root.getBoundingClientRect().width,
            client: root.clientWidth,
            width: element.getBoundingClientRect().width,
            padding: getComputedStyle(root).paddingRight,
            overflow: root.style.overflowY,
          });
          const before = snapshot();
          const release = acquireScrollLock(document);
          const nested = acquireScrollLock(document);
          const locked = snapshot();
          release();
          const stillLocked = snapshot();
          nested();
          const after = snapshot();
          // Resolve the expected fractional padding with the browser's CSS precision.
          element.style.paddingRight = `calc(7px + ${before.gutter}px / ${zoom})`;
          const expected = getComputedStyle(element).paddingRight;
          return { before, locked, stillLocked, after, expected };
        },
        { url: moduleUrl, zoom },
      );
      const { before, locked, stillLocked, after, expected } = result;
      console.log(
        "Scroll lock",
        zoom,
        before.gutter,
        before.width,
        locked.width,
        after.width,
        locked.padding,
      );
      assert.ok(before.gutter > 0, "A real classic scrollbar is required");
      assert.ok(locked.client > before.client);
      assert.equal(locked.gutter, 0);
      assert.equal(locked.width, before.width);
      assert.equal(locked.padding, expected);
      assert.equal(locked.overflow, "hidden");
      assert.deepEqual(stillLocked, locked);
      assert.deepEqual(after, before);
    }
    for (const rule of ["scrollbar-gutter:stable", "max-width:800px"]) {
      await page.setContent(
        `<!doctype html><html style="overflow-y:scroll;padding-right:7px!important;${rule}"><body style="height:3000px"></body></html>`,
      );
      const sizes = await page.evaluate(async (url) => {
        const { acquireScrollLock } = await import(url);
        const root = document.documentElement;
        const measure = () => [
          document.body.getBoundingClientRect().width,
          getComputedStyle(root).paddingRight,
          root.style.getPropertyPriority("padding-right"),
        ];
        const before = measure();
        const release = acquireScrollLock(document);
        const locked = measure();
        release();
        return { before, locked, after: measure() };
      }, moduleUrl);
      assert.deepEqual(sizes.locked, sizes.before, rule);
      assert.deepEqual(sizes.after, sizes.before, rule);
    }
  } finally {
    await browser.close();
  }
});
