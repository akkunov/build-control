import { crc32 } from "node:zlib";
import { createHash } from "node:crypto";
import { createConnection } from "node:net";

export class InvalidAttachment extends Error {}

export type MediaType = "image/png" | "image/jpeg" | "application/pdf";

function validPng(bytes: Buffer) {
  if (!bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")))
    return false;
  let offset = 8;
  let hasData = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + 8 + length;
    if (
      end + 4 > bytes.length ||
      crc32(bytes.subarray(offset + 4, end)) !== bytes.readUInt32BE(end)
    )
      return false;
    const type = bytes.toString("latin1", offset + 4, offset + 8);
    if (
      offset === 8 &&
      (type !== "IHDR" ||
        length !== 13 ||
        !bytes.readUInt32BE(offset + 8) ||
        !bytes.readUInt32BE(offset + 12))
    )
      return false;
    if (type === "IDAT" && length > 0) hasData = true;
    if (type === "IEND")
      return hasData && length === 0 && end + 4 === bytes.length;
    offset = end + 4;
  }
  return false;
}

function validJpeg(bytes: Buffer) {
  if (
    bytes.length < 4 ||
    bytes.readUInt16BE(0) !== 0xffd8 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    return false;
  let offset = 2;
  let frame = false;
  while (offset + 4 < bytes.length && bytes[offset] === 0xff) {
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === undefined || offset + 2 > bytes.length) return false;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length - 2) return false;
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker)
    )
      frame = length >= 11 && bytes.readUInt16BE(offset + 5) > 0;
    if (marker === 0xda)
      return frame && length >= 8 && offset + length < bytes.length - 2;
    offset += length;
  }
  return false;
}

function matchesContent(bytes: Buffer, type: MediaType) {
  switch (type) {
    case "image/png":
      return validPng(bytes);
    case "image/jpeg":
      return validJpeg(bytes);
    case "application/pdf": {
      if (
        !/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(bytes.toString("latin1", 0, 10))
      )
        return false;
      const trailer = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(
        bytes.subarray(-1024).toString("latin1"),
      );
      if (!trailer) return false;
      const offset = Number(trailer[1]);
      if (!Number.isSafeInteger(offset) || offset >= bytes.length) return false;
      return /^(?:xref\s|\d+\s+\d+\s+obj\b)/.test(
        bytes.toString("latin1", offset, offset + 64),
      );
    }
    default:
      return false;
  }
}

export async function readAttachment(
  source: AsyncIterable<Uint8Array>,
  declared: { size: number; sha256: string; mediaType: MediaType },
  policy: { maxBytes: number; mediaTypes: readonly MediaType[] },
) {
  if (
    !Number.isSafeInteger(policy.maxBytes) ||
    policy.maxBytes < 1 ||
    !Number.isSafeInteger(declared.size) ||
    declared.size < 1 ||
    declared.size > policy.maxBytes ||
    !policy.mediaTypes.includes(declared.mediaType) ||
    !/^[a-f0-9]{64}$/.test(declared.sha256)
  )
    throw new InvalidAttachment("INVALID_ATTACHMENT");
  const hash = createHash("sha256");
  const bytes = Buffer.allocUnsafe(declared.size);
  let size = 0;
  for await (const chunk of source) {
    if (size + chunk.byteLength > declared.size)
      throw new InvalidAttachment("INVALID_ATTACHMENT");
    bytes.set(chunk, size);
    hash.update(bytes.subarray(size, size + chunk.byteLength));
    size += chunk.byteLength;
  }
  if (
    size !== declared.size ||
    hash.digest("hex") !== declared.sha256 ||
    !matchesContent(bytes, declared.mediaType)
  )
    throw new InvalidAttachment("INVALID_ATTACHMENT");
  return bytes;
}

// clamd INSTREAM uses length-prefixed chunks and a zero-length terminator.
export function scanAttachment(
  bytes: Buffer,
  socketPath = process.env.ATTACHMENT_CLAMD_SOCKET || "/run/clamav/clamd.ctl",
): Promise<"clean" | "infected" | "unavailable"> {
  return new Promise((resolve) => {
    const socket = createConnection({
      path: socketPath,
    });
    function finish(result: "clean" | "infected" | "unavailable") {
      clearTimeout(deadline);
      socket.destroy();
      resolve(result);
    }
    const deadline = setTimeout(() => finish("unavailable"), 30000);
    let reply = "";
    socket.once("error", () => finish("unavailable"));
    socket.once("close", () => finish("unavailable"));
    socket.on("data", (data: Buffer) => {
      if (reply.length + data.length > 1024) return finish("unavailable");
      reply += data.toString("latin1");
      if (!reply.includes("\0")) return;
      if (reply === "stream: OK\0") finish("clean");
      else if (/^stream: [^\0\r\n]+ FOUND\0$/.test(reply)) finish("infected");
      else finish("unavailable");
    });
    socket.once("connect", () => {
      socket.write("zINSTREAM\0");
      const length = Buffer.alloc(4);
      length.writeUInt32BE(bytes.length);
      socket.write(length);
      socket.write(bytes);
      socket.write(Buffer.alloc(4));
    });
  });
}
