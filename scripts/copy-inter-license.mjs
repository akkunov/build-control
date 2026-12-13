import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const directory = process.argv[2];
if (!directory) throw new Error("Expected the license output directory");
await mkdir(directory, { recursive: true });
await copyFile(
  new URL("../packages/design-tokens/fonts/LICENSE.txt", import.meta.url),
  join(directory, "Inter-OFL-1.1.txt"),
);
