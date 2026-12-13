import assert from "node:assert/strict";
import { brotliDecompressSync } from "node:zlib";

// Read the untransformed OpenType metadata tables in the pinned WOFF2.
// Geometry transforms in other tables are skipped by stored length.
// https://www.w3.org/TR/WOFF2/#table_dir_format
export function readFontMetadata(file) {
  assert.equal(file.toString("ascii", 0, 4), "wOF2");
  assert.equal(file.readUInt32BE(8), file.length);
  assert.equal(file.readUInt16BE(14), 0);
  const wanted = new Map([
    [0, "cmap"],
    [5, "name"],
    [47, "fvar"],
  ]);
  const tables = new Map();
  let cursor = 48;
  let offset = 0;
  function readBase128() {
    let value = 0;
    for (let index = 0; index < 5; index++) {
      const byte = file.readUInt8(cursor++);
      assert.ok(index > 0 || byte !== 0x80);
      value = value * 128 + (byte & 0x7f);
      assert.ok(value <= 0xffffffff);
      if ((byte & 0x80) === 0) return value;
    }
    throw new Error("Invalid WOFF2 UIntBase128");
  }
  for (let index = 0; index < file.readUInt16BE(12); index++) {
    const flags = file.readUInt8(cursor++);
    const tagIndex = flags & 0x3f;
    const transform = flags >> 6;
    const tag =
      tagIndex === 63
        ? file.toString("ascii", cursor, (cursor += 4))
        : wanted.get(tagIndex);
    const original = readBase128();
    const transformed =
      tagIndex === 10 || tagIndex === 11 ? transform !== 3 : transform !== 0;
    const length = transformed ? readBase128() : original;
    if (tag === "name" || tag === "cmap" || tag === "fvar") {
      assert.ok(!transformed && !tables.has(tag));
      tables.set(tag, { offset, length });
    }
    offset += length;
  }
  const end = cursor + file.readUInt32BE(20);
  assert.ok(end <= file.length);
  const data = brotliDecompressSync(file.subarray(cursor, end), {
    maxOutputLength: offset,
  });
  assert.equal(data.length, offset);
  function table(name) {
    const entry = tables.get(name);
    assert.ok(entry, "Missing OpenType table " + name);
    return data.subarray(entry.offset, entry.offset + entry.length);
  }

  const names = table("name");
  const storage = names.readUInt16BE(4);
  function name(nameId) {
    for (let index = 0; index < names.readUInt16BE(2); index++) {
      const row = 6 + 12 * index;
      const platform = names.readUInt16BE(row);
      const language = names.readUInt16BE(row + 4);
      if (
        platform !== 3 ||
        language !== 0x0409 ||
        names.readUInt16BE(row + 6) !== nameId
      )
        continue;
      const length = names.readUInt16BE(row + 8);
      const start = storage + names.readUInt16BE(row + 10);
      assert.ok(length % 2 === 0 && start + length <= names.length);
      return Buffer.from(names.subarray(start, start + length))
        .swap16()
        .toString("utf16le");
    }
    return null;
  }

  const variables = table("fvar");
  const axes = {};
  assert.equal(variables.readUInt16BE(0), 1);
  assert.equal(variables.readUInt16BE(10), 20);
  for (let index = 0; index < variables.readUInt16BE(8); index++) {
    const row = variables.readUInt16BE(4) + 20 * index;
    axes[variables.toString("ascii", row, row + 4)] = {
      min: variables.readInt32BE(row + 4) / 65536,
      default: variables.readInt32BE(row + 8) / 65536,
      max: variables.readInt32BE(row + 12) / 65536,
    };
  }

  const cmapTable = table("cmap");
  let cmap;
  for (let index = 0; index < cmapTable.readUInt16BE(2); index++) {
    const row = 4 + 8 * index;
    // Windows Unicode BMP subtable, format 4. All project glyphs are in BMP.
    if (
      cmapTable.readUInt16BE(row) !== 3 ||
      cmapTable.readUInt16BE(row + 2) !== 1
    )
      continue;
    const start = cmapTable.readUInt32BE(row + 4);
    assert.equal(cmapTable.readUInt16BE(start), 4);
    cmap = cmapTable.subarray(start, start + cmapTable.readUInt16BE(start + 2));
    break;
  }
  assert.ok(cmap, "Missing Unicode BMP cmap");
  const count = cmap.readUInt16BE(6) / 2;
  function glyphId(codepoint) {
    for (let index = 0; index < count; index++) {
      const column = 2 * index;
      const end = cmap.readUInt16BE(14 + column);
      if (codepoint > end) continue;
      const start = cmap.readUInt16BE(16 + 2 * count + column);
      if (codepoint < start) return 0;
      const delta = cmap.readInt16BE(16 + 4 * count + column);
      const range = 16 + 6 * count + column;
      const distance = cmap.readUInt16BE(range);
      if (!distance) return (codepoint + delta) & 0xffff;
      const indexInArray = cmap.readUInt16BE(
        range + distance + 2 * (codepoint - start),
      );
      return indexInArray ? (indexInArray + delta) & 0xffff : 0;
    }
    return 0;
  }
  return { name, axes, glyphId };
}
