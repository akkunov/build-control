import test from "node:test";
import assert from "node:assert/strict";
import { findOpenSSL } from "./qa-openssl.mjs";
const missing = () => {
  throw Object.assign(new Error("missing"), { code: "ENOENT" });
};
test("Windows finds Git OpenSSL when PATH lacks it", async () => {
  const git = "C:\\Program Files\\Git\\usr\\bin\\openssl.exe";
  const calls = [];
  assert.equal(
    await findOpenSSL(
      { ProgramFiles: "C:\\Program Files" },
      "win32",
      (command, args) => {
        calls.push(command);
        assert.deepEqual(args, ["version"]);
        if (command !== git) missing();
      },
    ),
    git,
  );
  assert.deepEqual(calls, ["openssl", git]);
});
test("explicit path is respected even when broken", async () => {
  const calls = [];
  await assert.rejects(
    findOpenSSL(
      { BC_QA_OPENSSL: "X:\\missing.exe", ProgramFiles: "C:\\Program Files" },
      "win32",
      (command) => {
        calls.push(command);
        missing();
      },
    ),
    /BC_QA_OPENSSL/,
  );
  assert.deepEqual(calls, ["X:\\missing.exe"]);
});
test("PATH takes priority without override", async () => {
  assert.equal(
    await findOpenSSL({ ProgramFiles: "C:\\Program Files" }, "win32", () => {}),
    "openssl",
  );
});
