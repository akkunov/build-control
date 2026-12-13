import assert from "node:assert/strict";
import { freeLoopbackPort, startServer } from "./process.mjs";

const port = await freeLoopbackPort();
const origin = `http://127.0.0.1:${port}`;
const canary = "foundation-server-only-canary";
const stop = await startServer(
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: "1",
    DATABASE_URL: canary,
    MIGRATION_DATABASE_URL: canary,
  },
  `${origin}/health`,
  "apps/web",
);

try {
  const health = await fetch(`${origin}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });

  const page = await fetch(origin, { signal: AbortSignal.timeout(5000) });
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type") ?? "", /^text\/html/);
  const html = await page.text();
  assert.match(html, /<html\b[^>]*\blang="ru-KG"[^>]*>/);
  assert.match(html, /<html\b[^>]*\bdata-theme-preference="system"[^>]*>/);
  assert.match(
    html,
    /<main\b[^>]*><h1\b[^>]*>BUILD CONTROL — основа проекта<\/h1>/,
  );
  assert.doesNotMatch(
    html,
    /DATABASE_URL|foundation-server-only-canary|postgres(?:ql)?:\/\//i,
  );
  const kyrgyz = await fetch(origin, {
    headers: { "Accept-Language": "en;q=0.9, ky-KG;q=0.8" },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(kyrgyz.status, 200);
  assert.match(await kyrgyz.text(), /<html\b[^>]*\blang="ky-KG"[^>]*>/);
  console.log(
    "Production Next HTTP: / and /health returned 200; Russian heading rendered and no server canary exposed",
  );
} finally {
  await stop();
}
