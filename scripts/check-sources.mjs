import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(
  await readFile(new URL("SOURCE-HASHES.json", root), "utf8"),
);
for (const [file, expected] of Object.entries(manifest)) {
  const bytes = await readFile(new URL(file, root));
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    expected,
    file,
  );
}
console.log(
  `SHA-256 verified for ${Object.keys(manifest).length} source files`,
);
