import assert from "node:assert/strict";
import test from "node:test";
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

const source = sha256("snapshot");
const text = "LC-01 PASS\r\n";
const hash = sha256(text);
const records = Array.from(commands.values(), (command) =>
  [nameFor(command), 0, source, hash].join(" "),
);
const parse = (rows) => readResults(rows.join("\n"), source);

test("pilot requires every suite exactly once from the same snapshot", () => {
  assert.equal(parse(records).size, 7);
  assert.throws(() => parse(records.slice(1)), /Missing/);
  assert.throws(() => parse([...records, records[0]]), /Duplicate/);
  assert.throws(() => parse(["other 0", ...records]), /unknown/);
  assert.throws(
    () => parse([records[0].replace(" 0 ", " 1 "), ...records]),
    /failed/,
  );
  assert.throws(
    () => readResults(records.join("\n"), sha256("stale")),
    /source mismatch/,
  );
});

test("pilot rejects changed bytes and incomplete test runs", () => {
  assert.equal(verifiedLines(Buffer.from(text), hash, "lc")[0], "LC-01 PASS");
  assert.throws(
    () => verifiedLines(Buffer.from(text.replace("\r", "")), hash, "lc"),
    /changed/,
  );
  for (const failure of [
    "ℹ fail 1",
    "ℹ skipped 1",
    "ℹ todo 1",
    "ℹ cancelled 2",
    "not ok 1",
    "✖ error",
    "LC-02 FAIL",
    "LC-02 NOT PASS",
    "ok 1 # SKIP",
  ]) {
    const bytes = Buffer.from(text + failure);
    assert.throws(() => verifiedLines(bytes, sha256(bytes), "lc"));
  }
});

test("pilot matches a successful assertion on its own line and at the right scope", () => {
  const command = commands.get("auth:manual");
  const tool =
    "OPS-18 AT-32 HTTPS full acceptance 5/5, tool remains with borrower";
  const demo = "Director demo PASS: 10 projects";
  assert.equal(locate([demo, tool + " PASS"], tool, command), 2);
  for (const row of [
    demo,
    tool + " BYPASS",
    tool + " NOT_PASS",
    "debug " + tool + " PASS",
    tool + "x PASS",
    tool,
  ])
    assert.throws(() => locate([row, "PASS"], tool, command), /missing/);
  assert.throws(() =>
    locate(["AT-48-DIR-ru-light-3900 PASS"], "AT-48-DIR-ru-light-390", command),
  );
  assert.throws(() =>
    locate(["AT-41 zero PASS"], "AT-41 zero", commands.get("unit")),
  );
  assert.equal(
    locate(["✔ AT-41 zero (1.2ms)"], "AT-41 zero", commands.get("unit")),
    1,
  );
});

test("pilot detects missing, duplicate, extra or altered acceptance criteria", () => {
  const tasks = ["DEV-12.4", "ROLE-PILOT-21"].map((id) => ({
    id,
    acceptance: ids,
  }));
  const proof = new Map(
    ids.map((id) => [id, { command: "test", markers: ["proof"] }]),
  );
  const bus = ids
    .map((id) => "| " + id + " | requirement | expected |")
    .join("\n");
  const matrix = bus
    .split("\n")
    .map((row) => row + " task | LOCAL_PASS | test | proof |")
    .join("\n");
  const validate = (table) => checkMatrix(bus, table, tasks, proof);
  assert.equal(validate(matrix).length, 48);
  for (const table of [
    matrix.split("\n").slice(1).join("\n"),
    matrix.replace("AT-02", "AT-01"),
    matrix + "\n| AT-49 |",
    matrix.replace("expected", "different"),
    matrix.replace("proof", "other"),
  ])
    assert.throws(() => validate(table));
  assert.throws(() => checkMatrix(bus, matrix, [...tasks, tasks[1]], proof));
  proof.delete("AT-32");
  assert.throws(() => validate(matrix));
});
