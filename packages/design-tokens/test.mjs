import assert from "node:assert/strict";
import { test } from "node:test";
import { cssValue, validate } from "./graph.mts";
import { loadHandoff, render } from "./generate.mjs";
import { tokens, tokenVar } from "./tokens.mts";

const handoff = await loadHandoff();

test("AUTH matches all Director semantic variables and generated TypeScript", () => {
  assert.equal(handoff.director.length, 239);
  assert.deepEqual(tokens, handoff.auth);
  assert.deepEqual(handoff.counts, {
    collections: 7,
    variables: 239,
    color: 197,
    float: 42,
    css: 170,
    pairs: 69,
    aliases: 138,
  });
  for (const token of tokens)
    assert.equal(tokenVar(token.css), `var(${token.css})`);
});

test("every alias stays a CSS link and resolves to the source value in its theme", async () => {
  const { "tokens.css": css } = await render(handoff);
  const declarations = new Map();
  for (const [, selector, body] of css.matchAll(
    /^([^\n][^{\n]*(?:\n[^\n][^{\n]*)?) \{\n([^}]+)\}/gm,
  )) {
    const entries = [...body.matchAll(/^  (--[a-z0-9-]+): ([^;]+);$/gm)];
    const values = new Map(
      entries.map(([, name, value]) => [
        name,
        value.replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")"),
      ]),
    );
    assert.equal(entries.length, values.size);
    declarations.set(selector, values);
  }
  const shared = declarations.get(":root");
  assert.equal(shared.size, 101);
  const { byScope, byKey, resolved } = handoff.graph;
  for (const [theme, selector] of [
    ["light", ':root:not([data-theme="dark"]),\n[data-theme="light"]'],
    ["dark", '[data-theme="dark"]'],
  ]) {
    const scoped = declarations.get(selector);
    assert.equal(scoped.size, 69);
    const cascade = new Map([...shared, ...scoped]);
    assert.equal(cascade.size, 170);
    for (const token of [
      ...byScope.shared.values(),
      ...byScope[theme].values(),
    ]) {
      const expected = resolved.get(token.key);
      let value = cascade.get(token.css);
      const visited = new Set();
      while (value?.startsWith("var(")) {
        assert.ok(!visited.has(value), value);
        visited.add(value);
        value = cascade.get(value.slice(4, -1));
      }
      if (token.value.kind === "alias") {
        const target = byKey.get(token.value.target);
        assert.equal(scoped.get(token.css), `var(${target.css})`);
      }
      if (typeof expected === "number") assert.equal(value, `${expected}px`);
      else
        assert.equal(
          value,
          `color(srgb ${expected.r} ${expected.g} ${expected.b} / ${expected.a})`,
        );
    }
  }
});

test("validation rejects duplicate names, dangling links, cycles and incompatible types or themes", () => {
  const primitives = tokens.filter(
    (token) => token.collection === "BC / Primitives",
  );
  const [first, second] = primitives;
  const alias = (token, target) => ({
    ...token,
    value: { kind: "alias", target },
  });
  const layout = tokens.find(({ type }) => type === "FLOAT");
  const themed = tokens.find(({ scope }) => scope === "dark");
  assert.throws(
    () => validate([first, { ...second, css: first.css }]),
    /Duplicate identity/,
  );
  assert.throws(
    () => validate([alias(first, "missing")]),
    /Unresolved reference/,
  );
  assert.throws(
    () => validate([alias(first, second.key), alias(second, first.key)]),
    /Cyclic alias/,
  );
  assert.throws(
    () => validate([alias(first, layout.key), layout]),
    /Incompatible alias/,
  );
  assert.throws(
    () => validate([alias(first, themed.key), themed]),
    /Cross-theme alias/,
  );
  assert.throws(
    () => validate([first, { ...themed, css: first.css, value: first.value }]),
    /Shared\/theme conflict/,
  );
  assert.throws(
    () => validate([first, { ...themed, value: first.value }]),
    /Unresolved reference/,
  );
});

test("rendering is deterministic and channel serialization retains alpha and precision", async () => {
  assert.deepEqual(await render(handoff), await render(await loadHandoff()));
  const source = tokens.find(
    ({ type, value }) => type === "COLOR" && value.kind === "literal",
  );
  assert.ok(source);
  const { r, g, b } = source.value.value;
  const a = 0.573412356789;
  const translucent = {
    ...source,
    value: { kind: "literal", value: { r, g, b, a } },
  };
  assert.equal(
    cssValue(translucent, handoff.graph.byKey),
    `color(srgb ${r} ${g} ${b} / ${a})`,
  );
});
