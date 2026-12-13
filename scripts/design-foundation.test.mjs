import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { typography, icons, readIcon } from "./generate-design-foundation.mjs";
import {
  parseThemePreference,
  resolveTheme,
  themeBootstrap,
} from "../packages/ui/src/theme.ts";
import { runInNewContext } from "node:vm";

test("maps every source style and its provenance with exact values", async () => {
  const output = await typography();
  assert.equal(output.length, 34);
  for (const document of ["auth", "director"]) {
    const raw = JSON.parse(
      await readFile(
        new URL(
          "../design/figma/raw/" + document + "/styles.json",
          import.meta.url,
        ),
      ),
    );
    const expected = raw.filter((style) => style.type === "TEXT");
    const styles = output.filter((style) => style.source === document);
    assert.deepEqual(
      styles.map((style) => style.id),
      expected.map((style) => style.id),
    );
    for (const [index, style] of styles.entries()) {
      const source = expected[index];
      assert.equal(style.css["font-size"], source.fontSize + "px");
      assert.equal(
        style.css["font-weight"],
        source.fontName.variationSettings.wght,
      );
      assert.equal(
        style.css["line-height"],
        source.lineHeight.unit === "AUTO"
          ? "normal"
          : source.lineHeight.value + "px",
      );
      assert.equal(
        style.css["letter-spacing"],
        source.letterSpacing.unit === "PERCENT"
          ? source.letterSpacing.value / 100 + "em"
          : source.letterSpacing.value + "px",
      );
      assert.equal(
        style.css["--bc-paragraph-spacing"],
        source.paragraphSpacing + "px",
      );
    }
  }
});

test("validates all 122 SVGs, dimensions, unique names and source checksums", async () => {
  const sums = JSON.parse(
    await readFile(new URL("../design/figma/SHA256SUMS.json", import.meta.url)),
  );
  const output = await icons();
  assert.equal(new Set(output.map(({ name }) => name)).size, 122);
  for (const icon of output) {
    assert.equal(icon.sha256, sums[icon.source]);
    assert.equal(icon.viewBox, "0 0 24 24");
  }
});

test("rejects scripts, external references, handlers, style, transforms and doctype", () => {
  const svg = (body) =>
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">' +
    body +
    "</svg>";
  for (const body of [
    "<script/>",
    '<image href="https://example.invalid/image"/>',
    '<g onclick="unexpected()"/>',
    '<g style="fill:red"/>',
    '<g transform="scale(2)"/>',
  ])
    assert.throws(() => readIcon(svg(body)));
  assert.throws(() => readIcon("<!DOCTYPE svg>" + svg("<g/>")));
});

test("theme validation and pre-hydration script use resolved preferences", () => {
  assert.equal(parseThemePreference("unknown"), "system");
  for (const preference of ["system", "light", "dark"]) {
    for (const dark of [false, true]) {
      const dataset = {
        themePreference: preference,
        theme: resolveTheme(preference, false),
      };
      runInNewContext(themeBootstrap, {
        document: { documentElement: { dataset } },
        matchMedia: () => ({ matches: dark }),
      });
      assert.equal(dataset.theme, resolveTheme(preference, dark));
    }
  }
});
