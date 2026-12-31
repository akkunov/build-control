import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export const commands = new Map([
  ["unit", "pnpm test"],
  ["integration", "pnpm test:integration"],
  ...["auth:e2e", "auth:manual", "access:e2e", "lifecycle", "assurance"].map(
    (name) => [name, "pnpm run test:" + name],
  ),
]);
export const nameFor = (command) =>
  command.replaceAll(" ", "_").replaceAll(":", "-");
export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");
export const ids = Array.from(
  { length: 48 },
  (_, i) => "AT-" + String(i + 1).padStart(2, "0"),
);

// Validate the entire run before matching individual scenarios. A later zero
// must never replace a failure, nor may a previous log supply a missing test.
export function readResults(text, source) {
  const remaining = new Set([...commands.values()].map(nameFor));
  const hashes = new Map();
  for (const row of text.trim().split(/\r?\n/)) {
    const [name, exit, snapshot, hash, ...extra] = row.trim().split(/\s+/);
    assert.ok(remaining.delete(name), "Duplicate or unknown suite: " + name);
    assert.equal(extra.length, 0, name);
    assert.equal(exit, "0", name + " failed");
    assert.equal(snapshot, source, name + " source mismatch");
    assert.match(hash, /^[a-f0-9]{64}$/, name);
    hashes.set(name, hash);
  }
  assert.equal(
    remaining.size,
    0,
    "Missing suites: " + [...remaining].join(", "),
  );
  return hashes;
}

export function verifiedLines(bytes, expected, name) {
  assert.equal(sha256(bytes), expected, name + " log changed");
  const log = bytes.toString("utf8").replaceAll("\r", "");
  const failure =
    /^\s*(?:ℹ (?:fail|skipped|cancelled|todo) [1-9]|✖|✗|not ok )|\b(?:FAIL(?:ED)?|SKIP(?:PED)?|NOT[ _-]PASS|CANCELLED)\b|# (?:SKIP|TODO)\b/m;
  // Never include a full HTTP or database log in an assertion error.
  assert.ok(!failure.test(log), name + " has failures or skipped checks");
  return log.split("\n").map((line) => line.replace(/^ℹ /, "").trim());
}

export function locate(lines, marker, command) {
  const index = lines.findIndex((line) => {
    if (command === commands.get("unit"))
      return (
        line === "✔ " + marker ||
        (line.startsWith("✔ " + marker + " (") && line.endsWith("ms)"))
      );
    if (!line.startsWith(marker)) return false;
    if (/^(?:AT-48|OPS-01|OPS-22)-/.test(marker))
      return line === marker + " PASS";
    const tail = line.slice(marker.length);
    return (!tail || /^[ :,]/.test(tail)) && /(?:^| )PASS(?:$|[ :])/.test(line);
  });
  assert.notEqual(index, -1, command + " missing " + marker);
  return index + 1;
}

export function checkMatrix(bus, matrix, tasks, proof) {
  for (const key of ["DEV-12.4", "ROLE-PILOT-21"]) {
    const entries = tasks.filter((task) => task.id === key);
    assert.equal(entries.length, 1, key);
    assert.deepEqual(entries[0].acceptance, ids, key);
  }
  assert.deepEqual([...proof.keys()].sort(), ids);
  const rows = (text) =>
    text.split("\n").filter((line) => /^\|\s*AT-\d/.test(line));
  const criteria = rows(bus),
    evidence = rows(matrix);
  assert.equal(criteria.length, ids.length, "BUS-05");
  assert.equal(evidence.length, ids.length, "TRACEABILITY");
  for (const [index, id] of ids.entries()) {
    const spec = criteria[index],
      row = evidence[index];
    assert.ok(
      spec.startsWith("| " + id + " |") && row.startsWith(spec),
      id + " drift",
    );
    const { command, markers } = proof.get(id);
    assert.ok(
      row.endsWith(
        "| LOCAL_PASS | " + command + " | " + markers.join(", ") + " |",
      ),
      id + " evidence mismatch",
    );
  }
  return criteria;
}
