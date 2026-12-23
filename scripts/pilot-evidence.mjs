import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { createHash } from "node:crypto";

const folder = process.argv[2];
assert.ok(folder, "Pass the local log directory");
const read = (path) => readFileSync(path, "utf8").replaceAll("\r", "");
// Bind the six logs to application and test sources, independent of commit
// metadata and review documents. Include untracked, non-ignored source files.
const sourceHash = createHash("sha256");
const paths = execFileSync(
  "git",
  [
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "-z",
    "--",
    "apps",
    "packages",
    "infra",
    "scripts",
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "compose.yaml",
  ],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean)
  .sort();
assert.ok(paths.includes("pnpm-lock.yaml"));
for (const path of paths) {
  sourceHash
    .update(path + "\0")
    .update(createHash("sha256").update(readFileSync(path)).digest());
}
const digest = sourceHash.digest("hex");
const stamp = join(folder, "sources.sha256");
if (process.argv[3] === "--stamp") {
  writeFileSync(stamp, digest + "\n", { flag: "wx" });
  console.log("Source snapshot", digest);
  process.exit(0);
}
assert.equal(read(stamp).trim(), digest, "Source changed since snapshot");
console.log("Source snapshot", digest);
const results = new Map();
for (const line of read(join(folder, "results.txt")).trim().split("\n")) {
  const [name, exit] = line.trim().split(/\s+/);
  results.set(name, exit);
}
const required = JSON.parse(read("docs/tasks/registry.json")).tasks.find(
  (t) => t.id === "DEV-12.4",
).acceptance;
const bus = read("docs/specifications/BUS-05.md").split("\n");
const proof = new Map();
const logs = new Map();
function check(command, ...markers) {
  const name = command.replaceAll(" ", "_").replaceAll(":", "-");
  assert.equal(results.get(name), "0", command);
  if (!logs.has(command)) {
    const log = read(join(folder, name + ".log"));
    assert.doesNotMatch(
      log,
      /^(?:ℹ (?:fail|skipped|cancelled) [1-9]|✖|not ok )/m,
      command,
    );
    logs.set(command, log);
  }
  const lines = logs.get(command).split("\n");
  for (const marker of markers)
    assert.ok(
      lines.some((line) => line.includes(marker) && line.includes("PASS")),
      command + " missing " + marker,
    );
}
function add(ids, command, ...markers) {
  check(command, ...markers);
  for (const n of ids) {
    const id = "AT-" + String(n).padStart(2, "0");
    assert.ok(!proof.has(id), id);
    proof.set(id, [command, markers.join(", ")]);
  }
}
const sql = (ids, ...markers) => add(ids, "pnpm test:integration", ...markers);
const access = "pnpm run test:access:e2e",
  lc = "pnpm run test:lifecycle",
  manual = "pnpm run test:auth:manual",
  auth = "pnpm run test:auth:e2e",
  assurance = "pnpm run test:assurance";
add([1], access, "DIR-02/03 HTTPS", "DIR-15 HTTPS");
sql([2], "RBAC tenant, scope", "OPS-20 AT-02/47");
sql([3], "OPS-03: concurrent 60 + 60 / 100", "independent plan revision");
add([4], lc, "LC-07 700/80/20/0/200/0/0/80", "LC-08 700/60/20/0/220/0/0/100");
sql([5], "OPS-05: race, replay, unique segment");
sql([6, 20, 21, 23, 24], "OPS-14 AT-06/19/20/21/22/23/24");
sql([7, 8], "OPS-09 AT-07/08");
sql([9], "OPS-21 AT-09/47");
sql([10, 11], "OPS-10 AT-09/10/11");
sql([12, 13, 14], "OPS-11 AT-12/13/14");
sql([15, 16, 17], "OPS-12 AT-14/15/16/17 LC-F01");
sql([18, 19], "OPS-13 AT-18/19");
sql([22], "Inventory AT-12/22/34/40/44", "OPS-14 AT-06/19/20/21/22/23/24");
sql([25, 26], "OPS-15 AT-25/26/30", "AT-25 direct transfer");
sql([27, 28], "OPS-17 AT-27/28");
sql([29], "OPS-17 AT-26/29/38/39");
sql([30], "AT-30: both crew histories", "AT-30: 60 minus 10");
sql([31], "OPS-18 AT-31");
add([32], manual, "Director demo PASS: 10 projects");
sql([33], "OPS-18 AT-33 overdue, fault");
sql([34, 35, 36], "OPS-19 AT-34/35/36/38/39");
sql([37], "OPS-19 AT-37");
sql([38, 39], "OPS-17 AT-26/29/38/39", "OPS-17 duplicate surplus");
sql([40], "OPS-20 AT-02/40");
sql([41], "OPS-20 AT-41", "OPS-20 R04");
sql(
  [42],
  ...["TRANSIT", "REQUEST", "EXCEPTION"].map((k) => "OPS-22 AT-42 " + k),
);
add([43, 46], lc, "LC-14 0/0/0/0/220/10/770/100", "LC-15 AT-43 AT-46");
add([44], assurance, "AT-44 concurrent CREATE x4 + changed payload 409");
add([45], access, "AT-45: offline draft");
sql([47], "OPS-20 AT-02/47", "OPS-21 AT-09/47");
add([48], auth, "AT-48-DIR-ru-light-390");
for (const lang of ["ru", "ky"])
  for (const theme of ["light", "dark"]) {
    for (const width of [390, 1440]) {
      for (const role of ["DIR", "ENG", "BRG", "WH"])
        check(auth, ["AT-48", role, lang, theme, width].join("-") + " PASS");
      check(manual, ["OPS-01", lang, theme, width].join("-"));
    }
    for (const width of [390, 768, 1440])
      check(manual, ["OPS-22", lang, theme, width].join("-"));
  }
check(lc, "LC sessions DIR ENG BRG WH + independent central WH");
check("pnpm test:integration", "OPS-22 AT-43");
for (const prefix of [
  "Restore verified",
  "HTTPS CREATE ms",
  "HTTPS query ms",
  "SQL aggregate ms",
]) {
  const line = logs
    .get(assurance)
    .split("\n")
    .find((row) => row.startsWith(prefix + " "));
  assert.ok(line, prefix);
  const data = JSON.parse(line.slice(prefix.length));
  if (prefix === "Restore verified")
    assert.ok(
      data.tables > 0 && data.rows > 0 && data.privileges === 21 * data.tables,
    );
  else {
    const expected = {
      "HTTPS CREATE ms": 20,
      "HTTPS query ms": 60,
      "SQL aggregate ms": 500,
    };
    assert.ok(
      data.clients === 20 &&
        data.n === expected[prefix] &&
        data.p95 > 0 &&
        data.p95 <= data.max,
    );
  }
}
assert.equal(required.length, 48);
assert.deepEqual([...proof.keys()].sort(), required);
const matrix = read("docs/acceptance/TRACEABILITY.md").split("\n");
for (const id of required) {
  const rows = matrix.filter((line) => line.startsWith("| " + id + " |"));
  assert.equal(rows.length, 1, id);
  const spec = bus.find((line) => line.startsWith("| " + id + " |"));
  assert.ok(spec && rows[0].startsWith(spec), id + " drift");
  const [cmd, marker] = proof.get(id);
  assert.ok(
    rows[0].endsWith("| LOCAL_PASS | " + cmd + " | " + marker + " |"),
    id + " evidence mismatch",
  );
}
for (const [cmd, log] of logs)
  console.log(cmd, createHash("sha256").update(log).digest("hex"));
console.log(
  "48/48 AT, 32 role variants, 8 overview and 12 closure variants verified. Production approval excluded.",
);
