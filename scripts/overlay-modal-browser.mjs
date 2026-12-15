import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { chromium } from "playwright";

const sources = new Map();
for (const name of ["document-state", "focus", "modal-lifecycle"]) {
  const path = `../packages/ui/src/overlay/${name}.ts`;
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  sources.set(name, stripTypeScriptTypes(source));
}

const asModule = (source) =>
  "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const stateUrl = asModule(sources.get("document-state"));
const focusUrl = asModule(sources.get("focus"));
const modalSource = sources.get("modal-lifecycle");
const moduleUrl = asModule(
  modalSource
    .replace('"./document-state"', JSON.stringify(stateUrl))
    .replace('"./focus"', JSON.stringify(focusUrl)),
);

const fixture = `<!doctype html>
<html lang="ru"><head><title>Overlay fixture</title>
<style>body{height:3000px}dialog{width:240px;padding:16px}button{margin:4px}</style>
</head><body>
<button id="trigger">Open</button><button id="fallback">Fallback</button>
<button id="background">Background</button>
<dialog id="outer" aria-label="Outer">
  <button id="first">First</button><button id="disabled" disabled>Disabled</button>
  <div hidden><button id="hidden">Hidden</button></div>
  <div inert><button id="inert">Inert</button></div>
  <input id="radio1" type="radio" name="test">
  <input id="radio2" type="radio" name="test" checked>
  <button id="open-inner">Inner</button>
  <form method="dialog"><button id="last">Close</button></form>
  <dialog id="inner" aria-label="Inner">
    <button id="inner-first">First</button><button id="inner-last">Last</button>
  </dialog>
</dialog><dialog id="empty" aria-label="Empty"><p>Empty</p></dialog>
</body></html>`;

async function setup(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await page.setContent(fixture);
  await page.evaluate(async (url) => {
    const { createModalLifecycle } = await import(url);
    const byId = (id) => document.getElementById(id);
    const outer = byId("outer");
    const inner = byId("inner");
    const empty = byId("empty");
    const state = {
      accept: false,
      escape: true,
      outside: true,
      requests: [],
      background: 0,
    };
    byId("background").onclick = () => state.background++;
    const make = (element, name, initialId) => {
      const controller = createModalLifecycle(element, {
        onOpenChange: (open, reason) => {
          state.requests.push([name, open, reason]);
          if (state.accept) controller.setOpen(open);
        },
        dismissOnEscape: () => state.escape,
        dismissOnOutside: () => state.outside,
        initialFocus: () => byId(initialId),
        fallbackFocus: () => byId("fallback"),
      });
      return controller;
    };
    window.fixture = { state, outer, inner, empty, make };
    window.fixture.a = make(outer, "outer", "open-inner");
    window.fixture.b = make(inner, "inner", "inner-first");
    window.fixture.c = make(empty, "empty", "missing");
    byId("trigger").focus();
    window.fixture.a.setOpen(true);
  }, moduleUrl);
  return page;
}

const active = (page) => page.evaluate(() => document.activeElement.id);
const requests = (page) => page.evaluate(() => window.fixture.state.requests);
const overflow = (page) =>
  page.evaluate(() => document.documentElement.style.overflowY);
const opened = (page) =>
  page.evaluate(() => [window.fixture.outer.open, window.fixture.inner.open]);

async function useBrowser(run) {
  const browser = await chromium.launch({
    channel: process.env.BC_BROWSER_CHANNEL,
    executablePath: process.env.BC_BROWSER_EXECUTABLE_PATH,
  });
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
}

test("controlled modal, focus cycling and native form dismissal", async () => {
  await useBrowser(async (browser) => {
    const page = await setup(browser);
    assert.equal(await active(page), "open-inner");
    await page.keyboard.press("Tab");
    assert.equal(await active(page), "last");
    await page.keyboard.press("Tab");
    assert.equal(await active(page), "first");
    await page.keyboard.press("Tab");
    assert.equal(await active(page), "radio2");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await active(page), "first");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await active(page), "last");
    await page.keyboard.press("Escape");
    await page.keyboard.down("Escape");
    await page.keyboard.down("Escape");
    await page.keyboard.up("Escape");
    assert.deepEqual(await requests(page), [
      ["outer", false, "escape"],
      ["outer", false, "escape"],
    ]);
    assert.deepEqual(await opened(page), [true, false]);
    await page.getByRole("button", { name: "Close" }).click();
    assert.deepEqual((await requests(page)).at(-1), [
      "outer",
      false,
      "close-button",
    ]);
    assert.deepEqual(await opened(page), [true, false]);
    await page.evaluate(() => window.fixture.a.setOpen(false));
    assert.deepEqual(await opened(page), [false, false]);
    assert.equal(await active(page), "trigger");
    assert.equal(await overflow(page), "");
  });
});

test("nested modal, blocked Escape, fallback and cleanup", async () => {
  await useBrowser(async (browser) => {
    const page = await setup(browser);
    await page.evaluate(() => {
      const f = window.fixture;
      f.a.setOpen(true);
      f.b.setOpen(true);
      f.state.escape = false;
      f.state.accept = true;
      f.a.requestClose("close-button");
    });
    assert.equal(await active(page), "inner-first");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await active(page), "inner-last");
    await page.keyboard.press("Escape");
    assert.deepEqual(await requests(page), []);
    assert.deepEqual(await opened(page), [true, true]);
    await page.evaluate(() => (window.fixture.state.escape = true));
    await page.keyboard.press("Escape");
    assert.deepEqual(await requests(page), [["inner", false, "escape"]]);
    assert.deepEqual(await opened(page), [true, false]);
    assert.equal(await active(page), "open-inner");
    assert.equal(await overflow(page), "hidden");
    await page.evaluate(() => document.getElementById("trigger").remove());
    await page.keyboard.press("Escape");
    assert.deepEqual(await opened(page), [false, false]);
    assert.equal(await active(page), "fallback");
    await page.evaluate(() => {
      const f = window.fixture;
      f.c.setOpen(true);
    });
    assert.equal(await active(page), "empty");
    await page.keyboard.press("Tab");
    assert.equal(await active(page), "empty");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await active(page), "empty");
    await page.evaluate(() => {
      const f = window.fixture;
      f.c.dispose();
      f.c.dispose();
      f.a.dispose();
      f.a = f.make(f.outer, "outer", "first");
      f.a.setOpen(true);
    });
    assert.equal(await active(page), "first");
    await page.evaluate(() => {
      window.fixture.outer.remove();
      window.fixture.a.dispose();
    });
    assert.equal(await active(page), "fallback");
    assert.equal(await overflow(page), "");
  });
});

test("outside dismissal rejects drag and click-through", async () => {
  await useBrowser(async (browser) => {
    const page = await setup(browser);
    const inside = await page.locator("#first").boundingBox();
    assert.ok(inside);
    const x = inside.x + inside.width / 2;
    const y = inside.y + inside.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(10, 10);
    await page.mouse.up();
    assert.deepEqual(await requests(page), []);
    await page.mouse.move(10, 10);
    await page.mouse.down();
    await page.mouse.move(x, y);
    await page.mouse.up();
    assert.deepEqual(await requests(page), []);
    await page.evaluate(() => (window.fixture.state.outside = false));
    await page.mouse.click(10, 10);
    assert.deepEqual(await requests(page), []);
    await page.evaluate(() => {
      window.fixture.state.outside = true;
      window.fixture.state.accept = true;
    });
    const background = await page.locator("#background").boundingBox();
    assert.ok(background);
    await page.mouse.click(background.x + 2, background.y + 2);
    assert.deepEqual(await requests(page), [["outer", false, "outside"]]);
    assert.deepEqual(await opened(page), [false, false]);
    assert.equal(await page.evaluate(() => window.fixture.state.background), 0);
  });
});

test("native cancel and unexpected close release resources", async () => {
  await useBrowser(async (browser) => {
    const page = await setup(browser);
    const canceled = await page.evaluate(() => {
      const event = new Event("cancel", { cancelable: true });
      return window.fixture.outer.dispatchEvent(event);
    });
    assert.equal(canceled, false);
    assert.deepEqual(await requests(page), [["outer", false, "escape"]]);
    assert.deepEqual(await opened(page), [true, false]);
    await page.evaluate(() => window.fixture.outer.close());
    const count = () => window.fixture.state.requests.length === 2;
    await page.waitForFunction(count);
    assert.deepEqual((await requests(page)).at(-1), [
      "outer",
      false,
      "programmatic",
    ]);
    assert.equal(await overflow(page), "");
  });
});

test("closing an ancestor releases nested modal resources", async () => {
  await useBrowser(async (browser) => {
    const page = await setup(browser);
    await page.evaluate(() => {
      const f = window.fixture;
      f.b.setOpen(true);
      f.a.setOpen(false);
    });
    assert.deepEqual(await opened(page), [false, false]);
    assert.equal(await active(page), "trigger");
    assert.equal(await overflow(page), "");
    assert.deepEqual(await requests(page), [["inner", false, "programmatic"]]);
    const blocked = await page.evaluate(() => {
      try {
        window.fixture.b.setOpen(true);
        return false;
      } catch {
        return true;
      }
    });
    assert.equal(blocked, true);
    await page.evaluate(() => {
      const f = window.fixture;
      f.a.setOpen(true);
      f.b.setOpen(true);
      f.a.dispose();
    });
    assert.deepEqual(await opened(page), [false, false]);
    assert.equal(await overflow(page), "");
    assert.deepEqual(await requests(page), [["inner", false, "programmatic"]]);
    await page.evaluate(() => window.fixture.b.dispose());
  });
});

test("initial modal without a trigger restores explicit fallback", async () => {
  await useBrowser(async (browser) => {
    const page = await setup(browser);
    const acceptedBody = await page.evaluate(async (url) => {
      const f = window.fixture;
      f.a.setOpen(false);
      document.getElementById("trigger").blur();
      if (document.activeElement !== document.body) {
        throw new Error("Expected initial document focus");
      }
      const { tryFocus } = await import(url);
      const accepted = tryFocus(document.body, document);
      f.a.setOpen(true);
      f.b.setOpen(true);
      f.a.setOpen(false);
      return accepted;
    }, focusUrl);
    assert.equal(acceptedBody, false);
    assert.deepEqual(await opened(page), [false, false]);
    assert.equal(await overflow(page), "");
    assert.equal(await active(page), "fallback");
    assert.deepEqual(await requests(page), [["inner", false, "programmatic"]]);
  });
});
