// ZIP32 with stored entries. Blob parts avoid a second allocation of the entire archive.
const encoder = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) {
    value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  }
  return value;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

export function zip(files) {
  if (files.size > 65535) throw new Error("zip32-entry-limit");
  const parts = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [path, bytes] of files) {
    const name = encoder.encode(path);
    if (!name.length || name.length > 65535 || bytes.length > 0xffffffff) {
      throw new Error("zip32-entry-too-large");
    }
    const checksum = crc32(bytes);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true);
    local.setUint16(12, 33, true); // 1980-01-01
    local.setUint32(14, checksum, true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, name.length, true);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x800, true);
    central.setUint16(14, 33, true);
    central.setUint32(16, checksum, true);
    central.setUint32(20, bytes.length, true);
    central.setUint32(24, bytes.length, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);
    parts.push(local.buffer, name, bytes);
    directory.push(central.buffer, name);
    offset += local.byteLength + name.length + bytes.length;
    directorySize += central.byteLength + name.length;
    if (offset + directorySize + 22 > 0xffffffff)
      throw new Error("zip32-size-limit");
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.size, true);
  end.setUint16(10, files.size, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end.buffer], {
    type: "application/zip",
  });
}

export async function sha256(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function storeAsset(files, asset) {
  const bytes = Uint8Array.from(asset.bytes);
  const checksum = await sha256(bytes);
  const extension = asset.format === "SVG" ? "svg" : "png";
  let path = `assets/${checksum}.${extension}`;
  let collision = 0;
  while (files.has(path)) {
    const stored = files.get(path);
    if (
      stored.length === bytes.length &&
      stored.every((byte, index) => byte === bytes[index])
    ) {
      return {
        id: asset.id,
        format: asset.format,
        path,
        sha256: checksum,
        byteLength: bytes.length,
      };
    }
    path = `assets/${checksum}-${++collision}.${extension}`;
  }
  files.set(path, bytes);
  return {
    id: asset.id,
    format: asset.format,
    path,
    sha256: checksum,
    byteLength: bytes.length,
  };
}

export async function finishArchive(files, data, assets) {
  const json = encoder.encode(JSON.stringify({ ...data, assets }) + "\n");
  files.set("design.json", json);
  const sums = new Map(assets.map(({ path, sha256 }) => [path, sha256]));
  sums.set("design.json", await sha256(json));
  const lines = [...sums]
    .sort()
    .map(([path, digest]) => `${digest}  ${path}\n`);
  files.set("SHA256SUMS", encoder.encode(lines.join("")));
  return zip(files);
}
