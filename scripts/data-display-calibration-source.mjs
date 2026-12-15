import fs from "node:fs/promises";
import path from "node:path";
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
const loading = variants.filter(({ family }) => family === "Loading");
if (loading.length !== 8 || new Set(loading.map(({ id }) => id)).size !== 8)
  throw new Error(
    `expected 8 unique ACTIVE Loading variants, got ${loading.length}`,
  );
const dataTableLoading = variants.filter(
  ({ family, state }) => family === "Data Table" && state === "Loading",
);
if (
  dataTableLoading.length !== 4 ||
  new Set(dataTableLoading.map(({ id }) => id)).size !== 4
)
  throw new Error(
    `expected 4 unique ACTIVE Data Table Loading variants, got ${dataTableLoading.length}`,
  );
export const loadingVariants = [...loading, ...dataTableLoading];
const empty = variants.filter(({ family }) => family === "Empty State");
const error = variants.filter(({ family }) => family === "Error State");
const tableFeedback = variants.filter(
  ({ family, state }) =>
    family === "Data Table" && (state === "Empty" || state === "Error"),
);
export const feedbackVariants = [
  ...empty,
  ...error,
  ...tableFeedback,
  ...loadingVariants,
];
if (
  empty.length !== 8 ||
  error.length !== 16 ||
  tableFeedback.length !== 8 ||
  feedbackVariants.length !== 44 ||
  new Set(feedbackVariants.map(({ id }) => id)).size !== 44
)
  throw new Error("expected 32 Empty/Error and 12 Loading ACTIVE variants");
const cardFamilies = new Map([
  ["KPI Card", 12],
  ["Project Card", 12],
  ["Brigade Card", 8],
  ["Material Card", 12],
]);
export const cardVariants = variants.filter(({ family }) =>
  cardFamilies.has(family),
);
if (
  cardVariants.length !== 44 ||
  new Set(cardVariants.map(({ id }) => id)).size !== 44 ||
  [...cardFamilies].some(
    ([family, count]) =>
      cardVariants.filter((variant) => variant.family === family).length !==
      count,
  )
)
  throw new Error("expected 44 unique ACTIVE Card variants");
export const tableVariants = variants.filter(
  ({ family }) => family === "Table Cell" || family === "Table Row",
);
if (
  tableVariants.length !== 40 ||
  new Set(tableVariants.map(({ id }) => id)).size !== 40 ||
  tableVariants.filter(({ family }) => family === "Table Cell").length !== 16
)
  throw new Error("expected 16 Table Cell and 24 Table Row ACTIVE variants");
export const mobileRecordVariants = variants.filter(
  ({ family }) => family === "Mobile Record",
);
if (
  mobileRecordVariants.length !== 8 ||
  new Set(mobileRecordVariants.map(({ id }) => id)).size !== 8 ||
  mobileRecordVariants.filter(({ state }) => state === "Work").length !== 4 ||
  mobileRecordVariants.filter(({ state }) => state === "Material").length !== 4
)
  throw new Error(
    "expected 4 Work and 4 Material Mobile Record ACTIVE variants",
  );
const dataTableReadyStates = ["Works", "Materials"];
export const dataTableReadyVariants = variants.filter(
  ({ family, state }) =>
    family === "Data Table" && dataTableReadyStates.includes(state),
);
const dataTableReadyCells = dataTableReadyVariants.map(
  ({ state, density, theme }) => `${state}/${density}/${theme}`,
);
const dataTableReadyExpected = dataTableReadyStates.flatMap((state) =>
  ["desktop", "mobile"].flatMap((density) =>
    ["light", "dark"].map((theme) => `${state}/${density}/${theme}`),
  ),
);
if (
  dataTableReadyVariants.length !== 8 ||
  new Set(dataTableReadyVariants.map(({ id }) => id)).size !== 8 ||
  dataTableReadyCells.length !== dataTableReadyExpected.length ||
  new Set(dataTableReadyCells).size !== dataTableReadyCells.length ||
  dataTableReadyExpected.some((cell) => !dataTableReadyCells.includes(cell))
)
  throw new Error(
    "expected one ACTIVE Data Table Works/Materials variant per state, density and theme",
  );
const badgeProgressStates = {
  "Work Badge": [
    "Not started",
    "In progress",
    "In review",
    "Approved",
    "Rejected",
  ],
  "Progress Bar": ["0", "25", "50", "75", "100"],
};
export const badgeProgressVariants = variants.filter(
  ({ family }) => family === "Work Badge" || family === "Progress Bar",
);
const badgeProgressCells = badgeProgressVariants.map(
  ({ family, state, density, theme }) =>
    `${family}/${state}/${density}/${theme}`,
);
const badgeProgressExpected = Object.entries(badgeProgressStates).flatMap(
  ([family, states]) =>
    states.flatMap((state) =>
      ["desktop", "mobile"].flatMap((density) =>
        ["light", "dark"].map(
          (theme) => `${family}/${state}/${density}/${theme}`,
        ),
      ),
    ),
);
const badgeProgressBars = badgeProgressVariants.filter(
  ({ family }) => family === "Progress Bar",
);
if (
  badgeProgressVariants.length !== 40 ||
  new Set(badgeProgressVariants.map(({ id }) => id)).size !== 40 ||
  badgeProgressCells.length !== badgeProgressExpected.length ||
  new Set(badgeProgressCells).size !== badgeProgressCells.length ||
  badgeProgressExpected.some((cell) => !badgeProgressCells.includes(cell)) ||
  badgeProgressBars.some(({ state, props }) => Number(state) !== props.value)
)
  throw new Error(
    "expected one ACTIVE Work Badge/Progress Bar variant per state, density and theme",
  );
const paginationPages = new Map([
  ["First", 1],
  ["Middle", 6],
  ["Last", 12],
]);
export const paginationVariants = variants.filter(
  ({ family }) => family === "Pagination",
);
const paginationCells = paginationVariants.map(
  ({ state, density, theme }) => `${state}/${density}/${theme}`,
);
const paginationExpected = [...paginationPages.keys()].flatMap((state) =>
  ["desktop", "mobile"].flatMap((density) =>
    ["light", "dark"].map((theme) => `${state}/${density}/${theme}`),
  ),
);
if (
  paginationVariants.length !== 12 ||
  new Set(paginationVariants.map(({ id }) => id)).size !== 12 ||
  new Set(paginationCells).size !== 12 ||
  paginationExpected.some((cell) => !paginationCells.includes(cell)) ||
  paginationVariants.some(
    ({ state, density, props }) =>
      props.page !== paginationPages.get(state) ||
      props.density !== density ||
      props.pageSize !== 10 ||
      props.totalItems !== 120,
  )
)
  throw new Error(
    "expected 12 ACTIVE Pagination variants with valid page props",
  );
export function source({ id }) {
  const root = nodesById.get(id);
  const parent = nodesById.get(root.parentId);
  const solidRgb = (n) => {
    const solid = n.fills?.find(
      (f) =>
        f.type === "SOLID" && f.visible !== false && (f.opacity ?? 1) === 1,
    );
    return solid
      ? `rgb(${Math.round(solid.color.r * 255)},${Math.round(solid.color.g * 255)},${Math.round(solid.color.b * 255)})`
      : null;
  };
  let background = null;
  let cur = parent;
  while (cur) {
    background = solidRgb(cur);
    if (background) break;
    cur = nodesById.get(cur.parentId);
  }
  const rootBox = root.absoluteBoundingBox;
  const layers = [];
  (function dfs(currentId) {
    const geo = map.geometry[currentId];
    const node = nodesById.get(currentId);
    const { absoluteBoundingBox: b, name, type } = node;
    layers.push({
      id: currentId,
      name,
      type,
      x: b.x - rootBox.x,
      y: b.y - rootBox.y,
      width: b.width,
      height: b.height,
      gap: node.itemSpacing,
      radius: node.cornerRadius,
      padding: [
        node.paddingTop,
        node.paddingRight,
        node.paddingBottom,
        node.paddingLeft,
      ],
      text: node.characters,
      fontName: node.fontName,
      fontSize: node.fontSize,
      lineHeight: node.lineHeight?.value,
      color: node.fills?.[0]?.color,
    });
    (geo.children ?? []).forEach(dfs);
  })(id);
  return {
    parent: { id: parent.id, width: parent.width, height: parent.height },
    background,
    layers,
  };
}
export { variants };
export const geometry = map.geometry;
