import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  normalizeProgress,
  paginationBounds,
} from "../packages/ui/src/data-display/values.ts";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";

test("progress preserves supported values and defines the non-finite policy", () => {
  for (const value of [0, 25, 50, 62.5, 75, 100])
    assert.equal(normalizeProgress(value), value);
  for (const value of [NaN, Infinity, -Infinity, -0.1])
    assert.equal(normalizeProgress(value), 0);
  assert.equal(normalizeProgress(110), 100);
});

test("pagination derives bounded one-based navigation without mutating inputs", () => {
  assert.deepEqual(paginationBounds(1, 10, 21), {
    page: 1,
    pageSize: 10,
    totalPages: 3,
  });
  assert.deepEqual(paginationBounds(2, 10, 21), {
    page: 2,
    pageSize: 10,
    totalPages: 3,
  });
  assert.deepEqual(paginationBounds(5, 10, 21), {
    page: 3,
    pageSize: 10,
    totalPages: 3,
  });
  assert.deepEqual(paginationBounds(5, 10, 3), {
    page: 1,
    pageSize: 10,
    totalPages: 1,
  });
  assert.deepEqual(paginationBounds(1, 10, 0), {
    page: 0,
    pageSize: 10,
    totalPages: 0,
  });
  for (const invalid of [
    NaN,
    -Infinity,
    Infinity,
    2.5,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.deepEqual(paginationBounds(invalid, invalid, invalid), {
      page: 0,
      pageSize: 1,
      totalPages: 0,
    });
    assert.deepEqual(paginationBounds(invalid, 2, 12), {
      page: 1,
      pageSize: 2,
      totalPages: 6,
    });
  }
  assert.deepEqual(paginationBounds(-3, 0, 12), {
    page: 1,
    pageSize: 1,
    totalPages: 12,
  });
});

test("every active mapping resolves its geometry, story and supported state", () => {
  const map = JSON.parse(
    readFileSync(
      new URL("../docs/reviews/DEV-02.3-figma-map.json", import.meta.url),
    ),
  );
  const stories = readFileSync(
    new URL("../apps/storybook/src/data-display.stories.tsx", import.meta.url),
    "utf8",
  );
  const counts = {};
  const ids = new Set();
  for (const variant of map.variants) {
    assert.ok(!ids.has(variant.id), variant.id);
    ids.add(variant.id);
    counts[variant.status] = (counts[variant.status] ?? 0) + 1;
    assert.ok(map.geometry[variant.id], variant.id);
    if (variant.status === "ACTIVE") {
      const name = variant.story
        .split("--")[1]
        .split("-")
        .map((part) => part[0].toUpperCase() + part.slice(1))
        .join("");
      assert.ok(stories.includes(`export const ${name} =`), variant.story);
      assert.ok(variant.component && variant.css && variant.props, variant.id);
      assert.doesNotMatch(
        variant.family + " " + variant.state,
        /\b(?:Finance|Payment|Payments)\b/,
      );
    } else {
      assert.equal(variant.story, undefined);
    }
  }
  assert.deepEqual(counts, map.counts);
  assert.ok(
    map.references.some(
      ({ id, status }) => id === "8:11531" && status === "MISSING_REFERENCE",
    ),
  );
});

test("Data Display dictionaries have the same set of nonempty keys", () => {
  assert.deepEqual(
    Object.keys(ru.dataDisplay).sort(),
    Object.keys(ky.dataDisplay).sort(),
  );
  for (const [key, ruText] of Object.entries(ru.dataDisplay)) {
    assert.ok(ruText.trim() && ky.dataDisplay[key].trim(), key);
  }
});
