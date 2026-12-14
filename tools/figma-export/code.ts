// Read-only subset of the Plugin API. Other document operations are unavailable here.
type Identified = { readonly id: string };
type Page = Identified & {
  readonly name: string;
  readonly children: readonly Identified[];
  readonly selection: readonly Identified[];
  loadAsync(): Promise<void>;
};
type Lookup = (id: string) => Promise<Identified | null>;
type Kind = "nodes" | "variables" | "collections" | "styles";
type Format = "SVG" | "PNG";
type Request = {
  mode: "full" | "png-only";
  sourceKey: string;
  pages: string[];
  tokens: boolean;
  svg: string[];
  png: string[];
};

declare const __html__: string;
declare const figma: {
  readonly fileKey?: string;
  readonly root: { readonly name: string; readonly children: readonly Page[] };
  readonly currentPage: Page;
  readonly mixed: symbol;
  readonly variables: {
    getLocalVariablesAsync(): Promise<Identified[]>;
    getLocalVariableCollectionsAsync(): Promise<Identified[]>;
    getVariableByIdAsync: Lookup;
    getVariableCollectionByIdAsync: Lookup;
  };
  getLocalPaintStylesAsync(): Promise<Identified[]>;
  getLocalTextStylesAsync(): Promise<Identified[]>;
  getLocalEffectStylesAsync(): Promise<Identified[]>;
  getLocalGridStylesAsync(): Promise<Identified[]>;
  getStyleByIdAsync: Lookup;
  getNodeByIdAsync: Lookup;
  showUI(
    html: string,
    options: { width: number; height: number; themeColors: boolean },
  ): void;
  readonly ui: {
    postMessage(value: unknown): void;
    onmessage: (value: unknown) => void;
  };
};
declare function setTimeout(callback: () => void, delay: number): number;

const nodeFields = (
  "type name key remote description descriptionMarkdown documentationLinks visible locked " +
  "x y width height rotation relativeTransform absoluteTransform absoluteBoundingBox absoluteRenderBounds " +
  "constraints layoutMode layoutWrap primaryAxisSizingMode counterAxisSizingMode primaryAxisAlignItems " +
  "counterAxisAlignItems counterAxisAlignContent paddingLeft paddingRight paddingTop paddingBottom " +
  "itemSpacing counterAxisSpacing layoutAlign layoutGrow layoutPositioning layoutSizingHorizontal layoutSizingVertical " +
  "minWidth maxWidth minHeight maxHeight itemReverseZIndex strokesIncludedInLayout gridRowCount gridColumnCount " +
  "gridRowGap gridColumnGap gridRowSizes gridColumnSizes gridRowAnchorIndex gridColumnAnchorIndex " +
  "gridRowSpan gridColumnSpan gridChildHorizontalAlign gridChildVerticalAlign " +
  "fills strokes backgrounds strokeWeight strokeTopWeight strokeRightWeight strokeBottomWeight strokeLeftWeight " +
  "strokeAlign strokeCap strokeJoin dashPattern strokeMiterLimit effects opacity blendMode clipsContent " +
  "cornerRadius topLeftRadius topRightRadius bottomLeftRadius bottomRightRadius cornerSmoothing " +
  "fillStyleId strokeStyleId backgroundStyleId effectStyleId gridStyleId textStyleId layoutGrids exportSettings " +
  "boundVariables explicitVariableModes resolvedVariableModes componentPropertyReferences componentProperties " +
  "variantProperties vectorPaths booleanOperation isMask maskType characters fontName fontSize fontWeight " +
  "lineHeight letterSpacing paragraphIndent paragraphSpacing listSpacing textCase textDecoration textAlignHorizontal " +
  "textAlignVertical textAutoResize textTruncation maxLines leadingTrim hangingPunctuation hangingList"
).split(" ");

const fields = {
  variables:
    "name key remote description variableCollectionId resolvedType valuesByMode scopes codeSyntax hiddenFromPublishing",
  collections:
    "name key remote modes defaultModeId variableIds hiddenFromPublishing isExtension parentVariableCollectionId rootVariableCollectionId variableOverrides initialModeIdToParentModeIdMapping",
  styles:
    "name key remote type description documentationLinks paints effects layoutGrids fontName fontSize fontWeight lineHeight letterSpacing paragraphIndent paragraphSpacing listSpacing textCase textDecoration leadingTrim hangingPunctuation hangingList boundVariables",
};
const textFields = [
  "fontName",
  "fontStyle",
  "fontSize",
  "fontWeight",
  "textCase",
  "textDecoration",
  "letterSpacing",
  "lineHeight",
  "fills",
  "textStyleId",
  "fillStyleId",
  "listOptions",
  "indentation",
  "hyperlink",
  "boundVariables",
  "textStyleOverrides",
  "openTypeFeatures",
  "textDecorationStyle",
  "textDecorationOffset",
  "textDecorationThickness",
  "textDecorationColor",
  "textDecorationSkipInk",
  "listSpacing",
  "paragraphIndent",
  "paragraphSpacing",
];
const batchSize = 32;

function read(value: unknown, key: string): unknown {
  if (value !== null && typeof value === "object")
    return Reflect.get(value, key);
}

function idOf(value: unknown): string | null {
  const id = read(value, "id");
  return typeof id === "string" ? id : null;
}

function isIdentified(value: unknown): value is Identified {
  return idOf(value) !== null;
}

function parse(value: unknown): Request | null {
  if (read(value, "type") !== "export") return null;
  const sourceKey = read(value, "sourceKey");
  const mode = read(value, "mode") ?? "full";
  const tokens = read(value, "tokens");
  const list = (key: string) => {
    const items: unknown = read(value, key);
    if (!Array.isArray(items)) return null;
    const result = new Set<string>();
    for (const item of items) {
      if (typeof item !== "string" || !item.trim()) return null;
      result.add(item.trim());
    }
    return [...result];
  };
  const pages = list("pages");
  const svg = list("svg");
  const png = list("png");
  if (
    typeof sourceKey !== "string" ||
    !sourceKey.trim() ||
    typeof tokens !== "boolean" ||
    !pages ||
    !svg ||
    !png ||
    (mode !== "full" && mode !== "png-only") ||
    (mode === "png-only"
      ? !png.length || tokens || pages.length || svg.length
      : !(tokens || pages.length || svg.length || png.length))
  )
    return null;
  return { mode, sourceKey: sourceKey.trim(), tokens, pages, svg, png };
}

function post(value: unknown) {
  figma.ui.postMessage(value);
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

async function exportDocument(request: Request, fileKey: string | null) {
  const missing: { kind: string; id: string; field: string; reason: string }[] =
    [];
  const records = {
    nodes: new Map<string, Record<string, unknown>>(),
    variables: new Map<string, Record<string, unknown>>(),
    collections: new Map<string, Record<string, unknown>>(),
    styles: new Map<string, Record<string, unknown>>(),
  };
  const lookups: Record<Kind, Lookup> = {
    nodes: (id) => figma.getNodeByIdAsync(id),
    variables: (id) => figma.variables.getVariableByIdAsync(id),
    collections: (id) => figma.variables.getVariableCollectionByIdAsync(id),
    styles: (id) => figma.getStyleByIdAsync(id),
  };
  const objects = new Map<string, Identified>();
  const pending: {
    kind: Kind;
    id: string;
    value: Identified | null;
    tree: boolean;
  }[] = [];
  const scheduled = new Set<string>();
  const expanded = new Set<string>();
  const links: {
    fromKind: Kind;
    fromId: string;
    field: string;
    toKind: Kind;
    toId: string;
  }[] = [];
  const linkKeys = new Set<string>();
  const pages: { id: string; name: string; rootIds: string[] }[] = [];
  const assets: { id: string; format: Format }[] = [];
  const loadedPages = new Set<string>();
  const inventories: { kind: Kind; name: string; discovered: number | null }[] =
    [];
  let operations = 0;
  const unavailable = (
    kind: string,
    id: string,
    field: string,
    reason: string,
  ) => missing.push({ kind, id, field, reason });

  async function checkpoint() {
    if (++operations % batchSize !== 0) return;
    post({ type: "progress", operations });
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  function enqueue(
    kind: Kind,
    id: string,
    value: Identified | null = null,
    tree = false,
  ) {
    const key = JSON.stringify([kind, id, tree]);
    if (scheduled.has(key)) return;
    scheduled.add(key);
    pending.push({ kind, id, value, tree });
  }

  function link(
    fromKind: Kind,
    fromId: string,
    field: string,
    toKind: Kind,
    toId: string,
  ) {
    const entry = { fromKind, fromId, field, toKind, toId };
    const key = JSON.stringify(entry);
    if (!linkKeys.has(key)) {
      linkKeys.add(key);
      links.push(entry);
    }
    enqueue(toKind, toId);
  }

  function inspect(
    value: unknown,
    kind: Kind,
    id: string,
    path: string,
    field: string,
  ): unknown {
    if (value === figma.mixed) return { $figma: "mixed" };
    if (typeof value === "number" && !Number.isFinite(value))
      return { $figma: String(value) };
    if (typeof value === "string" && value) {
      if (field.endsWith("StyleId")) link(kind, id, path, "styles", value);
      if (
        field === "variableCollectionId" ||
        field === "parentVariableCollectionId" ||
        field === "rootVariableCollectionId"
      )
        link(kind, id, path, "collections", value);
      if (field === "variableIds") link(kind, id, path, "variables", value);
      if (field === "imageHash")
        unavailable(
          "image",
          value,
          `${kind}/${id}${path}`,
          "image-bytes-out-of-scope",
        );
    }
    if (Array.isArray(value))
      return value.map((item, index) =>
        inspect(item, kind, id, `${path}/${index}`, field),
      );
    if (value && typeof value === "object") {
      const alias = idOf(value);
      if (read(value, "type") === "VARIABLE_ALIAS" && alias)
        link(kind, id, path, "variables", alias);
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => {
          const next = `${path}/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`;
          if (
            field === "explicitVariableModes" ||
            field === "resolvedVariableModes"
          ) {
            link(kind, id, next, "collections", key);
          }
          if (field === "variableOverrides")
            link(kind, id, next, "variables", key);
          return [key, inspect(item, kind, id, next, key)];
        }),
      );
    }
    if (
      typeof value === "symbol" ||
      typeof value === "function" ||
      typeof value === "bigint"
    ) {
      unavailable(kind, id, path, "unsupported-field-value");
      return { $figma: typeof value };
    }
    return value;
  }

  function capture(
    record: Record<string, unknown>,
    source: Identified,
    kind: Kind,
    field: string,
    get: () => unknown,
  ) {
    try {
      const value = get();
      if (value !== undefined)
        record[field] = inspect(value, kind, source.id, `/${field}`, field);
    } catch (error) {
      unavailable(kind, source.id, field, errorText(error));
    }
  }

  async function loadPage(page: Page) {
    if (!loadedPages.has(page.id)) {
      await page.loadAsync();
      loadedPages.add(page.id);
    }
  }

  async function resolveNode(id: string) {
    // Dynamic-page lookup may return a node whose containing page still needs loading.
    const node = await figma.getNodeByIdAsync(id);
    let ancestor: unknown = node;
    while (ancestor) {
      const page = figma.root.children.find(
        (item) => item.id === idOf(ancestor),
      );
      if (page) {
        await loadPage(page);
        break;
      }
      ancestor = read(ancestor, "parent");
    }
    return node;
  }

  async function inventory(
    kind: Kind,
    name: string,
    readLocal: () => Promise<Identified[]>,
  ) {
    try {
      const items = await readLocal();
      inventories.push({ kind, name, discovered: items.length });
      for (const item of items) enqueue(kind, item.id, item);
    } catch (error) {
      inventories.push({ kind, name, discovered: null });
      unavailable(kind, name, "inventory", errorText(error));
    }
  }

  if (request.tokens) {
    await inventory("variables", "local", () =>
      figma.variables.getLocalVariablesAsync(),
    );
    await inventory("collections", "local", () =>
      figma.variables.getLocalVariableCollectionsAsync(),
    );
    await inventory("styles", "paint", () => figma.getLocalPaintStylesAsync());
    await inventory("styles", "text", () => figma.getLocalTextStylesAsync());
    await inventory("styles", "effect", () =>
      figma.getLocalEffectStylesAsync(),
    );
    await inventory("styles", "grid", () => figma.getLocalGridStylesAsync());
  }
  for (const id of request.pages) {
    try {
      const page = figma.root.children.find((item) => item.id === id);
      if (!page) throw new Error("page-not-found");
      await loadPage(page);
      pages.push({
        id,
        name: page.name,
        rootIds: page.children.map((node) => node.id),
      });
      for (const node of page.children) enqueue("nodes", node.id, node, true);
    } catch (error) {
      unavailable("page", id, "load", errorText(error));
    }
    await checkpoint();
  }
  for (const id of [...request.svg, ...request.png])
    enqueue("nodes", id, null, true);

  for (let index = 0; index < pending.length; index++) {
    await checkpoint();
    const task = pending[index];
    if (!task) continue;
    const { kind, id, tree } = task;
    if (records[kind].has(id) && (!tree || expanded.has(id))) continue;
    try {
      const source =
        task.value ??
        (kind === "nodes"
          ? (objects.get(id) ?? (await resolveNode(id)))
          : await lookups[kind](id));
      if (!source) throw new Error("resource-not-available-in-open-document");
      const record = records[kind].get(id) ?? { id };
      const type = read(source, "type");
      if (!records[kind].has(id)) {
        const keys =
          kind === "nodes" ? [...nodeFields] : fields[kind].split(" ");
        const parent = read(source, "parent");
        const parentType = read(parent, "type");
        if (kind === "nodes") {
          objects.set(id, source);
          record.parentId = idOf(parent);
          let ancestor: unknown = parent;
          while (ancestor && read(ancestor, "type") !== "PAGE")
            ancestor = read(ancestor, "parent");
          record.pageId = idOf(ancestor);
          if (
            type === "COMPONENT_SET" ||
            (type === "COMPONENT" && parentType !== "COMPONENT_SET")
          ) {
            keys.push("componentPropertyDefinitions");
          }
          if (parentType === "COMPONENT_SET") {
            const parentId = idOf(parent);
            if (parentId) link(kind, id, "/parentId", "nodes", parentId);
          }
          if (type === "INSTANCE") {
            try {
              const method = read(source, "getMainComponentAsync");
              const main: unknown =
                typeof method === "function" ? await method.call(source) : null;
              if (!isIdentified(main)) {
                throw new Error("main-component-unavailable");
              }
              const mainId = main.id;
              objects.set(mainId, main);
              record.mainComponentId = mainId;
              link(kind, id, "/mainComponentId", "nodes", mainId);
            } catch (error) {
              unavailable(kind, id, "mainComponentId", errorText(error));
            }
          }
          if (type === "TEXT" || type === "TEXT_PATH") {
            capture(record, source, kind, "textSegments", () => {
              const method = read(source, "getStyledTextSegments");
              if (typeof method !== "function")
                throw new Error("text-segments-unavailable");
              return method.call(source, textFields);
            });
          }
        }
        for (const field of keys)
          capture(record, source, kind, field, () => read(source, field));
        records[kind].set(id, record);
      }
      if (
        kind === "nodes" &&
        (tree || type === "COMPONENT_SET" || type === "COMPONENT") &&
        !expanded.has(id)
      ) {
        const children = read(source, "children");
        if (Array.isArray(children)) {
          const childIds: string[] = [];
          for (const child of children) {
            if (isIdentified(child)) {
              childIds.push(child.id);
              enqueue("nodes", child.id, child, true);
            }
          }
          record.childIds = childIds;
          if (type === "COMPONENT_SET")
            record.defaultVariantId = idOf(read(source, "defaultVariant"));
        }
        expanded.add(id);
      }
    } catch (error) {
      unavailable(kind, id, "read", errorText(error));
    }
  }

  for (const format of ["SVG", "PNG"] as const) {
    for (const id of format === "SVG" ? request.svg : request.png) {
      await checkpoint();
      try {
        const node = objects.get(id);
        const method = read(node, "exportAsync");
        if (typeof method !== "function")
          throw new Error("node-export-unavailable");
        const options =
          format === "PNG"
            ? { format, constraint: { type: "SCALE", value: 1 } }
            : { format };
        const bytes: unknown = await method.call(node, options);
        if (!(bytes instanceof Uint8Array) || !bytes.length)
          throw new Error("empty-export");
        post({ type: "asset", id, format, bytes });
        assets.push({ id, format });
      } catch (error) {
        unavailable(format, id, "export", errorText(error));
      }
    }
  }

  const data = {
    schemaVersion: 1,
    source: {
      key: request.sourceKey,
      figmaFileKey: fileKey,
      name: figma.root.name,
    },
    request,
    pages,
    assets,
    coverage: {
      inventories,
      pages: { requested: request.pages.length, exported: pages.length },
      nodes: { exported: records.nodes.size },
      variables: { exported: records.variables.size },
      collections: { exported: records.collections.size },
      styles: { exported: records.styles.size },
      svg: {
        requested: request.svg.length,
        exported: assets.filter((asset) => asset.format === "SVG").length,
      },
      png: {
        requested: request.png.length,
        exported: assets.filter((asset) => asset.format === "PNG").length,
      },
      references: {
        total: links.length,
        resolved: links.filter((entry) => records[entry.toKind].has(entry.toId))
          .length,
      },
      missing: missing.length,
    },
  };

  async function sendRecords(field: string, items: Iterable<unknown>) {
    let batch: unknown[] = [];
    for (const item of items) {
      batch.push(item);
      if (batch.length === batchSize) {
        post({ type: "records", field, batch });
        batch = [];
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }
    if (batch.length) post({ type: "records", field, batch });
  }

  for (const [kind, entries] of Object.entries(records)) {
    await sendRecords(kind, entries.values());
  }
  await sendRecords("links", links);
  await sendRecords("missing", missing);
  post({ type: "complete", data });
}

function getFileKey() {
  try {
    return figma.fileKey || null;
  } catch {
    return null;
  }
}

async function exportPng(
  request: Request,
  fileKey: string | null,
  job: { cancelled: boolean },
) {
  const source = {
    key: request.sourceKey,
    figmaFileKey: fileKey,
    name: figma.root.name,
  };
  const assets: { id: string; format: "PNG" }[] = [];
  const missing: { kind: "PNG"; id: string; field: string; reason: string }[] =
    [];
  for (const [index, id] of request.png.entries()) {
    // Yield even when cached lookups resolve immediately so Cancel can be delivered.
    if (!job.cancelled)
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (job.cancelled) {
      missing.push({ kind: "PNG", id, field: "export", reason: "cancelled" });
      continue;
    }
    post({
      type: "png-progress",
      id,
      index: index + 1,
      total: request.png.length,
    });
    try {
      const node = await figma.getNodeByIdAsync(id);
      if (!node) throw new Error("node-not-found");
      const method = read(node, "exportAsync");
      if (typeof method !== "function")
        throw new Error("node-export-unavailable");
      if (job.cancelled) throw new Error("cancelled");
      const bytes: unknown = await method.call(node, {
        format: "PNG",
        constraint: { type: "SCALE", value: 1 },
      });
      if (job.cancelled) throw new Error("cancelled");
      if (!(bytes instanceof Uint8Array) || !bytes.length)
        throw new Error("empty-export");
      post({ type: "asset", id, format: "PNG", bytes });
      assets.push({ id, format: "PNG" });
    } catch (error) {
      missing.push({
        kind: "PNG",
        id,
        field: "export",
        reason: job.cancelled ? "cancelled" : errorText(error),
      });
    }
  }
  for (let offset = 0; offset < missing.length; offset += batchSize)
    post({
      type: "records",
      field: "missing",
      batch: missing.slice(offset, offset + batchSize),
    });
  post({
    type: "complete",
    data: {
      schemaVersion: 1,
      source,
      request,
      cancelled: job.cancelled,
      pages: [],
      assets,
      coverage: {
        inventories: [],
        pages: { requested: 0, exported: 0 },
        nodes: { exported: 0 },
        variables: { exported: 0 },
        collections: { exported: 0 },
        styles: { exported: 0 },
        svg: { requested: 0, exported: 0 },
        png: { requested: request.png.length, exported: assets.length },
        references: { total: 0, resolved: 0 },
        missing: missing.length,
      },
    },
  });
}

let active: { mode: Request["mode"]; cancelled: boolean } | null = null;
figma.showUI(__html__, { width: 440, height: 600, themeColors: true });
figma.ui.onmessage = (value) => {
  const type = read(value, "type");
  if (type === "cancel") {
    if (active?.mode === "png-only") active.cancelled = true;
    return;
  }
  if (active) return;
  if (type === "init" || type === "pages" || type === "selection") {
    const requestId = read(value, "requestId");
    try {
      if (type === "init") {
        post({ type, requestId, fileKey: getFileKey(), name: figma.root.name });
      } else if (type === "pages") {
        post({
          type,
          requestId,
          currentPage: figma.currentPage.id,
          pages: figma.root.children.map(({ id, name }) => ({ id, name })),
        });
      } else {
        post({
          type,
          requestId,
          selection: figma.currentPage.selection.map(({ id }) => id),
        });
      }
    } catch (error) {
      post({
        type: "diagnostic",
        requestId,
        operation: type,
        message: errorText(error),
      });
    }
    return;
  }
  const request = parse(value);
  const fileKey = getFileKey();
  if (!request || (fileKey && fileKey !== request.sourceKey)) {
    post({ type: "error", message: "invalid-source-or-stage" });
    return;
  }
  const job = { mode: request.mode, cancelled: false };
  active = job;
  const result =
    request.mode === "png-only"
      ? exportPng(request, fileKey, job)
      : exportDocument(request, fileKey);
  void result
    .catch((error: unknown) =>
      post({ type: "error", message: errorText(error) }),
    )
    .finally(() => {
      active = null;
    });
};
