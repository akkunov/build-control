import { readFile, writeFile } from "node:fs/promises";
import { zip } from "./archive.mjs";

const read = async (path) =>
  (await readFile(new URL(path, import.meta.url), "utf8")).replace(
    /\r\n/g,
    "\n",
  );
const [manifest, code, template, archive, ui, guide] = await Promise.all(
  [
    "manifest.json",
    "dist/code.js",
    "ui.html",
    "archive.mjs",
    "ui.mjs",
    "README.md",
  ].map(read),
);
const html = template
  .toString()
  .replace(
    "<!-- EXPORTER_SCRIPT -->",
    () =>
      `<script>\n${archive.toString().replace(/^export /gm, "")}\n${ui}\n</script>`,
  );
const encoder = new TextEncoder();
const files = new Map(
  [
    ["manifest.json", manifest],
    ["code.js", code],
    ["ui.html", html],
    ["README.md", guide],
  ].map(([path, text]) => [path, encoder.encode(text)]),
);
const blob = zip(files);
const bytes = Buffer.from(await blob.arrayBuffer());
const target = new URL("figma-export-plugin.zip", import.meta.url);
if (process.argv.includes("--check")) {
  if (!bytes.equals(await readFile(target)))
    throw new Error("Plugin ZIP differs from source build");
} else {
  await writeFile(target, bytes);
}
