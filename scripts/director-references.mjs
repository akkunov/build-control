import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

// Read-only structural validation of the two DirectorQA98 exports.
// Labels alone cannot identify a scenario (e.g. two inventory screens).
const folder = process.argv[2];
assert.ok(
  folder,
  "Specify the directory containing Director98.json and Visual98.json",
);
function read(name) {
  const raw = readFileSync(join(folder, name));
  console.log(name, createHash("sha256").update(raw).digest("hex"));
  return JSON.parse(raw.toString("utf8"));
}
const { rows } = read("Director98.json");
const pairs = read("Visual98.json");
const images = new Map(pairs);
const nodes = new Map(rows.map((row) => [row.id, row]));
const count = 98;
assert.equal(rows.length, 4 * count);
assert.equal(nodes.size, rows.length);
assert.equal(pairs.length, rows.length);
assert.equal(images.size, nodes.size);
const variants = new Set();
let transitions = 0;
for (let start = 0; start < rows.length; start += count) {
  const sample = rows[start];
  const variant = sample.name.split(" · ").slice(2, 4).join("/");
  assert.match(variant, /^(Desktop|Mobile)\/(Light|Dark)$/);
  variants.add(variant);
  const [w, h] = variant.startsWith("Mobile") ? [390, 900] : [1440, 960];
  const ids = new Set(rows.slice(start, start + count).map((x) => x.id));
  for (let index = 0; index < count; index++) {
    const row = rows[start + index];
    assert.equal(row.name.split(" · ").slice(2, 4).join("/"), variant);
    assert.equal(
      row.name.split(" · ").slice(4).join(" · "),
      rows[index].name.split(" · ").slice(4).join(" · "),
    );
    assert.deepEqual([row.w, row.h], [w, h], row.id);
    const jpeg = Buffer.from(images.get(row.id), "base64");
    assert.equal(jpeg.readUInt16BE(0), 0xffd8, row.id);
    assert.equal(jpeg.readUInt16BE(jpeg.length - 2), 0xffd9, row.id);
    for (const [, target, kind, rect] of row.links) {
      assert.equal(kind, "NODE");
      assert.ok(ids.has(target), row.id + " -> " + target);
      assert.ok(
        rect.length === 4 &&
          rect.every(Number.isFinite) &&
          rect[2] > 0 &&
          rect[3] > 0,
        row.id,
      );
      transitions++;
    }
  }
  console.log(variant, count, sample.w, sample.h);
}
assert.equal(variants.size, 4);
assert.equal(transitions, 3888);
console.log(
  "Export references only:",
  images.size,
  "frames,",
  transitions,
  "linked actions. Application parity is checked separately.",
);
