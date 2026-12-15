import fs from "node:fs/promises";
import { chromium } from "playwright";
async function compare({ reference, actual }) {
  const load = async (url) => {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const canvas = new OffscreenCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height);
    return { width: img.width, height: img.height, data: data.data };
  };
  const ref = await load(reference),
    act = await load(actual);
  const overlapW = Math.min(ref.width, act.width),
    overlapH = Math.min(ref.height, act.height),
    overlapPixels = overlapW * overlapH;
  let differentPixels = 0;
  for (let y = 0; y < overlapH; y++) {
    const rowOffsetRef = y * ref.width * 4,
      rowOffsetAct = y * act.width * 4;
    for (let x = 0; x < overlapW; x++) {
      const iRef = rowOffsetRef + x * 4,
        iAct = rowOffsetAct + x * 4;
      if (
        ref.data[iRef] !== act.data[iAct] ||
        ref.data[iRef + 1] !== act.data[iAct + 1] ||
        ref.data[iRef + 2] !== act.data[iAct + 2] ||
        ref.data[iRef + 3] !== act.data[iAct + 3]
      )
        differentPixels++;
    }
  }
  const areaRef = ref.width * ref.height,
    areaAct = act.width * act.height;
  const outsidePixels = areaRef + areaAct - 2 * overlapPixels;
  return {
    referenceSize: [ref.width, ref.height],
    actualSize: [act.width, act.height],
    overlapPixels,
    differentPixels,
    outsidePixels,
    exact: outsidePixels === 0 && differentPixels === 0,
  };
}
const base = "docs/reviews/assets/DEV-02.3-visual/recovery-02";
const language = process.argv[2] === "ky" ? "ky" : "ru";
const dir = language === "ky" ? `${base}/ky` : base;
async function loadJson(file) {
  return JSON.parse(await fs.readFile(file, "utf8"));
}
function collectFromGeometry(id, geomMap, nodeMap) {
  const node = geomMap[id];
  let texts = [];
  if (node.type === "TEXT") {
    const auth = nodeMap.get(id);
    const fill = auth.fills?.[0]?.color;
    const fillStr = fill
      ? `rgba(${Math.round(fill.r * 255)},${Math.round(fill.g * 255)},${Math.round(fill.b * 255)},${fill.a ?? 1})`
      : null;
    texts.push({
      text: auth.characters,
      fill: fillStr,
      font: auth.fontName?.family,
      weight: auth.fontName?.variationSettings?.wght,
      size: auth.fontSize,
      lineHeight: auth.lineHeight?.value,
    });
  }
  for (const child of node.children ?? [])
    texts = texts.concat(collectFromGeometry(child, geomMap, nodeMap));
  return texts;
}
function normaliseTexts(arr) {
  return arr
    .map((t) => t.text?.trim().replace(/\s+/g, " ") ?? "")
    .filter(Boolean)
    .join(" ");
}
const [captures, boxes, figmaMapRaw, nodesRaw] = await Promise.all([
  loadJson(`${dir}/captures.json`),
  loadJson(`${base}/boxes.json`),
  loadJson("docs/reviews/DEV-02.3-figma-map.json"),
  loadJson("design/figma/raw/auth/nodes.json"),
]);
const nodeMap = new Map(nodesRaw.map((n) => [n.id, n]));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const measurements = [];
  for (const v of captures) {
    const { id } = v;
    const expectedTexts = collectFromGeometry(
      id,
      figmaMapRaw.geometry,
      nodeMap,
    );
    const expectedBox = boxes[id];
    const refPath = `${language === "ky" ? "../" : ""}crops/${id.replace(":", "-")}.png`;
    const expected = { path: refPath, box: expectedBox, texts: expectedTexts };
    if (!v.actual) {
      measurements.push({ ...v, expected, visualStatus: "NOT_RUN" });
      continue;
    }
    const textMatch =
      normaliseTexts(expectedTexts) === normaliseTexts(v.actual.texts);
    const delta = {
      width: v.actual.box.width - expectedBox.width,
      height: v.actual.box.height - expectedBox.height,
    };
    const [refBuf, actBuf] = await Promise.all([
      fs.readFile(`${dir}/${refPath}`),
      fs.readFile(`${dir}/${v.actual.path}`),
    ]);
    const pixels = await page.evaluate(compare, {
      reference: `data:image/png;base64,${refBuf.toString("base64")}`,
      actual: `data:image/png;base64,${actBuf.toString("base64")}`,
    });
    const visualStatus = !textMatch
      ? "BLOCKED_CONTENT"
      : pixels.exact
        ? "EXACT"
        : "DIFF";
    measurements.push({
      ...v,
      expected,
      delta,
      pixels,
      textMatch,
      visualStatus,
    });
  }
  await fs.writeFile(
    `${dir}/measurements.json`,
    JSON.stringify(measurements, null, 2),
    { flag: "wx" },
  );
} finally {
  await browser.close();
}
