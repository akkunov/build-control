import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const handoff = new URL("design/figma/", root);
const output = new URL("docs/reviews/DEV-02.2-figma-map.json", root);
const read = async (path) =>
  JSON.parse(await readFile(new URL(path, handoff), "utf8"));

const families = new Map([
  ["Button", ["Button", "button", 144]],
  ["Icon Button", ["IconButton", "icon-button", 72]],
  ["Input", ["Input", "input", 28]],
  ["Select", ["Select", "select", 32]],
  ["Checkbox", ["Checkbox", "checkbox", 48]],
  ["Radio", ["Radio", "radio", 32]],
  ["Switch", ["Switch", "switch", 32]],
]);
const states = {
  Default: "base",
  Hover: ":hover",
  Pressed: ":active",
  Focus: ":focus-visible / :focus-within",
  Disabled: ":disabled",
  Loading: "[data-loading] + native disabled",
  Filled: "native value / :checked option",
  Error: "[aria-invalid=true]",
  ReadOnly: ":read-only / [aria-readonly=true]",
  Open: ":open / ::picker(select)",
};
const [sets, components, nodes, variables, hashes] = await Promise.all(
  [
    "raw/auth/component-sets.json",
    "raw/auth/components.json",
    "raw/auth/nodes.json",
    "raw/auth/variables.json",
    "SHA256SUMS.json",
  ].map(read),
);
const variantsById = new Map(components.map((node) => [node.id, node]));
const nodesById = new Map(
  [...nodes, ...components].map((node) => [node.id, node]),
);
const cssByVariable = new Map(
  variables.map((variable) => [variable.id, variable.codeSyntax?.WEB]),
);
const counts = Object.fromEntries(
  [...families.values()].map(([name]) => [name, 0]),
);
const unresolved = new Set();
const variantIds = new Set();

function paints(node, property) {
  if (!Array.isArray(node[property])) return [];
  return node[property]
    .filter((paint) => paint.visible !== false)
    .map((paint) => {
      const variable = paint.boundVariables?.color?.id;
      return variable
        ? {
            variable,
            css: cssByVariable.get(variable) ?? null,
            opacity: paint.opacity,
          }
        : { type: paint.type, color: paint.color, opacity: paint.opacity };
    });
}

function geometry(node, depth = 0) {
  const layer = {
    id: node.id,
    name: node.name,
    type: node.type,
    width: node.width,
    height: node.height,
    radius: node.cornerRadius,
    stroke: node.strokeWeight,
    gap: node.itemSpacing,
    padding: [
      node.paddingTop,
      node.paddingRight,
      node.paddingBottom,
      node.paddingLeft,
    ],
    fills: paints(node, "fills"),
    strokes: paints(node, "strokes"),
    textStyle: node.textStyleId || undefined,
    mainComponent: node.mainComponentId || undefined,
    bindings: Object.fromEntries(
      Object.entries(node.boundVariables ?? {}).flatMap(([field, binding]) =>
        binding?.id
          ? [
              [
                field,
                { id: binding.id, css: cssByVariable.get(binding.id) ?? null },
              ],
            ]
          : [],
      ),
    ),
  };
  if (depth < 5 && node.childIds?.length) {
    layer.children = node.childIds.flatMap((id) => {
      const child = nodesById.get(id);
      if (child) return [geometry(child, depth + 1)];
      unresolved.add(id);
      return [];
    });
  }
  return layer;
}

const rows = [];
for (const set of sets) {
  const [brand, category, family, variantOrTheme, explicitTheme] =
    set.name.split(" / ");
  if (brand !== "BC" || category !== "Controls" || !families.has(family))
    continue;
  const [component, story] = families.get(family);
  const theme = (explicitTheme ?? variantOrTheme).toLowerCase();
  assert.ok(theme === "light" || theme === "dark");
  const kind = explicitTheme ? variantOrTheme.toLowerCase() : undefined;
  for (const componentId of set.childIds) {
    const node = variantsById.get(componentId);
    assert.ok(
      node && node.type === "COMPONENT" && node.parentId === set.id,
      componentId,
    );
    assert.ok(!variantIds.has(componentId), componentId);
    variantIds.add(componentId);
    const { Size, State, Density, Value } = node.variantProperties;
    assert.ok(Object.hasOwn(states, State), componentId);
    if (component === "Button" || component === "IconButton") {
      const icon = nodesById.get(node.childIds[0]);
      const iconSize = { S: 16, M: 20, L: 20 }[Size];
      assert.ok(
        icon?.type === "INSTANCE" &&
          icon.width === iconSize &&
          icon.height === iconSize,
        componentId,
      );
    }
    const props = {
      variant: kind,
      size: Size?.toLowerCase(),
      density: Density?.toLowerCase(),
    };
    if (State === "Disabled") props.disabled = true;
    if (State === "Error") props.error = "localized message";
    if (State === "Loading") props.loading = true;
    if (State === "ReadOnly") props.readOnly = true;
    if (State === "Filled") props.defaultValue = "localized value";
    if (Value) {
      props.defaultChecked = Value === "Checked" || Value === "On";
      if (Value === "Mixed") props.indeterminate = true;
    }
    counts[component]++;
    rows.push({
      componentId,
      setId: set.id,
      theme,
      component,
      props,
      state: State,
      css: states[State],
      story: "build-control-controls--" + story,
      geometry: geometry(node),
    });
  }
}
assert.deepEqual(
  counts,
  Object.fromEntries(
    [...families.values()].map(([name, , count]) => [name, count]),
  ),
);
assert.equal(rows.length, 388);
const source = Object.fromEntries(
  ["component-sets", "components", "nodes", "variables"].map((name) => {
    const path = "raw/auth/" + name + ".json";
    return [path, hashes[path]];
  }),
);
const references = nodes
  .filter(({ name }) => name.startsWith("DS-05"))
  .map(({ id, name, childIds }) => ({
    id,
    name,
    children: (childIds ?? []).map((child) => ({
      id: child,
      name: nodesById.get(child)?.name,
    })),
  }));
const metadata = {
  source,
  counts,
  references,
  unresolved: [...unresolved].sort(),
};
const result =
  JSON.stringify({ ...metadata, variants: [] }, null, 2).replace(
    '"variants": []',
    '"variants": [\n' +
      rows.map((row) => "    " + JSON.stringify(row)).join(",\n") +
      "\n  ]",
  ) + "\n";
if (process.argv.includes("--check"))
  assert.equal(
    (await readFile(output, "utf8")).replaceAll("\r\n", "\n"),
    result,
  );
else await writeFile(output, result);
console.log(
  JSON.stringify({ counts, references, unresolved: unresolved.size }),
);
