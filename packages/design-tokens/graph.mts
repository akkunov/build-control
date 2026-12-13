export type Theme = "light" | "dark";
export type Scope = Theme | "shared";
export type Color = { r: number; g: number; b: number; a: number };
type Unit = "px" | null;
type Scalar = number | Color;
type Value =
  { kind: "alias"; target: string } | { kind: "literal"; value: Scalar };
export type Token = {
  key: string;
  id: string;
  collectionId: string;
  collection: string;
  name: string;
  modeId: string;
  mode: string;
  scope: Scope;
  css: string;
  type: "COLOR" | "FLOAT";
  unit: Unit;
  value: Value;
};

const layers = {
  "BC / Primitives": ["shared", 0, "Value"],
  "BC / Layout": ["shared", 0, "Mode 1"],
  "BC / Controls · Geometry": ["shared", 2, "Value"],
  "BC / Semantic · Light": ["light", 1, "Light"],
  "BC / Semantic · Dark": ["dark", 1, "Dark"],
  "BC / Controls · Light": ["light", 2, "Light"],
  "BC / Controls · Dark": ["dark", 2, "Dark"],
} as const;

function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Expected object");
  return Object.fromEntries(Object.entries(value));
}

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error("Expected array");
  return value;
}

function string(value: unknown): string {
  if (typeof value !== "string" || value.length === 0)
    throw new Error("Expected nonempty string");
  return value;
}

function channel(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1
  ) {
    throw new Error("Invalid Figma color channel");
  }
  return value;
}

function unique<T>(map: Map<string, T>, key: string, value: T) {
  if (map.has(key)) throw new Error(`Duplicate identity: ${key}`);
  map.set(key, value);
}

function required<T>(map: ReadonlyMap<string, T>, key: string): T {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Unresolved reference: ${key}`);
  return value;
}

function isCollection(name: string): name is keyof typeof layers {
  return Object.hasOwn(layers, name);
}

export function normalize(collections: unknown, variables: unknown): Token[] {
  const byCollection = new Map<
    string,
    {
      name: keyof typeof layers;
      modeId: string;
      mode: string;
      remaining: Set<string>;
    }
  >();
  const names = new Set<string>();
  for (const input of array(collections)) {
    const raw = object(input);
    const name = string(raw.name);
    if (!isCollection(name) || names.has(name))
      throw new Error(`Unexpected collection: ${name}`);
    names.add(name);
    const modes = array(raw.modes);
    const mode = object(modes[0]);
    const modeId = string(mode.modeId);
    if (
      modes.length !== 1 ||
      modeId !== raw.defaultModeId ||
      mode.name !== layers[name][2]
    ) {
      throw new Error(`Unexpected modes: ${name}`);
    }
    const ids = array(raw.variableIds).map(string);
    const remaining = new Set(ids);
    if (ids.length !== remaining.size)
      throw new Error(`Duplicate collection member: ${name}`);
    unique(byCollection, string(raw.id), {
      name,
      modeId,
      mode: string(mode.name),
      remaining,
    });
  }
  if (names.size !== Object.keys(layers).length)
    throw new Error("Missing collection");

  const inputs = new Map<
    string,
    { raw: Record<string, unknown>; key: string }
  >();
  for (const data of array(variables)) {
    const raw = object(data);
    const collection = required(byCollection, string(raw.variableCollectionId));
    const id = string(raw.id);
    if (!collection.remaining.delete(id))
      throw new Error(`Unexpected collection member: ${id}`);
    unique(inputs, id, { raw, key: `${collection.name}/${string(raw.name)}` });
  }
  for (const collection of byCollection.values()) {
    if (collection.remaining.size)
      throw new Error(`Missing members: ${collection.name}`);
  }

  const tokens: Token[] = [];
  for (const [id, { raw, key }] of inputs) {
    const collectionId = string(raw.variableCollectionId);
    const {
      name: collection,
      modeId,
      mode,
    } = required(byCollection, collectionId);
    const type = raw.resolvedType;
    if (type !== "COLOR" && type !== "FLOAT")
      throw new Error(`Unsupported type: ${key}`);
    const css = /^var\((--[a-z0-9-]+)\)$/.exec(
      string(object(raw.codeSyntax).WEB),
    )?.[1];
    if (!css) throw new Error(`Invalid CSS name: ${key}`);
    const byMode = object(raw.valuesByMode);
    if (Object.keys(byMode).length !== 1 || !Object.hasOwn(byMode, modeId)) {
      throw new Error(`Invalid mode values: ${key}`);
    }
    const data = byMode[modeId];
    const scopes = array(raw.scopes);
    let unit: Unit = null;
    if (type === "FLOAT") {
      if (
        !scopes.length ||
        !scopes.every(
          (scope) =>
            scope === "GAP" ||
            scope === "CORNER_RADIUS" ||
            scope === "WIDTH_HEIGHT",
        )
      ) {
        throw new Error(`Unknown FLOAT unit: ${key}`);
      }
      unit = "px";
    }
    let value: Value;
    if (typeof data === "number") {
      if (type !== "FLOAT" || !Number.isFinite(data))
        throw new Error(`Invalid FLOAT: ${key}`);
      value = { kind: "literal", value: data };
    } else {
      const input = object(data);
      if (input.type === "VARIABLE_ALIAS") {
        value = {
          kind: "alias",
          target: required(inputs, string(input.id)).key,
        };
      } else {
        if (type !== "COLOR") throw new Error(`Invalid COLOR: ${key}`);
        value = {
          kind: "literal",
          value: {
            r: channel(input.r),
            g: channel(input.g),
            b: channel(input.b),
            a: channel(input.a),
          },
        };
      }
    }
    tokens.push({
      key,
      id,
      collectionId,
      collection,
      name: string(raw.name),
      modeId,
      mode,
      scope: layers[collection][0],
      css,
      type,
      unit,
      value,
    });
  }
  return tokens.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

export function validate(tokens: readonly Token[]) {
  const byKey = new Map<string, Token>();
  const byScope = {
    shared: new Map<string, Token>(),
    light: new Map<string, Token>(),
    dark: new Map<string, Token>(),
  };
  for (const token of tokens) {
    unique(byKey, token.key, token);
    unique(byScope[token.scope], token.css, token);
  }
  const resolved = new Map<string, Scalar>();
  const active = new Set<string>();
  function resolve(token: Token): Scalar {
    if (active.has(token.key)) throw new Error(`Cyclic alias: ${token.key}`);
    const cached = resolved.get(token.key);
    if (cached !== undefined) return cached;
    active.add(token.key);
    let value: Scalar;
    if (token.value.kind === "alias") {
      const target = required(byKey, token.value.target);
      if (target.type !== token.type || target.unit !== token.unit)
        throw new Error(`Incompatible alias: ${token.key}`);
      if (target.scope !== "shared" && target.scope !== token.scope)
        throw new Error(`Cross-theme alias: ${token.key}`);
      value = resolve(target);
      if (
        !isCollection(target.collection) ||
        !isCollection(token.collection) ||
        layers[target.collection][1] > layers[token.collection][1]
      ) {
        throw new Error(`Invalid layer dependency: ${token.key}`);
      }
    } else {
      value = token.value.value;
    }
    active.delete(token.key);
    resolved.set(token.key, value);
    return value;
  }
  for (const token of tokens) resolve(token);
  for (const theme of ["light", "dark"] as const) {
    const opposite = theme === "light" ? "dark" : "light";
    for (const [name, token] of byScope[theme]) {
      if (byScope.shared.has(name))
        throw new Error(`Shared/theme conflict: ${name}`);
      const pair = required(byScope[opposite], name);
      if (
        pair.name !== token.name ||
        pair.type !== token.type ||
        pair.unit !== token.unit ||
        pair.collection.replace(/ · (Light|Dark)$/, "") !==
          token.collection.replace(/ · (Light|Dark)$/, "")
      ) {
        throw new Error(`Incompatible theme pair: ${name}`);
      }
    }
  }
  return { byScope, byKey, resolved };
}

export function cssValue(
  token: Token,
  byKey: ReadonlyMap<string, Token>,
): string {
  if (token.value.kind === "alias")
    return `var(${required(byKey, token.value.target).css})`;
  const value = token.value.value;
  if (typeof value === "number") return `${value}${token.unit ?? ""}`;
  return `color(srgb ${value.r} ${value.g} ${value.b} / ${value.a})`;
}
