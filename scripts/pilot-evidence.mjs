import assert from "node:assert/strict";
import { runPnpm } from "./process.mjs";
import {
  commands,
  nameFor,
  sha256,
  ids,
  readResults,
  verifiedLines,
  locate,
  checkMatrix,
} from "./pilot-checks.mjs";
import {
  readFileSync,
  writeFileSync,
  appendFileSync,
  readdirSync,
  openSync,
  closeSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { createHash } from "node:crypto";

const folder = process.argv[2];
assert.ok(folder, "Pass the local log directory");
const read = (path) => readFileSync(path, "utf8").replaceAll("\r", "");
// Bind all logs to application and test sources, independent of commit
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
    "docs/specifications/BUS-05.md",
    "docs/acceptance/TRACEABILITY.md",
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
const resultsFile = join(folder, "results.txt");
const mode = process.argv[3];
if (mode === "--stamp") {
  assert.equal(
    readdirSync(folder).some((f) => /\.(?:log|txt|sha256|json)$/.test(f)),
    false,
    "Use a fresh run directory",
  );
  writeFileSync(stamp, digest + "\n", { flag: "wx" });
  console.log("Source snapshot", digest);
  process.exit(0);
}
assert.equal(read(stamp).trim(), digest, "Source changed since snapshot");
console.log("Source snapshot", digest);
if (mode === "--run") {
  const command = commands.get(process.argv[4]);
  assert.ok(command, "Select one of: " + [...commands.keys()].join(", "));
  const name = nameFor(command);
  const path = join(folder, name + ".log");
  const fd = openSync(path, "wx");
  console.log(command, "→", path);
  try {
    await runPnpm(command.split(" ").slice(1), { output: fd });
  } finally {
    closeSync(fd);
  }
  // A non-zero exit throws above. Keep its log for diagnosis without issuing
  // a success record. Never replace a previous attempt in the same folder.
  appendFileSync(
    resultsFile,
    [name, 0, digest, sha256(readFileSync(path))].join(" ") + "\n",
  );
  process.exit(0);
}
assert.equal(mode, undefined, "Unknown pilot evidence option");
const hashes = readResults(read(resultsFile), digest);
const proof = new Map();
const logs = new Map();
for (const command of commands.values()) {
  const name = nameFor(command);
  logs.set(
    command,
    verifiedLines(
      readFileSync(join(folder, name + ".log")),
      hashes.get(name),
      name,
    ),
  );
}
function check(command, ...markers) {
  return markers.map((marker) => ({
    command,
    marker,
    line: locate(logs.get(command), marker, command),
  }));
}
function add(numbers, command, ...markers) {
  const matches = check(command, ...markers);
  for (const n of numbers) {
    const id = ids[n - 1];
    assert.ok(id && !proof.has(id), id);
    proof.set(id, { command, markers, matches: [...matches] });
  }
}
function extra(numbers, command, ...markers) {
  const matches = check(command, ...markers);
  for (const n of numbers) proof.get(ids[n - 1]).matches.push(...matches);
}
const sql = (ids, ...markers) => add(ids, "pnpm test:integration", ...markers);
const access = "pnpm run test:access:e2e",
  lc = "pnpm run test:lifecycle",
  manual = "pnpm run test:auth:manual",
  auth = "pnpm run test:auth:e2e",
  assurance = "pnpm run test:assurance";
add([1], access, "DIR-02/03 HTTPS", "DIR-15 HTTPS");
sql([2], "RBAC tenant, scope", "OPS-20 AT-02/47");
sql(
  [3],
  "OPS-03: concurrent 60 + 60 / 100",
  "OPS-02/06: critical hold, verified closure and independent plan revision",
);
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
add(
  [32],
  manual,
  "OPS-18 AT-32 HTTPS full acceptance 5/5, tool remains with borrower",
);
sql(
  [33],
  "OPS-18 AT-33 overdue, fault, quarantine, repair, inspection, rollback, restoration and independent write-off",
);
sql([34, 35, 36], "OPS-19 AT-34/35/36/38/39");
sql([37], "OPS-19 AT-37");
sql([38, 39], "OPS-17 AT-26/29/38/39", "OPS-17 duplicate surplus");
sql([40], "OPS-20 AT-02/40");
sql(
  [41],
  "OPS-20 AT-41 totals separated by material and unit",
  "OPS-20 R04 verified and unposted quantities, zero allowance",
);
sql(
  [42],
  ...["TRANSIT", "REQUEST", "EXCEPTION"].map((k) => "OPS-22 AT-42 " + k),
);
add([43, 46], lc, "LC-14 0/0/0/0/220/10/770/100", "LC-15 AT-43 AT-46");
add([44], assurance, "AT-44 concurrent CREATE x4 + changed payload 409");
add(
  [45],
  access,
  "AT-45: offline draft, conflict, confirmed retry, foreman review and attachment",
);
sql([47], "OPS-20 AT-02/47", "OPS-21 AT-09/47");
add([48], auth, "AT-48-DIR-ru-light-390");
const unit = commands.get("unit"),
  db = commands.get("integration");
extra([3], unit, "AT-03 only the newly approved revision permits expansion");
extra([6], db, "AT-06 zero work accepted, consumed 38 unchanged");
extra(
  [12],
  db,
  "ROLE-INVENTORY-15 physical 1000 includes 300 reserved, 700 free",
);
extra([13], db, "AT-13 partial reserve 700 of 900, shortage 200");
extra(
  [14],
  db,
  "OPS-12 AT-14/15/16/17 LC-F01",
  "AT-14 dispatch before expiry, release after expiry, transit 150",
);
extra([15], lc, "LC-05 700/280/20/0/0/0/0/0");
extra(
  [15, 16],
  db,
  "AT-15/16 received 280 of 300 once, excess 21 blocked, transit 20",
);
extra([17], db, "AT-17 cancellation preserves transit 150 and 20");
extra([19], db, "OPS-14 AT-06/19/20/21/22/23/24");
extra(
  [19, 20],
  db,
  "AT-19/20 allocated expense 5 of 10, free 137, replay unchanged",
);
extra([21], db, "AT-21 two posted, one VERSION_CONFLICT, replay unchanged");
extra([23], db, "AT-23 excess 18, consumed 38 before and after decision");
extra([24], db, "AT-24 disputed 999, no posting or stock change");
extra(
  [26],
  db,
  "OPS-17 AT-26/29/38/39",
  "ROLE-QUARANTINE-13 grouped return 5 = 2 released + 3 blocked",
);
extra(
  [30],
  unit,
  "AT-30 retains accepted and pending work and requires material clearance",
  "AT-30: handover requires a version, reconciliation, document and reason",
);
extra([30], db, "OPS-07/13 storage: tenant, scope, custody race");
extra([32], manual, "Director demo PASS: 10 projects");
extra([34, 40], db, "Inventory AT-12/22/34/40/44");
extra([38, 39], db, "OPS-19 AT-34/35/36/38/39");
extra(
  [41],
  unit,
  "AT-41 zero plan has no percentage and quantities cannot cross scopes or units",
  "AT-41: missing, zero and heterogeneous plans have no common percentage",
  "AT-41: exact volume ratio, no rounding up to completion",
);
extra(
  [41],
  access,
  "AT-41 HTTPS: assignment, start and obstacle leave progress at zero",
);
extra(
  [43, 46],
  lc,
  "LC sessions DIR ENG BRG WH + independent central WH",
  "LC-01 PASS",
  "LC-02 1000/0/0/0/0/0/0/0",
  "LC-03 PASS",
  "LC-04 1000/0/0/0/0/0/0/0",
  "LC-05 700/280/20/0/0/0/0/0",
  "LC-06 PASS",
  "LC-07 700/80/20/0/200/0/0/80",
  "LC-08 700/60/20/0/220/0/0/100",
  "LC-09 730/30/20/0/220/0/0/100",
  "LC-10/11 PASS",
  "LC-12 PASS",
  "LC-10–13 730/35/0/5/220/10/0/100",
);
extra(
  [43],
  db,
  "OPS-22 AT-43 100 accepted, 770 central + 220 consumed + 10 disposed, tool 1, LC-F02 recount",
);
extra(
  [45],
  lc,
  "OPS-22 offline draft, stale decision 409 and repeated submission blocked",
);
extra(
  [45],
  unit,
  "AT-45: isolate tab drafts on tenant and identity changes and clear on logout",
);
extra([47], db, "OPS-20 three failures and expiry");
for (const role of ["DIR", "ENG", "BRG", "WH"]) {
  extra(
    [45, 48],
    auth,
    "Cabinet reconnect " +
      role +
      " 16 offline/online cycles, RU/KY, both themes, 320/390/768/1440, axe",
    "Cabinet interruptions " +
      role +
      " late response, reset, bounded 502, manual retry, actor, tenant, 401/403",
    "Cabinet account " +
      role +
      " reset, 504, repeated offline, changed principal",
    "Cabinet integrity " + role + " no writes or unexpected console errors",
  );
}
for (const lang of ["ru", "ky"])
  for (const theme of ["light", "dark"]) {
    for (const width of [390, 1440]) {
      for (const role of ["DIR", "ENG", "BRG", "WH"]) {
        const variant = ["AT-48", role, lang, theme, width].join("-");
        if (variant !== "AT-48-DIR-ru-light-390") extra([48], auth, variant);
      }
      extra([48], manual, ["OPS-01", lang, theme, width].join("-"));
    }
    for (const width of [390, 768, 1440])
      extra([48], manual, ["OPS-22", lang, theme, width].join("-"));
  }
const metrics = {};
for (const prefix of [
  "Restore verified",
  "HTTPS CREATE ms",
  "HTTPS query ms",
  "SQL aggregate ms",
]) {
  const matching = logs
    .get(assurance)
    .filter((row) => row.startsWith(prefix + " "));
  assert.equal(matching.length, 1, prefix);
  const [line] = matching;
  const data = JSON.parse(line.slice(prefix.length));
  metrics[prefix] = data;
  if (prefix === "Restore verified")
    assert.ok(
      Number.isSafeInteger(data.tables) &&
        data.tables > 0 &&
        Number.isSafeInteger(data.rows) &&
        data.rows > 0 &&
        data.dumpMs > 0 &&
        data.restoreAndVerifyMs > 0 &&
        data.privileges === 21 * data.tables,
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
        [data.p50, data.p95, data.p99, data.max, data.perSecond].every(
          Number.isFinite,
        ) &&
        data.perSecond > 0 &&
        data.p50 >= 0 &&
        data.p95 > 0 &&
        data.p50 <= data.p95 &&
        data.p95 <= data.p99 &&
        data.p99 <= data.max,
    );
  }
}
const criteria = checkMatrix(
  read("docs/specifications/BUS-05.md"),
  read("docs/acceptance/TRACEABILITY.md"),
  JSON.parse(read("docs/tasks/registry.json")).tasks,
  proof,
);
const suites = [...commands].map(([suite, command]) => {
  const name = nameFor(command);
  console.log(command, hashes.get(name));
  return { suite, command, log: name + ".log", sha256: hashes.get(name) };
});
const rows = ids.map((id, i) => {
  const [, , scenario, expected] = criteria[i]
    .split("|")
    .map((part) => part.trim());
  const { matches } = proof.get(id);
  return { id, scenario, expected, status: "LOCAL_PASS", matches };
});
writeFileSync(
  join(folder, "pilot-evidence.json"),
  JSON.stringify({ source: digest, suites, metrics, rows }, null, 2) + "\n",
);
const table = [
  "# Локальная проверка AT-01–48",
  "",
  "Снимок исходников SHA-256 `" +
    digest +
    "`. В каждой строке указаны журналы и номера подтверждающих строк. Решение о запуске пилота остаётся за владельцем.",
  "",
  "| Сценарий | Проверка | Ожидание BUS-05 | Результат | Журналы и строки |",
  "| --- | --- | --- | --- | --- |",
];
for (const row of rows) {
  const links = [];
  for (const { command, suite, log } of suites) {
    const lines = row.matches
      .filter((m) => m.command === command)
      .map((m) => m.line)
      .sort((a, b) => a - b);
    if (lines.length)
      links.push("[" + suite + "](" + log + ") " + lines.join(", "));
  }
  table.push(
    "| " +
      [row.id, row.scenario, row.expected, row.status, links.join("<br>")].join(
        " | ",
      ) +
      " |",
  );
}
writeFileSync(join(folder, "AT-01-48.md"), table.join("\n") + "\n");
console.log(
  "48/48 AT, 32 role variants, 64 reconnect cycles, 8 overview and 12 closure variants verified. Production approval excluded.",
);
