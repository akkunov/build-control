import { spawn } from "node:child_process";
import { once } from "node:events";
import { createConnection, createServer } from "node:net";
import { setTimeout } from "node:timers/promises";

export async function run(
  command,
  args,
  { env = process.env, input, output = "inherit" } = {},
) {
  const child = spawn(command, args, {
    env,
    stdio: [input === undefined ? "inherit" : "pipe", output, output],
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

// Do not spend HTTP probes while Node is still loading the application.
async function waitForListener(child, url) {
  const { hostname, port } = new URL(url);
  const deadline = performance.now() + 120_000;
  let delay = 50;
  while (child.exitCode === null && child.signalCode === null && child.pid) {
    const socket = createConnection({ host: hostname, port: Number(port) });
    try {
      await once(socket, "connect", { signal: AbortSignal.timeout(1000) });
      return;
    } catch (error) {
      if (error.code !== "ECONNREFUSED") throw error;
      if (performance.now() >= deadline)
        throw new Error(`No TCP listener at ${hostname}:${port} after 120s`);
    } finally {
      socket.destroy();
    }
    await setTimeout(delay);
    delay = Math.min(delay * 2, 500);
  }
  throw new Error(
    `Server exited before listening at ${url}: ${child.exitCode ?? child.signalCode}`,
  );
}

export async function startServer(args, env, url, cwd) {
  const started = performance.now();
  let last;
  const elapsed = () => Math.round(performance.now() - started);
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
    await waitForListener(child, url);
    console.log("TCP listening", args[0], elapsed(), "ms");
    // Cold Next.js startup on Windows can exceed ten seconds under load.
    const attempts = process.platform === "win32" ? 300 : 100;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (child.exitCode !== null || child.signalCode !== null || !child.pid)
        break;
      const response = await fetch(url, {
        signal: AbortSignal.timeout(500),
      }).catch((error) => {
        last = error.cause?.code ?? error.name;
        return null;
      });
      if (response) {
        last = response.status;
        await response.body?.cancel();
      }
      if (response?.ok) {
        console.log(
          "Server ready",
          args[0],
          elapsed(),
          "ms",
          attempt,
          "previous probes",
        );
        return stop;
      }
      await setTimeout(100);
    }
    throw new Error(
      `Server failed to start at ${url} after ${elapsed()}ms, last probe ${last}, exit ${child.exitCode}, signal ${child.signalCode}`,
    );
  } catch (error) {
    await stop();
    throw error;
  }
}
