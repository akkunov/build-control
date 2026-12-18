import { createHash } from "node:crypto";
import { createConnection } from "node:net";

export class InvalidAttachment extends Error {}

export type MediaType = "image/png" | "image/jpeg" | "application/pdf";

function matchesContent(bytes: Buffer, type: MediaType) {
  switch (type) {
    case "image/png":
      return (
        bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) &&
        bytes.subarray(12, 16).equals(Buffer.from("IHDR")) &&
        bytes
          .subarray(-12)
          .equals(Buffer.from("0000000049454e44ae426082", "hex"))
      );
    case "image/jpeg":
      return (
        bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")) &&
        bytes.subarray(-2).equals(Buffer.from("ffd9", "hex"))
      );
    case "application/pdf":
      return (
        bytes.subarray(0, 5).equals(Buffer.from("%PDF-")) &&
        /%%EOF[\t\r\n ]*$/.test(bytes.subarray(-32).toString("latin1"))
      );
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
  const parts: Buffer[] = [];
  let size = 0;
  for await (const chunk of source) {
    size += chunk.byteLength;
    if (size > declared.size) throw new InvalidAttachment("INVALID_ATTACHMENT");
    if (chunk.byteLength) {
      const part = Buffer.from(chunk);
      hash.update(part);
      parts.push(part);
    }
  }
  const bytes = Buffer.concat(parts, size);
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
): Promise<"clean" | "infected" | "unavailable"> {
  return new Promise((resolve) => {
    const socket = createConnection({
      path: process.env.ATTACHMENT_CLAMD_SOCKET || "/run/clamav/clamd.ctl",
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
