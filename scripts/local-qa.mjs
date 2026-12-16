import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const directory = mkdtempSync(join(tmpdir(), "BC-DEV-03.2-"));
const windows = process.platform === "win32";
const run = (command, args, env = process.env) =>
  spawnSync(command, args, {
    cwd: root,
    env,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
const pnpm = (args, env) =>
  windows
    ? run("cmd.exe", ["/d", "/c", "pnpm", ...args], env)
    : run("pnpm", args, env);
const git = (args) => run("git", args);
const head = git(["rev-parse", "HEAD"]);
const status = git(["status", "--porcelain", "--untracked-files=no"]);
const version = pnpm(["--version"]);
const report = {
  task: "DEV-03.2",
  startedAt: new Date().toISOString(),
  sha: head.stdout?.trim(),
  trackedChanges: status.stdout?.trim(),
  node: process.version,
  pnpm: version.stdout?.trim(),
  platform: process.platform,
  steps: [],
};
const env = {
  ...process.env,
  BC_SHELL_EVIDENCE: join(directory, "shell"),
  BC_SOURCE_SHA: report.sha,
  GITHUB_SHA: report.sha,
  NEXT_TELEMETRY_DISABLED: "1",
};

function step(name, args) {
  console.log("Running", name);
  const result = pnpm(args, env);
  const log = (result.stdout ?? "") + (result.stderr ?? "");
  const file = name + ".log";
  writeFileSync(join(directory, file), log);
  const entry = {
    name,
    exitCode: result.status,
    error: result.error?.message,
    signal: result.signal,
    log: file,
    sha256: createHash("sha256").update(log).digest("hex"),
  };
  report.steps.push(entry);
  console.log(name, result.status === 0 ? "PASS" : "FAIL");
  return result.status === 0;
}

try {
  const packagePath = join(root, "package.json");
  const expected = JSON.parse(readFileSync(packagePath, "utf8"));
  if (
    head.status !== 0 ||
    status.status !== 0 ||
    report.trackedChanges ||
    process.version !== "v" + expected.engines.node ||
    version.status !== 0 ||
    report.pnpm !== expected.engines.pnpm
  ) {
    throw new Error("Clean tracked checkout and exact Node/pnpm required.");
  }
  const navigationTest = "scripts/shell-navigation.test.mjs";
  const checks = [
    ["format", ["format:check"]],
    ["lint", ["lint"]],
    ["navigation", ["exec", "node", "--test", navigationTest]],
    ["i18n", ["test:i18n"]],
    ["web-typecheck", ["--filter", "@build-control/web", "typecheck"]],
    ["web-build", ["--filter", "@build-control/web", "build"]],
    ["shell-browser", ["test:shell:browser"]],
  ];
  for (const [name, args] of checks) {
    if (!step(name, args)) throw new Error(name + " failed.");
  }
  const after = git(["rev-parse", "HEAD"]);
  const afterStatus = git(["status", "--porcelain", "--untracked-files=no"]);
  if (
    after.status !== 0 ||
    after.stdout.trim() !== report.sha ||
    afterStatus.status !== 0 ||
    afterStatus.stdout.trim()
  ) {
    throw new Error("Checkout changed during QA.");
  }
  report.result = "PASS";
} catch (error) {
  report.result = "FAIL";
  report.error = String(error);
  process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  const reportPath = join(directory, "report.json");
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log("Evidence:", directory);
  console.log(report.result);
}
