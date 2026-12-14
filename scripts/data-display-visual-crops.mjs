// data-display-visual-crops.mjs
// Node ESM script – Playwright only external dependency.
// Generates PNG crops for ACTIVE variants defined in
// docs/reviews/DEV-02.3-figma-map.json using the original family image.

import { chromium } from "playwright";
import { promises as fs } from "fs";
import path from "path";

async function fileExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const mapPath = path.resolve("docs/reviews/DEV-02.3-figma-map.json");
  const mapRaw = await fs.readFile(mapPath, "utf8");
  const map = JSON.parse(mapRaw);
  const AUTH = "design/figma/raw/auth";
  const authComponents = JSON.parse(
    await fs.readFile(path.join(AUTH, "components.json"), "utf8"),
  );
  const authComponentSets = JSON.parse(
    await fs.readFile(path.join(AUTH, "component-sets.json"), "utf8"),
  );
  const authNodes = JSON.parse(
    await fs.readFile(path.join(AUTH, "nodes.json"), "utf8"),
  );
  const nodesById = new Map();
  for (const n of [...authComponents, ...authComponentSets, ...authNodes])
    nodesById.set(n.id, n);
  const variants = map.variants.filter((v) => v.status === "ACTIVE");
  const ids = new Set(variants.map((v) => v.id));
  if (ids.size !== 196 || variants.length !== 196)
    throw new Error(`expected 196 unique ACTIVE variants, got ${ids.size}`);
  for (const v of variants) {
    const n = nodesById.get(v.id);
    if (!n || n.parentId !== v.setId)
      throw new Error(`variant ${v.id} parent mismatch`);
    let cur = n;
    let steps = 0;
    while (cur && cur.parentId && steps < 3) {
      cur = nodesById.get(cur.parentId);
      steps++;
    }
    if (!cur || steps !== 3 || cur.id !== v.familyId)
      throw new Error(`variant ${v.id} chain malformed`);
    const fam = nodesById.get(v.familyId);
    if (!fam || !fam.absoluteBoundingBox)
      throw new Error(`family ${v.familyId} missing bbox`);
    const vb = n.absoluteBoundingBox;
    const fb = fam.absoluteBoundingBox;
    const inside =
      vb.x >= fb.x &&
      vb.y >= fb.y &&
      vb.x + vb.width <= fb.x + fb.width &&
      vb.y + vb.height <= fb.y + fb.height;
    if (!inside) throw new Error(`variant ${v.id} bbox outside family`);
  }

  const browser = await chromium.launch();
  const page = await browser.newPage();

  const boxes = {};
  const outCropDir = path.resolve(
    "docs/reviews/assets/DEV-02.3-visual/recovery-02/crops",
  );
  await fs.mkdir(outCropDir, { recursive: true });

  for (const variant of variants) {
    const { id, familyId } = variant;
    const familyNode = nodesById.get(familyId);
    const variantNode = nodesById.get(id);
    if (!familyNode || !variantNode) continue; // ancestry check failed

    const fb = familyNode.absoluteBoundingBox;
    const vb = variantNode.absoluteBoundingBox;
    if (!fb || !vb) continue;

    // Relative box of the variant inside its family image
    const rel = {
      x: vb.x - fb.x,
      y: vb.y - fb.y,
      width: vb.width,
      height: vb.height,
    };
    boxes[id] = rel;

    // Source PNG (family image). ':' replaced with '-'
    const srcImgPath = path.resolve(
      "docs/reviews/assets/DEV-02.3-visual/reference/assets",
      familyId.replace(/:/g, "-") + ".png",
    );
    const srcExists = await fileExists(srcImgPath);
    if (!srcExists) throw new Error(srcImgPath);

    const imgData = await fs.readFile(srcImgPath);
    const dataUrl = `data:image/png;base64,${imgData.toString("base64")}`;

    // Crop via canvas in the browser context
    const croppedBase64 = await page.evaluate(
      async ({ url, rel }) => {
        const img = new Image();
        img.src = url;
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = rej;
        });
        const canvas = document.createElement("canvas");
        canvas.width = rel.width;
        canvas.height = rel.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(
          img,
          rel.x,
          rel.y,
          rel.width,
          rel.height,
          0,
          0,
          rel.width,
          rel.height,
        );
        return canvas.toDataURL("image/png").split(",")[1];
      },
      { url: dataUrl, rel },
    );

    // Destination file – id with ':' replaced by '-'
    const outPath = path.join(outCropDir, id.replace(/:/g, "-") + ".png");
    if (await fileExists(outPath)) throw new Error(outPath);
    await fs.writeFile(outPath, Buffer.from(croppedBase64, "base64"));
  }

  // Write boxes dictionary
  const boxesPath = path.resolve(
    "docs/reviews/assets/DEV-02.3-visual/recovery-02/boxes.json",
  );
  await fs.writeFile(boxesPath, JSON.stringify(boxes, null, 2), { flag: "wx" });

  await browser.close();
}

main().catch((e) => {
  console.error("Error:", e);
  process.exit(1);
});
