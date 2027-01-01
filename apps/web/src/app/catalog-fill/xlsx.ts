// Read only the first visible worksheet. No file or ZIP member is persisted.
const utf8 = new TextDecoder("utf-8", { fatal: true });
const mb = 1024 * 1024;
function check(valid: unknown): asserts valid {
  if (!valid) throw new Error("XLSX_FORMAT");
}

const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});
function checksum(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes)
    crc = (crc >>> 8) ^ (table[(byte ^ crc) & 255] ?? 0);
  return (crc ^ 0xffffffff) >>> 0;
}

async function archive(file: File) {
  check(/\.xlsx$/iu.test(file.name) && file.size >= 22 && file.size <= 5 * mb);
  const data = await file.arrayBuffer();
  const view = new DataView(data);
  const u16 = (pos: number) => view.getUint16(pos, true);
  const u32 = (pos: number) => view.getUint32(pos, true);
  const name = (pos: number, len: number) =>
    utf8.decode(new Uint8Array(data, pos, len));
  let end = data.byteLength - 22;
  while (end >= Math.max(0, data.byteLength - 65557) && u32(end) !== 0x06054b50)
    end--;
  check(
    end >= 0 &&
      u32(end) === 0x06054b50 &&
      end + 22 + u16(end + 20) === data.byteLength,
  );
  const count = u16(end + 10);
  const start = u32(end + 16);
  check(
    !u32(end + 4) &&
      count === u16(end + 8) &&
      count <= 1024 &&
      start + u32(end + 12) === end,
  );
  const members = new Map<
    string,
    {
      offset: number;
      method: number;
      crc: number;
      packed: number;
      size: number;
    }
  >();
  let pos = start;
  for (let i = 0; i < count; i++) {
    check(u32(pos) === 0x02014b50 && !(u16(pos + 8) & 1));
    const len = u16(pos + 28);
    const path = name(pos + 46, len);
    check(!members.has(path) && !/(?:vbaProject|\\|^\/|\.\.\/)/iu.test(path));
    members.set(path, {
      offset: u32(pos + 42),
      method: u16(pos + 10),
      crc: u32(pos + 16),
      packed: u32(pos + 20),
      size: u32(pos + 24),
    });
    pos += 46 + len + u16(pos + 30) + u16(pos + 32);
  }
  check(pos === end);
  let remaining = 16 * mb;
  return async (path: string, maximum: number) => {
    const info = members.get(path);
    if (!info) return;
    const { offset, method, crc, packed, size } = info;
    check(
      size <= remaining && size <= maximum && (method === 0 || method === 8),
    );
    remaining -= size;
    check(
      u32(offset) === 0x04034b50 &&
        !(u16(offset + 6) & 1) &&
        u16(offset + 8) === method,
    );
    const length = u16(offset + 26);
    const from = offset + 30 + length + u16(offset + 28);
    check(from + packed <= start && path === name(offset + 30, length));
    const compressed = data.slice(from, from + packed);
    let bytes: Uint8Array;
    if (method === 0) bytes = new Uint8Array(compressed);
    else {
      bytes = new Uint8Array(size);
      const reader = new Blob([compressed])
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"))
        .getReader();
      let written = 0;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          check(value.length <= size - written);
          bytes.set(value, written);
          written += value.length;
        }
        check(written === size);
      } finally {
        await reader.cancel();
      }
    }
    check(bytes.length === size && checksum(bytes) === crc);
    const xml = utf8.decode(bytes);
    check(!/<!DOCTYPE|<!ENTITY/iu.test(xml));
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    check(!doc.getElementsByTagNameNS("*", "parsererror").length);
    return doc;
  };
}

function nodes(root: Document | Element, tag: string) {
  return Array.from(root.getElementsByTagNameNS("*", tag));
}
const rich = (cell: Element) =>
  nodes(cell, "t")
    .map((n) => n.textContent ?? "")
    .join("");
function readCell(cell: Element, strings: string[]) {
  const type = cell.getAttribute("t");
  const value = nodes(cell, "v")[0]?.textContent ?? "";
  if (type === "inlineStr") return rich(cell);
  if (type === "s") {
    const str = strings[Number(value)];
    check(/^\d+$/u.test(value) && str !== undefined);
    return str;
  }
  check(!type || type === "str" || type === "n");
  return value;
}

export async function worksheet(file: File) {
  const read = await archive(file);
  const book = await read("xl/workbook.xml", mb);
  const rels = await read("xl/_rels/workbook.xml.rels", mb);
  check(book && rels);
  const first = nodes(book, "sheet")[0];
  check(first && [null, "visible"].includes(first.getAttribute("state")));
  const id = Array.from(first.attributes).find(
    (a) => a.localName === "id",
  )?.value;
  const rel = nodes(rels, "Relationship").find(
    (n) => n.getAttribute("Id") === id,
  );
  check(
    id &&
      rel &&
      !rel.getAttribute("TargetMode") &&
      rel.getAttribute("Type")?.endsWith("/worksheet"),
  );
  const target = rel.getAttribute("Target")?.replace(/^\/xl\//u, "");
  check(target && /^worksheets\/[\w.-]+\.xml$/u.test(target));
  const shared = await read("xl/sharedStrings.xml", 8 * mb);
  const strings = shared ? nodes(shared, "si").map(rich) : [];
  const sheet = await read("xl/" + target, 12 * mb);
  check(
    sheet &&
      sheet.documentElement.localName === "worksheet" &&
      !nodes(sheet, "f").length,
  );
  const rows = nodes(sheet, "row");
  check(rows.length <= 6200);
  const result: { line: number; cells: Map<string, string> }[] = [];
  let last = 0;
  for (const row of rows) {
    const line = Number(row.getAttribute("r"));
    check(Number.isInteger(line) && line > last && line <= 1048576);
    last = line;
    const cells = new Map<string, string>();
    const columns = nodes(row, "c");
    check(columns.length <= 128);
    for (const cell of columns) {
      const ref = /^([A-Z]{1,3})(\d+)$/u.exec(cell.getAttribute("r") ?? "");
      check(ref?.[1] && Number(ref[2]) === line && !cells.has(ref[1]));
      const value = readCell(cell, strings).trim();
      if (value) cells.set(ref[1], value);
    }
    if (cells.size) {
      check(!["true", "1"].includes(row.getAttribute("hidden") ?? ""));
      result.push({ line, cells });
    }
  }
  return result;
}
