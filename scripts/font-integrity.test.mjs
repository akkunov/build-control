import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { readFontMetadata } from "./read-woff2-metadata.mjs";

const directory = new URL("../packages/design-tokens/fonts/", import.meta.url);
const manifest = JSON.parse(
  await readFile(new URL("manifest.json", directory), "utf8"),
);
const font = await readFile(new URL(manifest.font.file, directory));
const license = await readFile(new URL(manifest.license.file, directory));
const metadata = readFontMetadata(font);

test("verifies the pinned Inter WOFF2 and original SIL OFL notice", async () => {
  assert.equal(manifest.release, "4.1");
  assert.equal(manifest.tag, "v" + manifest.release);
  assert.equal(manifest.license.spdx, "OFL-1.1");
  for (const [bytes, record] of [
    [font, manifest.font],
    [license, manifest.license],
  ]) {
    assert.equal(bytes.length, record.bytes);
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      record.sha256,
    );
    assert.equal(
      createHash("sha1")
        .update("blob " + bytes.length + "\0")
        .update(bytes)
        .digest("hex"),
      record.gitBlob,
    );
  }
  assert.ok(license.toString("utf8").startsWith(manifest.license.copyright));
  assert.match(license.toString("utf8"), /SIL OPEN FONT LICENSE Version 1\.1/);
  assert.match(metadata.name(13), /SIL Open Font License, Version 1\.1/);
});

test("checks font family, face, name version, variable axes and local CSS", async () => {
  assert.equal(metadata.name(1), manifest.font.family);
  assert.equal(metadata.name(2), manifest.font.subfamily);
  assert.equal(metadata.name(5), manifest.font.nameVersion);
  assert.equal(metadata.name(6), manifest.font.postScriptName);
  assert.deepEqual(metadata.axes, manifest.font.axes);
  for (const weight of [400, 500, 600, 700])
    assert.ok(
      metadata.axes.wght.min <= weight && weight <= metadata.axes.wght.max,
    );
  const css = await readFile(new URL("fonts.css", directory), "utf8");
  assert.match(css, /font-family: "Inter";/);
  assert.deepEqual(
    [...css.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]),
    ['"./InterVariable.woff2"'],
  );
  assert.match(css, /font-weight: 100 900;/);
  assert.match(css, /font-display: swap;/);
});

test("checks the real Unicode cmap for RU/KY, digits and interface punctuation", () => {
  const russian = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ";
  const kyrgyz = russian + "ӨҮҢ";
  const ascii = Array.from({ length: 95 }, (_, index) =>
    String.fromCodePoint(32 + index),
  ).join("");
  const interfaceSymbols = "№‰±−×÷≤≥«»“”’…–—‑·\u00a0\u2009\u202f";
  const characters = new Set(
    ascii + kyrgyz + kyrgyz.toLowerCase() + interfaceSymbols,
  );
  for (const glyph of characters) {
    const character = glyph.codePointAt(0);
    assert.notEqual(
      metadata.glyphId(character),
      0,
      "Missing U+" + character.toString(16).toUpperCase(),
    );
  }
  console.log("Verified " + characters.size + " distinct cmap code points");
});
