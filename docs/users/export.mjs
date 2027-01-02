import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const target = resolve(process.argv[2] ?? "output");
const path = join(target, "BUILD-CONTROL.html");
const pdf = join(target, "pdf", "BUILD-CONTROL.pdf");
await mkdir(join(target, "pdf"), { recursive: true });
let html = await readFile(new URL("./guide.html", import.meta.url), "utf8");
for (const [, src] of html.matchAll(/src="(screens\/[a-z]+\.png)"/g)) {
  const data = await readFile(new URL(src, import.meta.url));
  html = html.replace(src, "data:image/png;base64," + data.toString("base64"));
}
assert.doesNotMatch(html, /src="screens\//);
await writeFile(path, html);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ offline: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(pathToFileURL(path).href);
  await page.emulateMedia({ media: "print" });
  const pages = await page.evaluate(async () => {
    await document.fonts.ready;
    const scenes = Array.from(document.querySelectorAll(".stage section"));
    return Promise.all(
      scenes.map(async (s) => {
        const image = s.querySelector("img");
        await image.decode();
        const bounds = s.getBoundingClientRect();
        const clipped = [...s.querySelectorAll("*")].some((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width > 0 &&
            (r.right > bounds.right + 1 ||
              r.bottom > bounds.bottom + 1 ||
              r.top < bounds.top - 1 ||
              r.left < bounds.left - 1)
          );
        });
        return {
          title: s.querySelector("h2").textContent,
          ready: !clipped && image.width > 0 && bounds.height > 0,
        };
      }),
    );
  });
  assert.ok(pages.length);
  assert.deepEqual(
    pages.filter((p) => !p.ready),
    [],
  );
  assert.deepEqual(errors, []);
  await page.pdf({
    path: pdf,
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
    outline: true,
  });
  console.log("Offline guide and PDF", pages.length, "screens");
} finally {
  await browser.close();
}
