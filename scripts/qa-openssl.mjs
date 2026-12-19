import { win32 } from "node:path";
import { run } from "./process.mjs";

export async function findOpenSSL(
  env = process.env,
  platform = process.platform,
  execute = run,
) {
  const explicit = env.BC_QA_OPENSSL?.trim();
  const candidates = explicit ? [explicit] : ["openssl"];
  if (!explicit && platform === "win32") {
    for (const root of [
      env.ProgramW6432,
      env.ProgramFiles,
      env["ProgramFiles(x86)"],
    ]) {
      if (root && win32.isAbsolute(root))
        candidates.push(win32.join(root, "Git", "usr", "bin", "openssl.exe"));
    }
  }
  for (const command of new Set(candidates)) {
    try {
      await execute(command, ["version"], { env });
      return command;
    } catch (error) {
      if (error.code !== "ENOENT")
        throw new Error(
          "QA HTTPS: OpenSSL version check failed. Check BC_QA_OPENSSL and executable permissions.",
          { cause: error },
        );
    }
  }
  throw new Error(
    "QA HTTPS: OpenSSL not found. Set BC_QA_OPENSSL to the full path of openssl.exe (Git for Windows: C:\\Program Files\\Git\\usr\\bin\\openssl.exe).",
  );
}
