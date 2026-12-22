import { spawn, execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { promisify } from "node:util";

const docker = promisify(execFile);

// Windows QA only. Keep clamd inside the container and relay INSTREAM
// through a per-run named pipe without publishing a host port.
export async function startQaScanner({ manual = false } = {}) {
  // Only automated fixtures use the small CI signature set. Interactive
  // sessions can receive arbitrary photos and need the bundled database.
  const image = manual ? "clamav/clamav:1.4.4" : "clamav/clamav:1.4.4_base";
  const name = "bc-qa-" + randomUUID();
  const socket = "\\\\.\\pipe\\" + name;
  const server = createServer((client) => {
    const nc = spawn(
      "docker",
      ["exec", "-i", name, "nc", "127.0.0.1", "3310"],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    );
    client.on("error", () => client.destroy());
    nc.on("error", () => client.destroy());
    nc.stdin.on("error", () => client.destroy());
    client.once("close", () => nc.kill());
    client.pipe(nc.stdin);
    nc.stdout.pipe(client);
  });
  async function close() {
    if (server.listening) server.close();
    await docker("docker", ["rm", "-f", name], {
      windowsHide: true,
      timeout: 15000,
    }).catch(() => {});
  }
  try {
    await docker(
      "docker",
      [
        "run",
        manual ? "--pull=missing" : "--pull=never",
        "--no-healthcheck",
        "-d",
        "--rm",
        "--name",
        name,
        "--network",
        "none",
        "--entrypoint",
        "sh",
        image,
        "-ec",
        `
echo 'BuildControlQA:0:*:4255494c445f434f4e54524f4c5f5343414e5f54455354' > /var/lib/clamav/qa.ndb
printf 'TCPSocket 3310\\nTCPAddr 127.0.0.1\\nAlertExceedsMax yes\\nDatabaseDirectory /var/lib/clamav\\nUser clamav\\nForeground yes\\n' >/tmp/qa.conf
exec clamd --config-file=/tmp/qa.conf`,
      ],
      { windowsHide: true, timeout: 180000 },
    );
    await docker(
      "docker",
      [
        "exec",
        name,
        "sh",
        "-c",
        "until echo PING | nc -w 2 127.0.0.1 3310 | grep -q PONG; do sleep 1; done",
      ],
      { windowsHide: true, timeout: 90000 },
    );
    server.listen(socket);
    await once(server, "listening");
    console.log("QA ClamAV ready");
    return { socket, close };
  } catch (error) {
    await close();
    console.warn(
      "QA ClamAV unavailable; uploads remain quarantined.",
      error.code,
    );
  }
}
