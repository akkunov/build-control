import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { readAttachment } from "../apps/api/src/modules/attachments/content.ts";
import { samplePdf } from "../apps/api/test/attachment-fixture.ts";

const input = samplePdf("x".repeat(8 * 1024 * 1024));
const meta = {
  size: input.length,
  sha256: createHash("sha256").update(input).digest("hex"),
  mediaType: "application/pdf",
};
async function* source() {
  for (let offset = 0; offset < input.length; offset += 65536)
    yield input.subarray(offset, offset + 65536);
}
const times = [];
const baseline = process.memoryUsage();
let peakRss = baseline.rss;
let peakBuffers = baseline.arrayBuffers;
for (let i = 0; i < 12; i++) {
  const start = performance.now();
  const buffers = await Promise.all(
    Array.from({ length: 4 }, () =>
      readAttachment(source(), meta, {
        maxBytes: input.length,
        mediaTypes: ["application/pdf"],
      }),
    ),
  );
  if (buffers.some((b) => b.length !== input.length))
    throw new Error("Incomplete read");
  times.push(performance.now() - start);
  const sample = process.memoryUsage();
  peakRss = Math.max(peakRss, sample.rss);
  peakBuffers = Math.max(peakBuffers, sample.arrayBuffers);
}
times.sort((a, b) => a - b);
console.log(
  JSON.stringify({
    node: process.version,
    platform: process.platform,
    concurrency: 4,
    rounds: times.length,
    bytes: input.length,
    p50_ms: times[5],
    p95_ms: times[11],
    sampled_rss_delta: peakRss - baseline.rss,
    sampled_array_buffer_delta: peakBuffers - baseline.arrayBuffers,
  }),
);
