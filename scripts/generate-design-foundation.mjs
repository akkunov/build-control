import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { format } from "prettier";
import { SaxesParser } from "saxes";
import { loadHandoff } from "../packages/design-tokens/generate.mjs";
import { localeFormatters } from "../packages/i18n/src/formatters.ts";

const root = new URL("../", import.meta.url);
const svgNamespace = "http://www.w3.org/2000/svg";
const iconDirectory = new URL("design/figma/assets/icons/", root);
const displayFontFallback = "system-ui, sans-serif";
const textCases = {
  ORIGINAL: "none",
  UPPER: "uppercase",
  LOWER: "lowercase",
  TITLE: "capitalize",
};

function number(value) {
  assert.ok(Number.isFinite(value));
  return value;
}

function length({ value, unit }, property) {
  if (unit === "AUTO" && property === "line-height") return "normal";
  if (unit === "PIXELS") return number(value) + "px";
  if (unit === "PERCENT")
    return property === "letter-spacing"
      ? number(value) / 100 + "em"
      : number(value) + "%";
  throw new Error("Unknown Figma unit for " + property + ": " + unit);
}

export async function typography() {
  const entries = [];
  for (const source of ["auth", "director"]) {
    const path = "raw/" + source + "/styles.json";
    const styles = JSON.parse(
      await readFile(new URL("design/figma/" + path, root), "utf8"),
    );
    for (const style of styles.filter(({ type }) => type === "TEXT")) {
      const {
        id,
        name,
        fontName,
        fontSize,
        lineHeight,
        letterSpacing,
        paragraphSpacing,
        textCase,
      } = style;
      const slug = name
        .toLowerCase()
        .replace(/^bc \/ type \/ /, "")
        .replace(/[^a-z0-9]+/g, "-");
      assert.match(fontName.family, /^[\w -]+$/);
      assert.ok(Object.hasOwn(textCases, textCase));
      assert.equal(fontName.variationSettings.slnt, 0);
      const weight = number(fontName.variationSettings.wght);
      assert.equal(
        weight,
        { Regular: 400, Medium: 500, "Semi Bold": 600, Bold: 700 }[
          fontName.style
        ],
      );
      entries.push({
        id,
        name,
        source,
        path,
        fontName,
        fontSize,
        lineHeight,
        letterSpacing,
        paragraphSpacing,
        textCase,
        className: "bc-type-" + source + "-" + slug,
        css: {
          "font-family":
            JSON.stringify(fontName.family) + ", " + displayFontFallback,
          "font-weight": weight,
          "font-optical-sizing": "none",
          "font-size": number(fontSize) + "px",
          "line-height": length(lineHeight, "line-height"),
          "letter-spacing": length(letterSpacing, "letter-spacing"),
          "--bc-paragraph-spacing": number(paragraphSpacing) + "px",
          "text-transform": textCases[textCase],
        },
      });
    }
  }
  assert.equal(
    new Set(entries.map(({ className }) => className)).size,
    entries.length,
  );
  return entries;
}

export function readIcon(svg) {
  const parser = new SaxesParser({ xmlns: true });
  const paths = [];
  const stack = [];
  let viewBox;
  const unsupported = () => {
    throw new Error("Unsupported SVG content");
  };
  for (const event of ["doctype", "processinginstruction", "cdata"])
    parser.on(event, unsupported);
  parser.on("text", (text) => assert.equal(text.trim(), ""));
  parser.on("opentag", ({ local, uri, attributes }) => {
    assert.equal(uri, svgNamespace);
    const attrs = Object.fromEntries(
      Object.values(attributes).map(({ name, value }) => [name, value]),
    );
    const parent = stack.at(-1);
    const allow = (names) =>
      assert.ok(Object.keys(attrs).every((name) => names.includes(name)));
    if (local === "svg" && parent === undefined) {
      allow(["xmlns", "width", "height", "viewBox", "fill"]);
      assert.deepEqual(
        [attrs.width, attrs.height, attrs.viewBox, attrs.fill],
        ["24", "24", "0 0 24 24", "none"],
      );
      viewBox = attrs.viewBox;
    } else if (local === "g" && (parent === "svg" || parent === "g")) {
      allow(["id"]);
    } else if (local === "path" && (parent === "svg" || parent === "g")) {
      allow([
        "id",
        "d",
        "stroke",
        "stroke-width",
        "stroke-linecap",
        "stroke-linejoin",
      ]);
      assert.match(attrs.d, /^[Mm][MmZzLlHhVvCcSsQqTtAa0-9eE+.,\s-]+$/);
      assert.equal(attrs.stroke, "#596B80");
      assert.match(attrs["stroke-width"], /^\d+(\.\d+)?$/);
      assert.ok(["round", "square", "butt"].includes(attrs["stroke-linecap"]));
      assert.ok(["round", "bevel", "miter"].includes(attrs["stroke-linejoin"]));
      paths.push({
        d: attrs.d,
        width: attrs["stroke-width"],
        cap: attrs["stroke-linecap"],
        join: attrs["stroke-linejoin"],
      });
    } else {
      unsupported();
    }
    stack.push(local);
  });
  parser.on("closetag", () => stack.pop());
  parser.write(svg).close();
  assert.ok(viewBox && paths.length > 0);
  return { viewBox, paths };
}

export async function icons() {
  const files = (await readdir(iconDirectory)).sort();
  assert.equal(files.length, 122);
  return Promise.all(
    files.map(async (file) => {
      assert.match(file, /^[a-z0-9]+(?:-[a-z0-9]+)*\.svg$/);
      const bytes = await readFile(new URL(file, iconDirectory));
      return {
        name: file.slice(0, -4),
        ...readIcon(bytes.toString("utf8")),
        source: "assets/icons/" + file,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      };
    }),
  );
}

async function generate() {
  await loadHandoff();
  const [types, glyphs] = await Promise.all([typography(), icons()]);
  const banner = "Generated by pnpm design:generate from verified HANDOFF.";
  const typeCss = types
    .map(
      ({ className, css }) =>
        "." +
        className +
        " {\n" +
        Object.entries(css)
          .map(([key, value]) => "  " + key + ": " + value + ";")
          .join("\n") +
        "\n}",
    )
    .join("\n\n");
  const identifier = (name) => "icon_" + name.replaceAll("-", "_");
  assert.equal(
    new Set(glyphs.map(({ name }) => identifier(name))).size,
    glyphs.length,
  );
  const controlIcons = new Set([
    "check",
    "chevron-down",
    "circle-alert",
    "copy",
    "download",
    "loader-circle",
    "lock",
    "minus",
    "plus",
  ]);
  const controls = glyphs.filter(({ name }) => controlIcons.has(name));
  assert.equal(controls.length, controlIcons.size);
  const declaration = (glyph) =>
    "export const " +
    identifier(glyph.name) +
    " = " +
    JSON.stringify(glyph) +
    " as const;";
  const registry = glyphs
    .filter(({ name }) => !controlIcons.has(name))
    .map(declaration)
    .join("\n");
  const outputs = [
    [
      "apps/storybook/src/currency-example.generated.ts",
      "// Generated by pnpm design:generate using Node Intl.\nexport const currencyExample = " +
        JSON.stringify({
          ru: localeFormatters("ru").currency("9007199254740993.17"),
          ky: localeFormatters("ky").currency("9007199254740993.17"),
        }) +
        " as const;",
      "typescript",
    ],
    [
      "packages/design-tokens/typography.mts",
      "// " +
        banner +
        "\nexport const typography = " +
        JSON.stringify(types) +
        " as const;",
      "typescript",
    ],
    [
      "packages/design-tokens/typography.css",
      "/* " + banner + " */\n" + typeCss,
      "css",
    ],
    [
      "packages/ui/src/control-icons.generated.ts",
      "// " + banner + "\n" + controls.map(declaration).join("\n"),
      "typescript",
    ],
    [
      "packages/ui/src/icons.generated.ts",
      "// " +
        banner +
        "\nexport const iconNames = " +
        JSON.stringify(glyphs.map(({ name }) => name)) +
        " as const;\n" +
        registry +
        "\nexport { " +
        controls.map(({ name }) => identifier(name)).join(", ") +
        ' } from "./control-icons.generated";',
      "typescript",
    ],
  ];
  for (const [path, content, parser] of outputs) {
    const url = new URL(path, root);
    const formatted = await format(content, { parser });
    if (process.argv.includes("--check")) {
      assert.ok(
        (await readFile(url, "utf8")).replaceAll("\r\n", "\n") === formatted,
        path + " is stale",
      );
    } else {
      await writeFile(url, formatted);
    }
  }
  console.log(
    types.length +
      " TEXT mappings; " +
      glyphs.length +
      " SVGs; HANDOFF SHA-256 verified",
  );
}

if (process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url))
  await generate();
