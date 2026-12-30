import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isShellRole,
  visibleNavigation,
} from "../apps/web/src/widgets/shell/navigation.ts";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";

import {
  isSupplyView,
  isTransferView,
  supplySections,
  transferViews,
} from "../apps/web/src/widgets/shell/supply-routes.ts";
import { transferLabels } from "../apps/web/src/app/storage/transfers/labels.ts";
import { inventoryLabels } from "../apps/web/src/app/storage/inventory/labels.ts";

const warehouse =
  "home catalog stock receipts requests issue transfers " +
  "quarantine equipment inventory reports";
const expected = {
  DIR: "home projects teams exceptions warehouses reports settings audit",
  ENG: "home projects work acceptance defects materials teams reports powers",
  BRG: "home tasks submissions materials tools results notifications profile",
  WH: warehouse,
};

test("BUS-05 role menus have only localized operational sections", () => {
  const keys = Object.keys(ru.navigation);
  const grants = new Set([...keys, "finance", "payroll"]);
  const paths = new Set();
  for (const [role, list] of Object.entries(expected)) {
    assert.ok(isShellRole(role));
    const menu = visibleNavigation(role, grants);
    assert.deepEqual(
      menu.map((item) => item.key),
      list.split(" "),
    );
    for (const { key, href } of menu) {
      const base = "/" + role.toLowerCase();
      assert.equal(href, key === "home" ? base : base + "/" + key);
      assert.ok(!paths.has(href));
      paths.add(href);
      for (const catalog of [ru, ky]) {
        assert.ok(catalog.navigation[role].trim());
        assert.ok(catalog.navigation[key].trim());
      }
    }
    assert.deepEqual(visibleNavigation(role, new Set()), []);
  }
  assert.equal(paths.size, 36);
});

test("unknown roles and unrelated grants do not add links", () => {
  const grants = new Set(["audit", "tasks", "payroll", "tasks/../audit"]);
  const unknown = [null, undefined, "ACC", "constructor", "__proto__", {}];
  for (const value of unknown) {
    assert.deepEqual(visibleNavigation(value, grants), []);
  }
  assert.deepEqual(visibleNavigation("ENG", grants), []);
  assert.deepEqual(visibleNavigation("BRG", grants), [
    { key: "tasks", href: "/brg/tasks" },
  ]);
});

test("OPS-15–18: direct supply links respect the role and preserve the selected tenant", () => {
  const roleViews = {
    DIR: [],
    ENG: [],
    BRG: ["tools"],
    WH: ["transfers", "quarantine", "equipment"],
  };
  for (const [role, expected] of Object.entries(roleViews)) {
    for (const lang of ["ru", "ky"]) {
      const sections = supplySections(role, "a b", lang);
      const visible = sections.filter((x) =>
        Object.hasOwn(transferViews, x.key),
      );
      assert.deepEqual(
        visible.map((x) => x.key),
        expected,
      );
      for (const item of visible) {
        assert.equal(item.href, "/storage?tenant=a%20b&view=" + item.key);
        assert.ok(item.label.trim());
        assert.equal(isSupplyView(item.key) && isTransferView(item.key), true);
      }
    }
  }
  for (const bad of ["__proto__", "constructor", "unknown", "tools#handover"])
    assert.equal(isSupplyView(bad), false);
});
test("OPS-19: the inventory shortcut belongs to the keeper", () => {
  assert.equal(isSupplyView("inventory"), true);
  assert.equal(isTransferView("inventory"), false);
  for (const lang of ["ru", "ky"]) {
    for (const role of ["WH", "DIR", "BRG", "ENG"]) {
      const matches = supplySections(role, "a b", lang).filter(
        (x) => x.key === "inventory",
      );
      assert.equal(matches.length, role === "WH" ? 1 : 0);
      if (role === "WH") {
        assert.equal(matches[0].href, "/storage?tenant=a%20b&view=inventory");
        assert.ok(matches[0].label.trim());
      }
    }
  }
});
test("OPS-19: inventory copy is available for both locales", () => {
  assert.deepEqual(
    Object.keys(inventoryLabels.ky).sort(),
    Object.keys(inventoryLabels.ru).sort(),
  );
  for (const d of Object.values(inventoryLabels))
    for (const text of Object.values(d)) assert.ok(text.trim());
});
test("Transfer dictionary keys and values are present in both languages", () => {
  assert.deepEqual(
    Object.keys(transferLabels.ky).sort(),
    Object.keys(transferLabels.ru).sort(),
  );
  for (const d of Object.values(transferLabels))
    for (const text of Object.values(d)) assert.ok(text.trim());
});
