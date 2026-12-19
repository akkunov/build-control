import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IntlMessageFormat } from "intl-messageformat";
import { catalog as ru } from "./src/dictionaries/ru.ts";
import { catalog as ky } from "./src/dictionaries/ky.ts";
import {
  resolveLanguage,
  localeByLanguage,
  businessTimeZone,
} from "./src/locale.ts";
import { getTranslator } from "./src/messages.ts";
import { localeFormatters } from "./src/formatters.ts";

function argumentsOf(pattern) {
  const signature = new Set();
  function collect(elements) {
    for (const element of elements) {
      if (element.type >= 1 && element.type <= 6)
        signature.add(`${element.type}:${element.value}`);
      if ("options" in element) {
        for (const option of Object.values(element.options))
          collect(option.value);
      }
    }
  }
  collect(new IntlMessageFormat(pattern).getAst());
  return [...signature].sort();
}

test("catalogs match namespaces, keys and ICU parameters and contain nonempty text", () => {
  assert.deepEqual(Object.keys(ru).sort(), Object.keys(ky).sort());
  assert.deepEqual(Object.keys(ru).sort(), [
    "access",
    "accessibility",
    "accountant",
    "admin",
    "auth",
    "common",
    "controls",
    "dataDisplay",
    "design",
    "director",
    "errors",
    "navigation",
    "notifications",
    "overlay",
    "projects",
    "reports",
    "statuses",
    "validation",
  ]);
  for (const namespace of Object.keys(ru)) {
    assert.deepEqual(
      Object.keys(ru[namespace]).sort(),
      Object.keys(ky[namespace]).sort(),
    );
    for (const key of Object.keys(ru[namespace])) {
      const messages = [ru[namespace][key], ky[namespace][key]];
      assert.ok(messages.every((text) => text.trim().length));
      assert.deepEqual(
        argumentsOf(messages[0]),
        argumentsOf(messages[1]),
        `${namespace}.${key}`,
      );
    }
  }
});

test("language negotiation prioritizes stored preference then supported browser language then Russian", () => {
  assert.equal(resolveLanguage("ky", "ru-RU"), "ky");
  assert.equal(resolveLanguage("en", "en-US,ky-KG;q=0.8,ru;q=0.5"), "ky");
  assert.equal(resolveLanguage(null, "ky;q=0,ru;q=0.7"), "ru");
  assert.equal(resolveLanguage(null, "de,zh"), "ru");
  assert.equal(resolveLanguage(null, "ky;q=bogus"), "ru");
  assert.equal(resolveLanguage(null, "KY-kg"), "ky");
  assert.equal(resolveLanguage(null, null), "ru");
});

test("ICU inflection, missing keys, Unicode and plaintext interpolation", async () => {
  const russian = await getTranslator("ru", "common");
  const kyrgyz = await getTranslator("ky", "common");
  for (const [count, expected] of [
    [1, "1 элемент"],
    [2, "2 элемента"],
    [5, "5 элементов"],
    [21, "21 элемент"],
  ]) {
    assert.equal(await russian("itemCount", { count }), expected);
    assert.equal(await kyrgyz("itemCount", { count }), `${count} элемент`);
  }
  await assert.rejects(
    () => kyrgyz("missing"),
    /Missing translation: common.missing/,
  );
  await assert.rejects(() => kyrgyz("__proto__"), /Missing translation/);
  const text = "Ө ө Ү ү Ң ң <img src=x onerror=alert(1)> {count}";
  const message = await kyrgyz("greeting", { name: text });
  assert.equal(message, `Саламатсызбы, ${text}!`);
  const webRequire = createRequire(
    new URL("../../apps/web/package.json", import.meta.url),
  );
  const { createElement } = webRequire("react");
  const { renderToStaticMarkup } = webRequire("react-dom/server");
  const markup = renderToStaticMarkup(createElement("span", null, message));
  assert.match(markup, /Ө ө Ү ү Ң ң &lt;img/);
  assert.doesNotMatch(markup, /<img/);
});

test("Node Intl supports both locales, exact KGS and Bishkek date boundaries", () => {
  const locales = Object.values(localeByLanguage);
  console.log(`Node ${process.version}, ICU ${process.versions.icu}`);
  for (const Constructor of [
    Intl.NumberFormat,
    Intl.DateTimeFormat,
    Intl.RelativeTimeFormat,
    Intl.PluralRules,
  ]) {
    assert.deepEqual(Constructor.supportedLocalesOf(locales), locales);
  }
  for (const [language, locale] of Object.entries(localeByLanguage)) {
    const fmt = localeFormatters(language);
    const value = "9007199254740993.123456";
    assert.match(
      fmt.currency(value).replace(/\s/g, ""),
      /9007199254740993[.,]123456/,
    );
    assert.equal(
      fmt.currency("100"),
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: "KGS",
      }).format(100),
    );
    assert.throws(() => fmt.currency(9007199254740993), RangeError);
    assert.throws(() => fmt.currency("1.000000000000000000001"), RangeError);
    assert.equal(
      fmt.integer(9007199254740993n).replace(/\s/g, ""),
      "9007199254740993",
    );
    assert.throws(() => fmt.integer(1.5), RangeError);
    assert.equal(
      fmt.decimal("1.25"),
      new Intl.NumberFormat(locale).format(1.25),
    );
    assert.equal(
      fmt.percent(0.25),
      new Intl.NumberFormat(locale, { style: "percent" }).format(0.25),
    );
    const timestamp = new Date("2026-12-10T20:30:00Z");
    assert.equal(
      fmt.date(timestamp),
      new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeZone: businessTimeZone,
      }).format(timestamp),
    );
    assert.match(fmt.dateTime(timestamp), /02:30/);
    assert.equal(fmt.time(timestamp), "02:30");
    assert.equal(
      fmt.relativeTime(-1, "day"),
      new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
        -1,
        "day",
      ),
    );
    assert.equal(fmt.pluralCategory(2), language === "ru" ? "few" : "other");
  }
});

test("hardcoded JSX detection reports visible literals and ignores machine attributes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "bc-ui-"));
  try {
    const file = join(directory, "fixture.tsx");
    await writeFile(
      file,
      '<button data-role="entry" aria-label="Пуск">{ok ? "Ready" : t("pending")}</button>',
    );
    const result = spawnSync(
      process.execPath,
      ["scripts/check-ui-translations.mjs", directory],
      { encoding: "utf8" },
    );
    assert.equal(result.status, 1);
    assert.equal(result.stderr.match(/fixture\.tsx:1/g)?.length, 2);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
