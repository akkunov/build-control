import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const directory = new URL("../design/figma/raw/auth/", import.meta.url);
const inputs = {};
function read(name) {
  const bytes = readFileSync(new URL(name + ".json", directory));
  inputs[name] = createHash("sha256").update(bytes).digest("hex");
  return JSON.parse(bytes);
}

const sets = read("component-sets");
const components = read("components");
const nodes = new Map(
  [...read("nodes"), ...components, ...sets].map((node) => [node.id, node]),
);
const variables = new Map(
  read("variables").map(({ id, name, codeSyntax }) => [
    id,
    { name, css: codeSyntax?.WEB },
  ]),
);
const textStyles = new Map(
  read("styles")
    .filter((style) => style.type === "TEXT")
    .map((style) => [style.id, style]),
);
const exports = JSON.parse(
  readFileSync(new URL("../design/figma/assets/index.json", import.meta.url)),
);
const pngIds = new Set(
  exports.filter(({ format }) => format === "PNG").map(({ id }) => id),
);

const families = {
  "Work Badge": ["Badge", "badges"],
  "Payment Badge": [],
  "Progress Bar": ["Progress", "progress-variants"],
  "Table Cell": ["TableCell", "cells-and-rows"],
  "Table Row": ["TableRow", "cells-and-rows"],
  "Mobile Record": ["MobileRecord", "mobile-records"],
  Pagination: ["Pagination", "pagination-states"],
  "KPI Card": ["KpiCard", "cards"],
  "Project Card": ["ProjectCard", "cards"],
  "Finance Card": [],
  "Brigade Card": ["BrigadeCard", "cards"],
  "Material Card": ["MaterialCard", "cards"],
  "Data Table": ["DataTable", "table-states"],
  "Filter Panel": [],
  Loading: ["LoadingState", "feedback-states"],
  Skeleton: [],
  "Empty State": ["EmptyState", "feedback-states"],
  "Error State": ["EmptyState", "feedback-states"],
};

const activePresentation = {
  "Work Badge": (state) => {
    const variant = {
      "Not started": "neutral",
      "In progress": "info",
      "In review": "review",
      Approved: "success",
      Rejected: "danger",
    }[state];
    return [{ variant }, `[data-variant="${variant}"]`];
  },
  "Progress Bar": (state, density) => [
    { density, value: Number(state) },
    ".fill inline-size",
  ],
  "Table Cell": (state) => [
    {
      as: state === "Header" ? "th" : "td",
      variant: { Number: "number", "Work status": "status" }[state] ?? "text",
    },
    "th / td[data-variant]",
  ],
  "Table Row": (state, density) => {
    const selected = state.toLowerCase().endsWith("selected");
    const hover = state.toLowerCase().endsWith("hover");
    return [
      { density, selected },
      selected ? "[data-selected]" : hover ? ":hover" : ".row",
    ];
  },
  "Mobile Record": (state) => [
    {
      value: "localized quantity",
      status: state === "Work" ? "Work Badge" : "localized stock text",
    },
    '[data-family="mobile-record"]',
  ],
  Pagination: (state, density) => {
    const page = { First: 1, Middle: 6, Last: 12 }[state];
    return [
      { density, page, pageSize: 10, totalItems: 120 },
      "button:disabled / [aria-current=page]",
    ];
  },
  "KPI Card": (state) => {
    const trend = state.toLowerCase();
    return [
      { trend },
      `[data-tone="${{ increase: "success", decrease: "error", neutral: "neutral" }[trend]}"]`,
    ];
  },
  "Project Card": (state, density) => [
    {
      status: {
        component: "Badge",
        variant: { Active: "info", Completed: "success", Planned: "neutral" }[
          state
        ],
      },
      progress: {
        component: "Progress",
        density,
        value: { Active: 75, Completed: 100, Planned: 0 }[state],
      },
    },
    '[data-family="project-card"] with Badge and Progress slots',
  ],
  "Brigade Card": (state, density) => [
    { density, tone: state === "Active" ? "success" : "neutral" },
    "[data-tone] / [data-density]",
  ],
  "Material Card": (state) => [
    {
      tone: {
        Available: "success",
        "Low stock": "warning",
        "Out of stock": "error",
      }[state],
    },
    "[data-tone]",
  ],
  "Data Table": (state, density) => {
    const kind = ["Empty", "Loading", "Error"].includes(state)
      ? state.toLowerCase()
      : "ready";
    return [
      {
        density,
        state: { kind },
        mobileRecord: kind === "ready" ? "row renderer" : undefined,
        columns:
          state === "Works"
            ? "work and quantities"
            : state === "Materials"
              ? "materials and stock"
              : undefined,
      },
      kind === "ready" ? "table / .mobileRecords" : ".tableState",
    ];
  },
  Loading: (state) => [
    { variant: state.toLowerCase() },
    '[data-family="loading-state"][data-variant]',
  ],
  "Empty State": (state) => [
    { variant: state === "No data" ? "no-data" : "no-results" },
    '[data-family="empty-state"][data-variant]',
  ],
  "Error State": (state) => [
    {
      variant: "error",
      icon: {
        Network: "wifi-off",
        Server: "circle-alert",
        "Not found": "search",
        Forbidden: "lock",
      }[state],
    },
    '[data-variant="error"]',
  ],
};

function disposition(family, state) {
  if (
    family === "Finance Card" ||
    family === "Payment Badge" ||
    /^Payments?\b/.test(state)
  )
    return "EXCLUDED_FINANCE";
  if (
    ["Filter Panel", "Skeleton"].includes(family) ||
    ["Blocking", "No tasks", "No notifications"].includes(state)
  )
    return "DEFERRED";
  return "ACTIVE";
}

function semantic(id) {
  return { id, ...variables.get(id) };
}

function paints(node, key) {
  const list = Array.isArray(node[key]) ? node[key] : [];
  return list
    .filter((paint) => paint.visible !== false)
    .map((paint) => {
      const id = paint.boundVariables?.color?.id;
      return id
        ? { ...semantic(id), opacity: paint.opacity }
        : { type: paint.type, color: paint.color, opacity: paint.opacity };
    });
}

const geometry = new Map();
const typography = new Map();
function capture(id) {
  if (geometry.has(id)) return;
  const node = nodes.get(id);
  assert.ok(node, `Missing exported layer ${id}`);
  const text = textStyles.get(node.textStyleId);
  if (text) {
    const {
      name,
      fontName,
      fontSize,
      lineHeight,
      letterSpacing,
      paragraphSpacing,
    } = text;
    typography.set(text.id, {
      name,
      fontName,
      fontSize,
      lineHeight,
      letterSpacing,
      paragraphSpacing,
    });
  }
  geometry.set(id, {
    name: node.name,
    type: node.type,
    box: [node.x, node.y, node.width, node.height],
    layout: node.layoutMode,
    alignment: [node.primaryAxisAlignItems, node.counterAxisAlignItems],
    padding:
      node.paddingTop === undefined
        ? undefined
        : [
            node.paddingTop,
            node.paddingRight,
            node.paddingBottom,
            node.paddingLeft,
          ],
    gap: node.itemSpacing,
    radius: node.cornerRadius,
    strokeWeight: node.strokeWeight,
    fills: paints(node, "fills"),
    strokes: paints(node, "strokes"),
    bindings: Object.fromEntries(
      Object.entries(node.boundVariables ?? {}).map(([field, value]) => [
        field,
        Array.isArray(value)
          ? value.map((binding) => semantic(binding.id))
          : value.id
            ? semantic(value.id)
            : value,
      ]),
    ),
    textStyle: node.textStyleId || undefined,
    fontSize: node.fontSize,
    mainComponent: node.mainComponentId
      ? {
          id: node.mainComponentId,
          name: nodes.get(node.mainComponentId)?.name,
        }
      : undefined,
    children: node.childIds,
  });
  for (const child of node.childIds ?? []) capture(child);
}

const rows = [];
const referenceIds = new Set(["8:11531", "8:21013", "9:50171", "8:5440"]);
const seen = new Set();
for (const set of sets) {
  const [brand, category, family, theme] = set.name.split(" / ");
  if (
    brand !== "BC" ||
    !["Data", "Overlays", "Feedback"].includes(category) ||
    !Object.hasOwn(families, family)
  )
    continue;
  const frame = nodes.get(nodes.get(set.parentId)?.parentId);
  assert.ok(frame?.name === `Family / ${family}`, set.id);
  referenceIds.add(frame.id);
  for (const id of set.childIds) {
    const variant = nodes.get(id);
    assert.ok(
      variant?.type === "COMPONENT" &&
        variant.parentId === set.id &&
        !seen.has(id),
      id,
    );
    seen.add(id);
    const { Density, State } = variant.variantProperties;
    assert.ok(["Desktop", "Mobile"].includes(Density) && State, id);
    const density = Density.toLowerCase();
    const status = disposition(family, State);
    let mapping;
    if (status === "ACTIVE") {
      const [component, story] = families[family];
      const [props, css] = activePresentation[family](State, density);
      assert.ok(component && story && css, id);
      mapping = {
        component,
        props,
        css,
        story: "build-control-data-display--" + story,
      };
    }
    capture(id);
    rows.push({
      id,
      setId: set.id,
      familyId: frame.id,
      family,
      theme: theme.toLowerCase(),
      density,
      state: State,
      status,
      ...mapping,
    });
  }
}

const counts = Object.fromEntries(
  ["ACTIVE", "EXCLUDED_FINANCE", "DEFERRED"].map((status) => [
    status,
    rows.filter((row) => row.status === status).length,
  ]),
);
const references = [...referenceIds].map((id) => ({
  id,
  name: nodes.get(id)?.name,
  status: pngIds.has(id) ? "AVAILABLE" : "MISSING_REFERENCE",
}));
const compositionReferences = [
  {
    component: "Card",
    sourceIds: ["8:13152", "8:13338", "8:14092", "8:14200"],
    story: "build-control-data-display--cards",
  },
  {
    component: "InlineFilters",
    sourceIds: ["8:5440", "8:25422"],
    story: "build-control-data-display--interactive",
  },
].map((entry) => ({ ...entry, id: null, status: "MISSING_REFERENCE" }));
const output = new URL(
  "../docs/reviews/DEV-02.3-figma-map.json",
  import.meta.url,
);
const json = (value) => JSON.stringify(value);
const rendered = [
  "{",
  `  "sourceSha256": ${json(inputs)},`,
  `  "counts": ${json(counts)},`,
  `  "references": ${json(references)},`,
  `  "compositionReferences": ${json(compositionReferences)},`,
  '  "variants": [',
  rows.map((row) => "    " + json(row)).join(",\n"),
  "  ],",
  `  "typography": ${json(Object.fromEntries(typography))},`,
  '  "geometry": {',
  [...geometry]
    .map(([id, layer]) => "    " + json(id) + ": " + json(layer))
    .join(",\n"),
  "  }",
  "}",
  "",
].join("\n");

if (process.argv.includes("--check"))
  assert.equal(
    readFileSync(output, "utf8"),
    rendered,
    "Data Display map is out of date",
  );
else writeFileSync(output, rendered);
console.log(
  json({
    ...counts,
    total: rows.length,
    layers: geometry.size,
    missingPng: references.filter((ref) => ref.status === "MISSING_REFERENCE")
      .length,
  }),
);
