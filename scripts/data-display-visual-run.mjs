import fs from "node:fs/promises";
import { capture } from "./data-display-visual-capture.mjs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { freeLoopbackPort, startServer } from "./process.mjs";
const stories = fileURLToPath(new URL("../apps/storybook/", import.meta.url));
const require = createRequire(resolve(stories, "package.json"));
const vite = resolve(
  dirname(require.resolve("vite/package.json")),
  "bin/vite.js",
);
const base = "docs/reviews/assets/DEV-02.3-visual/recovery-02";
const language = process.argv[2] === "ky" ? "ky" : "ru";
const dir = language === "ky" ? `${base}/ky` : base;
const mapPath = "docs/reviews/DEV-02.3-figma-map.json";
const map = JSON.parse(await fs.readFile(mapPath, "utf8"));
const variants = map.variants
  .filter((v) => v.status === "ACTIVE")
  .map((v) =>
    v.family === "Table Row" && v.state.startsWith("Material ")
      ? {
          ...v,
          originalStory: v.story,
          story: "build-control-data-display-material--rows",
        }
      : v,
  );
if (variants.length !== 196 || new Set(variants.map((v) => v.id)).size !== 196)
  throw new Error("Unexpected ACTIVE coverage");
const port = await freeLoopbackPort();
const origin = `http://127.0.0.1:${port}`;
const stop = await startServer(
  [
    vite,
    "preview",
    "--outDir",
    "dist",
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--strictPort",
  ],
  process.env,
  origin,
  stories,
);
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await fs.mkdir(dir, { recursive: true });
  const captures = await capture(page, origin, variants, dir, language);
  await fs.writeFile(
    `${dir}/captures.json`,
    JSON.stringify(captures, null, 2),
    { flag: "wx" },
  );
} finally {
  await browser?.close();
  await stop();
}
