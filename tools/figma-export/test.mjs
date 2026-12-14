import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { finishArchive, sha256, storeAsset } from "./archive.mjs";

const code = await readFile(new URL("./dist/code.js", import.meta.url), "utf8");
const ui = await readFile(new URL("./ui.mjs", import.meta.url), "utf8");
const manifest = JSON.parse(
  await readFile(new URL("./manifest.json", import.meta.url), "utf8"),
);
const utf8 = new TextEncoder();
const mixed = Symbol("mixed");

function fixture(configure = () => {}) {
  const calls = [];
  const messages = [];
  let finish;
  const completion = new Promise((resolve) => {
    finish = resolve;
  });
  const alias = (id) => Object.freeze({ type: "VARIABLE_ALIAS", id });
  const styles = [{ id: "S:1", name: "Текст", type: "TEXT", fontSize: 14 }];
  const collections = [
    {
      id: "C:1",
      name: "Темы",
      defaultModeId: "m:1",
      variableIds: ["V:1"],
      modes: [
        { modeId: "m:1", name: "Light" },
        { modeId: "m:2", name: "Dark" },
      ],
    },
  ];
  const variables = [
    {
      id: "V:1",
      variableCollectionId: "C:1",
      valuesByMode: { "m:1": alias("V:2"), "m:2": alias("V:missing") },
    },
    {
      id: "V:2",
      variableCollectionId: "C:1",
      valuesByMode: { "m:1": alias("V:1") },
    },
  ];
  const page = {
    id: "P:1",
    type: "PAGE",
    name: "Компоненты",
    loadAsync: async () => {
      calls.push("load:P:1");
    },
  };
  const secondPage = {
    id: "P:2",
    type: "PAGE",
    name: "Экраны",
    loadAsync: async () => {
      calls.push("load:P:2");
    },
  };
  const component = {
    id: "C:2",
    type: "COMPONENT",
    variantProperties: { Тема: "Dark" },
    children: [],
  };
  const set = {
    id: "C:3",
    type: "COMPONENT_SET",
    parent: page,
    children: [component],
    defaultVariant: component,
    componentPropertyDefinitions: {
      Тема: {
        type: "VARIANT",
        defaultValue: "Dark",
        variantOptions: ["Light", "Dark"],
      },
    },
  };
  component.parent = set;
  const text = {
    id: "T:1",
    type: "TEXT",
    characters: "Приёмка",
    fontSize: mixed,
    textStyleId: "S:1",
    getStyledTextSegments: () => [
      {
        start: 0,
        end: 7,
        characters: "Приёмка",
        fontSize: 14,
        textStyleId: "S:1",
      },
    ],
  };
  const instance = {
    id: "I1:3;2:4",
    type: "INSTANCE",
    getMainComponentAsync: async () => component,
    componentProperties: { Тема: { type: "VARIANT", value: "Dark" } },
    exportAsync: async ({ format }) => {
      calls.push(format);
      if (format === "PNG") throw new Error("renderer-unavailable");
      return utf8.encode("<svg/>");
    },
  };
  const frame = {
    id: "F:1",
    type: "FRAME",
    parent: page,
    children: [text, instance],
    layoutMode: "VERTICAL",
    paddingLeft: 12,
    layoutSizingHorizontal: "HUG",
    resolvedVariableModes: { "C:1": "m:2" },
    exportAsync: async (options) => {
      if (options.format === "SVG") return utf8.encode("<svg/>");
      assert.equal(options.format, "PNG");
      assert.equal(options.constraint.type, "SCALE");
      assert.equal(options.constraint.value, 1);
      return Uint8Array.of(137, 80, 78, 71);
    },
  };
  text.parent = frame;
  instance.parent = frame;
  page.children = [
    set,
    frame,
    ...Array.from({ length: 34 }, (_, index) => ({
      id: `R:${index}`,
      type: "RECTANGLE",
      parent: page,
    })),
  ];
  page.selection = [instance];
  secondPage.children = [];
  const lookup = (resources) => async (id) =>
    resources.find((resource) => resource.id === id) ?? null;
  const figma = {
    mixed,
    root: { name: "Исходник", children: [page, secondPage] },
    currentPage: page,
    variables: {
      getLocalVariablesAsync: async () => [variables[0]],
      getLocalVariableCollectionsAsync: async () => collections,
      getVariableByIdAsync: lookup(variables),
      getVariableCollectionByIdAsync: lookup(collections),
    },
    getLocalPaintStylesAsync: async () => [],
    getLocalTextStylesAsync: async () => styles,
    getLocalGridStylesAsync: async () => [],
    getLocalEffectStylesAsync: async () => {
      throw new Error("inventory-unavailable");
    },
    getStyleByIdAsync: lookup(styles),
    getNodeByIdAsync: lookup([frame, instance, set]),
    showUI() {},
    ui: {
      postMessage(message) {
        messages.push(message);
        if (message.type === "complete") {
          for (const field of [
            "nodes",
            "variables",
            "collections",
            "styles",
            "links",
            "missing",
          ]) {
            const batches = messages.filter(
              (item) => item.type === "records" && item.field === field,
            );
            assert.ok(
              batches.every(
                (item) => item.batch.length > 0 && item.batch.length <= 32,
              ),
            );
            message.data[field] = batches.flatMap((item) => item.batch);
          }
        }
        if (message.type === "complete" || message.type === "error")
          finish(message);
      },
    },
  };
  function freeze(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.freeze(value);
      Object.values(value).forEach(freeze);
    }
  }
  for (const [key, value] of Object.entries(figma)) {
    if (key !== "ui") freeze(value);
  }
  configure(figma);
  Object.freeze(figma);
  runInNewContext(code, { figma, __html__: "", Uint8Array, setTimeout });
  return { calls, messages, completion, send: figma.ui.onmessage };
}

test(
  "reads selected pages in batches, retaining IDs, variants, links, RU text and modes",
  { timeout: 3000 },
  async () => {
    const run = fixture();
    run.send({ type: "selection", requestId: 1 });
    assert.equal(run.messages[0].selection[0], "I1:3;2:4");
    run.send({
      type: "export",
      sourceKey: "source1",
      tokens: true,
      pages: ["P:1", "P:1", "deleted"],
      svg: ["I1:3;2:4", "I1:3;2:4", "F:1"],
      png: ["I1:3;2:4"],
    });
    const result = await run.completion;
    assert.equal(result.type, "complete", result.message);
    const { data } = result;
    const node = (id) => data.nodes.find((item) => item.id === id);
    assert.deepEqual(run.calls, ["load:P:1", "SVG", "PNG"]);
    assert.ok(run.messages.some(({ type }) => type === "progress"));
    assert.equal(node("F:1").layoutMode, "VERTICAL");
    assert.equal(node("F:1").paddingLeft, 12);
    assert.equal(node("F:1").resolvedVariableModes["C:1"], "m:2");
    assert.equal(node("I1:3;2:4").mainComponentId, "C:2");
    assert.equal(node("C:2").variantProperties["Тема"], "Dark");
    assert.equal(node("C:3").defaultVariantId, "C:2");
    assert.equal(
      node("C:3").componentPropertyDefinitions["Тема"].variantOptions[0],
      "Light",
    );
    assert.equal(node("T:1").textSegments[0].characters, "Приёмка");
    assert.equal(node("T:1").fontSize.$figma, "mixed");
    assert.equal(node("T:1").textStyleId, "S:1");
    assert.equal(data.variables.length, 2);
    assert.equal(data.variables[0].valuesByMode["m:2"].id, "V:missing");
    assert.equal(data.collections[0].modes[1].name, "Dark");
    assert.equal(data.coverage.svg.requested, 2);
    assert.equal(data.coverage.svg.exported, 2);
    assert.equal(data.coverage.png.exported, 0);
    assert.equal(
      data.coverage.references.total - data.coverage.references.resolved,
      1,
    );
    for (const id of ["V:missing", "deleted", "effect", "I1:3;2:4"]) {
      assert.ok(
        data.missing.some((item) => item.id === id),
        id,
      );
    }
  },
);

test(
  "asset-only stage retains the instance, component and set without enumerating local tokens",
  { timeout: 3000 },
  async () => {
    const run = fixture();
    run.send({
      type: "export",
      sourceKey: "source2",
      tokens: false,
      pages: [],
      svg: ["I1:3;2:4"],
      png: ["F:1"],
    });
    const result = await run.completion;
    assert.equal(result.type, "complete", result.message);
    assert.equal(result.data.coverage.inventories.length, 0);
    assert.equal(result.data.coverage.nodes.exported, 5);
    assert.equal(result.data.coverage.svg.exported, 1);
    assert.equal(result.data.coverage.png.exported, 1);
    const png = run.messages.find(
      (item) => item.type === "asset" && item.format === "PNG",
    );
    assert.equal(png.id, "F:1");
    assert.deepEqual([...png.bytes], [137, 80, 78, 71]);
  },
);

test(
  "empty requests fail before loading pages",
  { timeout: 3000 },
  async () => {
    const run = fixture();
    run.send({
      type: "export",
      sourceKey: "source1",
      tokens: false,
      pages: [],
      svg: [],
      png: [],
    });
    assert.equal((await run.completion).type, "error");
    assert.equal(run.calls.length, 0);
  },
);

test("ZIP includes actual SHA-256 and keeps both logical IDs for identical assets", async () => {
  assert.deepEqual(manifest.networkAccess.allowedDomains, ["none"]);
  assert.equal(manifest.documentAccess, "dynamic-page");
  const files = new Map();
  const bytes = utf8.encode("<svg/>");
  const first = await storeAsset(files, { id: "A", format: "SVG", bytes });
  const second = await storeAsset(files, { id: "B", format: "SVG", bytes });
  const third = await storeAsset(files, {
    id: "C",
    format: "SVG",
    bytes: utf8.encode("<svg>другой</svg>"),
  });
  assert.equal(files.size, 2);
  assert.notEqual(first.path, third.path);
  assert.equal(first.path, second.path);
  assert.equal(first.sha256, createHash("sha256").update(bytes).digest("hex"));
  const blob = await finishArchive(files, { source: "Исходник" }, [
    first,
    second,
    third,
  ]);
  const archive = Buffer.from(await blob.arrayBuffer());
  const entries = new Map();
  let offset = 0;
  while (archive.readUInt32LE(offset) === 0x04034b50) {
    const length = archive.readUInt32LE(offset + 18);
    const nameLength = archive.readUInt16LE(offset + 26);
    const start = offset + 30 + nameLength;
    entries.set(
      archive.toString("utf8", offset + 30, start),
      archive.subarray(start, start + length),
    );
    offset = start + length;
  }
  assert.equal(entries.size, 4);
  assert.equal(archive.readUInt32LE(offset), 0x02014b50);
  assert.equal(archive.readUInt32LE(archive.length - 22), 0x06054b50);
  const data = JSON.parse(entries.get("design.json"));
  assert.deepEqual(
    data.assets.map(({ id }) => id),
    ["A", "B", "C"],
  );
  assert.equal(data.source, "Исходник");
  for (const line of entries.get("SHA256SUMS").toString().trim().split("\n")) {
    const [digest, path] = line.split("  ");
    assert.equal(await sha256(entries.get(path)), digest);
  }
});

const pngRequest = (png) => ({
  type: "export",
  mode: "png-only",
  sourceKey: "manual-key",
  tokens: false,
  pages: [],
  svg: [],
  png,
});

test(
  "Starter handshake and sequential PNG-only export use only the requested nodes",
  { timeout: 3000 },
  async () => {
    const operations = [];
    const forbidden = () => {
      assert.fail("structural Figma API called in PNG ONLY");
    };
    const run = fixture((figma) => {
      Object.defineProperty(figma, "fileKey", {
        get() {
          throw new Error("private API unavailable");
        },
      });
      figma.root = {
        name: "Source",
        get children() {
          return forbidden();
        },
      };
      Object.defineProperty(figma, "currentPage", { get: forbidden });
      Object.defineProperty(figma, "variables", { get: forbidden });
      figma.getLocalTextStylesAsync = forbidden;
      figma.getNodeByIdAsync = async (id) => {
        operations.push(`lookup:${id}`);
        if (id === "3:4") return null;
        return {
          get children() {
            return forbidden();
          },
          async exportAsync(options) {
            assert.equal(options.format, "PNG");
            assert.equal(options.constraint.value, 1);
            operations.push(`export:${id}`);
            return Uint8Array.of(137, 80, 78, 71);
          },
        };
      };
    });
    run.send({ type: "init", requestId: 5 });
    assert.equal(run.messages[0].fileKey, null);
    assert.equal(run.messages[0].requestId, 5);
    run.send(pngRequest(["1:2", "3:4", "5:6", "1:2"]));
    const { data } = await run.completion;
    assert.deepEqual(operations, [
      "lookup:1:2",
      "export:1:2",
      "lookup:3:4",
      "lookup:5:6",
      "export:5:6",
    ]);
    assert.equal(data.source.key, "manual-key");
    assert.equal(data.coverage.png.requested, 3);
    assert.equal(data.coverage.png.exported, 2);
    assert.equal(data.coverage.nodes.exported, 0);
    assert.equal(data.missing[0].id, "3:4");
    assert.equal(data.missing[0].reason, "node-not-found");
    assert.deepEqual(
      run.messages
        .filter(({ type }) => type === "png-progress")
        .map(({ id }) => id),
      ["1:2", "3:4", "5:6"],
    );
    const files = new Map();
    const assets = await Promise.all(
      run.messages
        .filter(({ type }) => type === "asset")
        .map((asset) => storeAsset(files, asset)),
    );
    assert.equal(
      assets[0].sha256,
      createHash("sha256")
        .update(Uint8Array.of(137, 80, 78, 71))
        .digest("hex"),
    );
    assert.ok((await finishArchive(files, data, assets)).size > 0);
  },
);

test(
  "cancel preserves completed PNGs and skips remaining lookups",
  { timeout: 3000 },
  async () => {
    const lookedUp = [];
    let entered;
    let release;
    const inFlight = new Promise((resolve) => {
      entered = resolve;
    });
    const barrier = new Promise((resolve) => {
      release = resolve;
    });
    const run = fixture((figma) => {
      figma.getNodeByIdAsync = async (id) => {
        lookedUp.push(id);
        return {
          async exportAsync() {
            if (id === "3:4") {
              entered();
              await barrier;
            }
            return Uint8Array.of(137);
          },
        };
      };
    });
    run.send(pngRequest(["1:2", "3:4", "5:6"]));
    await inFlight;
    run.send({ type: "cancel" });
    release();
    const { data } = await run.completion;
    assert.deepEqual(lookedUp, ["1:2", "3:4"]);
    assert.equal(data.cancelled, true);
    assert.equal(data.coverage.png.exported, 1);
    assert.deepEqual(
      data.missing.map(({ id, reason }) => [id, reason]),
      [
        ["3:4", "cancelled"],
        ["5:6", "cancelled"],
      ],
    );
  },
);

test("UI times out, retries, rejects stale replies and retains the manual key", () => {
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id))
      elements.set(id, {
        handlers: {},
        value: "",
        addEventListener(type, callback) {
          this.handlers[type] = callback;
        },
      });
    return elements.get(id);
  };
  const sent = [];
  const timers = new Map();
  let timerId = 0;
  let receive;
  const parent = {
    postMessage({ pluginMessage }) {
      sent.push(pluginMessage);
    },
  };
  runInNewContext(ui, {
    document: { getElementById: element, querySelector: element },
    parent,
    window: {
      addEventListener(_type, listener) {
        receive = listener;
      },
    },
    setTimeout(callback, delay) {
      assert.equal(delay, 5000);
      timers.set(++timerId, callback);
      return timerId;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  });
  const reply = (pluginMessage) =>
    receive({ source: parent, data: { pluginMessage } });
  assert.equal(sent[0].type, "init");
  timers.get(1)();
  assert.match(element("diagnostic").textContent, /5 секунд/);
  element("retry").handlers.click();
  reply({ type: "init", requestId: sent[0].requestId, fileKey: "stale" });
  assert.equal(element("key").value, "");
  reply({
    type: "diagnostic",
    operation: "init",
    requestId: sent[1].requestId,
    message: "root-unavailable",
  });
  assert.match(element("diagnostic").textContent, /root-unavailable/);
  element("retry").handlers.click();
  element("key").value = "manual-key";
  reply({
    type: "init",
    requestId: sent[2].requestId,
    fileKey: null,
    name: "Source",
  });
  assert.equal(element("key").value, "manual-key");
  assert.equal(element("key").readOnly, false);
  assert.equal(element("controls").disabled, false);
  assert.equal(sent.length, 3);
});
