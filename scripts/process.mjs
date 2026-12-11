import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout } from "node:timers/promises";

export async function run(command, args, { env = process.env, input } = {}) {
  const child = spawn(command, args, {
    env,
    stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"],
    windowsHide: true,
  });
  const closed = once(child, "close");
  if (child.stdin) {
    const written = once(child.stdin, "finish");
    child.stdin.end(input);
    await Promise.all([written, closed]);
  }
  const [code, signal] = await closed;
  if (code !== 0) throw new Error(`${command} exited with ${code ?? signal}`);
}

export async function runPnpm(args, options) {
  const executable = process.env.npm_execpath;
  if (!executable) throw new Error("Run this script through pnpm");
  const isJavaScript = /\.[cm]?js$/i.test(executable);
  return run(
    isJavaScript ? process.execPath : executable,
    isJavaScript ? [executable, ...args] : args,
    options,
  );
}

export async function freeLoopbackPort() {
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const { port } = listener.address();
  const closed = once(listener, "close");
  listener.close();
  await closed;
  return port;
}

export async function startServer(args, env, url, cwd) {
  const child = spawn(process.execPath, args, {
    env,
    cwd,
    stdio: "inherit",
    windowsHide: true,
  });
  const closed = new Promise((resolve) => {
    child.once("exit", resolve);
    child.once("error", resolve);
  });
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }

  try {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (child.exitCode !== null || child.signalCode !== null || !child.pid)
        break;
      const response = await fetch(url, {
        signal: AbortSignal.timeout(500),
      }).catch(() => null);
      if (response?.ok) return stop;
      await setTimeout(100);
    }
    throw new Error(`Server failed to start at ${url}`);
  } catch (error) {
    await stop();
    throw error;
  }
}
