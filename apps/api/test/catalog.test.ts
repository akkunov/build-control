import assert from "node:assert/strict";
import { test } from "node:test";
import {
  validQuantity,
  isPiece,
  type Basis,
} from "../src/modules/catalog/quantity.js";
import { catalogCommand } from "@build-control/contracts/access";
import { createHash, randomUUID } from "node:crypto";
import { fillQuery, fillCommand } from "@build-control/contracts/access";
import {
  planFill,
  type Request,
  type Existing,
} from "../src/modules/catalog/fill.js";
import {
  groups,
  edition as workEdition,
} from "../src/modules/projects/work-library/index.js";
import {
  items,
  byCode,
  sections,
  filterLibrary,
  normalizeLabel,
  edition,
} from "../src/modules/catalog/library/index.js";
import { units } from "../src/modules/catalog/library/model.js";

const blank: Existing = { units: [], categories: [], entries: [] };
test("OPS-02/08: every approved section can populate a new organization in both languages", () => {
  for (const language of ["ru", "ky"] as const) {
    for (const work of [false, true]) {
      const input = fillQuery.parse({
        tenantId: randomUUID(),
        language,
        skip: [],
        target: work
          ? { kind: "WORKS", projectId: randomUUID() }
          : { kind: "MATERIALS" },
        source: {
          kind: "SECTIONS",
          edition: work ? workEdition : edition,
          sections: (work ? groups : sections).map((g) => g.code),
        },
      });
      const plan = planFill(input, blank);
      assert.ok(plan);
      assert.deepEqual(plan.totals, {
        added: work ? 945 : 5614,
        skipped: 0,
        units: work ? 6 : 14,
        categories: work ? 0 : 100,
      });
      const workbook: Request = {
        ...input,
        source: {
          kind: "EXCEL",
          rows: plan.preview.rows.map(
            ({
              line,
              code,
              label,
              labelKy,
              category,
              symbol,
              usageType,
              trackingMode,
            }) => ({
              line,
              code,
              label,
              labelKy,
              category,
              symbol,
              usageType,
              trackingMode,
            }),
          ),
        },
      };
      assert.deepEqual(planFill(workbook, blank)?.totals, plan.totals);
      assert.equal(
        planFill(
          {
            ...input,
            source: { kind: "SECTIONS", edition, sections: ["missing"] },
          },
          blank,
        ),
        undefined,
      );
      assert.equal(
        planFill(
          {
            ...input,
            source: { kind: "SECTIONS", edition: "old", sections: ["W01"] },
          },
          blank,
        ),
        undefined,
      );
      assert.equal(
        fillQuery.safeParse({ ...input, actorId: randomUUID() }).success,
        false,
      );
      assert.equal(
        fillCommand.safeParse({
          ...input,
          commandKey: randomUUID(),
          digest: "invalid",
        }).success,
        false,
      );
    }
  }
});
test("stage 27 sections can be added independently without replacing renamed or archived company data", () => {
  const selected: Request = {
    tenantId: randomUUID(),
    language: "ky",
    target: { kind: "MATERIALS" },
    source: { kind: "SECTIONS", edition, sections: ["siteworks"] },
    skip: [],
  };
  const existing: Existing = {
    categories: [{ id: "site", name: "Подготовка участка и дренаж" }],
    units: [{ id: "metres", symbol: "м", scale: 3 }],
    entries: [
      {
        id: "edited",
        code: "siteworks.notice",
        label: "Custom sign",
        labelKy: null,
        active: true,
        version: 2,
      },
      {
        id: "old",
        code: "siteworks.slab",
        label: "Archived slab",
        labelKy: null,
        active: false,
        version: 4,
      },
    ],
  };
  const before = structuredClone(existing);
  const plan = planFill(selected, existing);
  assert.ok(plan);
  assert.equal(plan.totals.categories, 0);
  assert.equal(plan.totals.added, 18);
  assert.equal(plan.totals.skipped, 2);
  assert.equal(
    plan.preview.rows.find((r) => r.code === "siteworks.notice")?.state,
    "EXISTS",
  );
  assert.equal(
    plan.preview.rows.find((r) => r.code === "siteworks.slab")?.state,
    "INACTIVE",
  );
  const drain = plan.additions.find((x) => x.row.code === "siteworks.bare");
  assert.equal(drain?.unitId, "metres");
  assert.equal(drain?.categoryId, "site");
  assert.ok(plan.additions.every((x) => x.row.code.startsWith("siteworks.")));
  assert.deepEqual(existing, before);
  assert.equal(
    planFill(
      {
        ...selected,
        source: {
          kind: "SECTIONS",
          edition: "2027.01",
          sections: ["siteworks"],
        },
      },
      existing,
    ),
    undefined,
  );
});
test("OPS-08: alternative duplicate, generated key, bilingual aliases, invalid basis and precise units", () => {
  const first = {
    line: 2,
    code: "",
    label: " Прут Ø12,5 х 30 ",
    labelKy: "Чыбык",
    symbol: "кг",
    category: "Тест",
    usageType: "CONSUMABLE",
    trackingMode: "QUANTITY",
  };
  const query = fillQuery.parse({
    tenantId: randomUUID(),
    target: { kind: "MATERIALS" },
    language: "ru",
    skip: [],
    source: {
      kind: "EXCEL",
      rows: [
        first,
        {
          ...first,
          line: 3,
          label: "ПРУТ 12.5×30",
          labelKy: "Экинчи",
          code: "alt",
        },
        { ...first, line: 4, label: "", labelKy: "" },
        { ...first, line: 5, usageType: "INVALID" },
        { ...first, line: 6, code: items[0]?.code },
        { ...first, line: 7, label: "Тара", labelKy: "", symbol: "???" },
        {
          ...first,
          line: 8,
          label: "Другое",
          labelKy: "",
          symbol: "Килограмм",
        },
        { ...first, line: 9, label: "Иное", labelKy: "я".repeat(161) },
      ],
    },
  });
  const plan = planFill(query, blank);
  assert.ok(plan);
  assert.match(plan.preview.rows[0]?.code ?? "", /^EX-[0-9a-f]{32}$/);
  assert.deepEqual(
    plan.preview.rows.map((r) => r.state),
    [
      "NEW",
      "DUPLICATE",
      "REQUIRED",
      "BASIS",
      "RESERVED",
      "UNIT",
      "NEW",
      "LENGTH",
    ],
  );
  assert.equal(plan.preview.rows[1]?.match, "2");
  assert.deepEqual(plan.totals, {
    added: 2,
    skipped: 6,
    categories: 1,
    units: 1,
  });
  const choice = planFill({ ...query, skip: [2] }, blank);
  assert.equal(choice?.preview.rows[1]?.state, "NEW");
  assert.notEqual(choice?.preview.digest, plan.preview.digest);
  assert.equal(planFill({ ...query, skip: [1] }, blank), undefined);
  assert.equal(planFill({ ...query, skip: [2, 2] }, blank), undefined);
  if (query.source.kind === "EXCEL")
    assert.equal(
      planFill(
        {
          ...query,
          source: {
            kind: "EXCEL",
            rows: [...query.source.rows, ...query.source.rows],
          },
        },
        blank,
      ),
      undefined,
    );
  const prior: Existing = {
    ...blank,
    units: [{ id: randomUUID(), symbol: "кг", scale: 1 }],
    entries: [
      {
        id: randomUUID(),
        code: "ALT",
        active: false,
        version: 3,
        label: "Старый",
        labelKy: null,
      },
      {
        id: randomUUID(),
        code: null,
        active: true,
        version: 2,
        label: "чыбык",
        labelKy: null,
      },
    ],
  };
  const check = planFill(query, prior);
  assert.equal(check?.preview.rows[0]?.state, "NAME");
  assert.equal(check?.preview.rows[1]?.state, "INACTIVE");
  assert.equal(check?.preview.rows[6]?.state, "UNIT");
  assert.equal(
    planFill(query, {
      ...blank,
      categories: [
        { id: "a", name: "Тест" },
        { id: "b", name: "ТЕСТ" },
      ],
    })?.preview.rows[0]?.state,
    "CATEGORY",
  );
});

test("OPS-08: approved library ranges, unique bilingual cards and invariant specifications", () => {
  assert.equal(edition, "2027.01.2");
  assert.equal(Object.keys(units).length, 32);
  assert.equal(new Set(Object.values(units).map((u) => u.symbol)).size, 32);
  assert.equal(sections.length, 100);
  assert.equal(new Set(sections.map((s) => s.code)).size, sections.length);
  assert.equal(items.length, 5614);
  // Lock the entire prior edition, including both labels and accounting bases.
  const prior = items
    .slice(0, 5280)
    .map((x) => [
      x.code,
      x.section.code,
      x.unit.symbol,
      x.names,
      x.usageType,
      x.trackingMode,
    ]);
  assert.equal(
    createHash("sha256").update(JSON.stringify(prior)).digest("hex"),
    "6aae727791e0a7bee029ad5005ff2cab8177e8f37f0a5c4f01b453b5c9d4e4b1",
  );
  assert.equal(byCode.size, items.length);
  for (const lang of ["ru", "ky"] as const) {
    assert.equal(
      new Set(items.map((r) => normalizeLabel(r.names[lang]))).size,
      items.length,
    );
    assert.equal(
      new Set(sections.map((r) => normalizeLabel(r[lang]))).size,
      sections.length,
    );
    for (const u of Object.values(units))
      assert.ok(u[lang].trim() && u.scale >= 0 && u.scale <= 6);
    for (const s of sections) {
      assert.ok(s.items.length && s[lang].trim() && s[lang].length <= 100);
      for (const [, , ru, ky, specs] of s.items) {
        assert.equal(ru.split("#").length, specs ? 2 : 1);
        assert.equal(ky.split("#").length, specs ? 2 : 1);
      }
    }
  }
  const counts = { MATERIAL: 0, SUPPLY: 0, EQUIPMENT: 0 };
  for (const r of items) {
    counts[r.section.kind]++;
    assert.ok(r.code.length <= 100);
    assert.equal(
      r.usageType,
      r.section.kind === "EQUIPMENT" ? "RETURNABLE" : "CONSUMABLE",
    );
    if (r.trackingMode === "INDIVIDUAL")
      assert.ok(r.usageType === "RETURNABLE" && r.unit === units.pc);
    const dimensions = (s: string) => s.match(/\d+(?:[.,]\d+)?/g)?.sort();
    assert.deepEqual(dimensions(r.names.ru), dimensions(r.names.ky), r.code);
    for (const n of Object.values(r.names)) {
      assert.ok(
        n.trim() === n && n.length > 1 && n.length <= 160 && !/[#\r\n]/.test(n),
        r.code,
      );
    }
  }
  assert.deepEqual(counts, { MATERIAL: 3527, SUPPLY: 1323, EQUIPMENT: 764 });
});
test("OPS-08: codes are independent of translation, spelling of dimensions and order", () => {
  const codes = (query: string) => filterLibrary({ query }).map((r) => r.code);
  assert.ok(codes("арматура А500С 12 мм").includes("reinforcement.a500.12"));
  assert.deepEqual(
    codes("арматура A500C 12 мм"),
    codes("арматура А500С 12 мм"),
  );
  assert.deepEqual(codes("бетон M300"), codes("бетон М300"));
  assert.ok(codes("reinforcement.a500.12").includes("reinforcement.a500.12"));
  assert.deepEqual(codes("600 x 300 х 200 газоблок"), [
    "masonry.aerated.600×300×200",
  ]);
  assert.deepEqual(
    codes("гипсокартон 2500х1200х12.5"),
    codes("ГИПСОКАРТОН 2500×1200×12,5"),
  );
  assert.deepEqual(codes("бетону м300"), [
    "concrete.ready.300",
    "concrete.sand.300",
  ]);
  assert.deepEqual(codes("М300 кум бетону"), ["concrete.sand.300"]);
  assert.equal(
    filterLibrary({ kind: "SUPPLY", category: "concrete" }).length,
    0,
  );
});
const kg: Basis = { symbol: "кг", scale: 3, trackingMode: "QUANTITY" };
test("OPS-08: decimal quantities keep unit precision without binary conversion", () => {
  for (const n of ["0", "0.125", "1234567890123456789.999"])
    assert.ok(validQuantity(n, kg));
  for (const n of ["-1", "0.0001", "3,25", "1e3", "NaN", " 1", "01", "1.", ""])
    assert.equal(validQuantity(n, kg), false);
});
test("OPS-08: pieces and individual items require whole quantities even with legacy fractional scale", () => {
  for (const symbol of ["шт", "ШТ.", "штука", "штук", "даана"]) {
    assert.ok(isPiece(symbol));
    assert.equal(validQuantity("0.1", { ...kg, symbol }), false);
  }
  assert.ok(validQuantity("2", { ...kg, trackingMode: "INDIVIDUAL" }));
  assert.equal(
    validQuantity("2.001", { ...kg, trackingMode: "INDIVIDUAL" }),
    false,
  );
});
test("OPS-08: catalog rejects client stock, actor and unit changes", () => {
  const edit = {
    kind: "EDIT",
    id: randomUUID(),
    categoryId: randomUUID(),
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    expectedVersion: 1,
    name: "Дрель",
  };
  assert.ok(catalogCommand.safeParse(edit).success);
  for (const extra of [
    { unitId: randomUUID() },
    { quantity: "2" },
    { actorId: randomUUID() },
    { trackingMode: "QUANTITY" },
    { sku: "A" },
    { usageType: "CONSUMABLE" },
  ])
    assert.equal(
      catalogCommand.safeParse({ ...edit, ...extra }).success,
      false,
    );
});
