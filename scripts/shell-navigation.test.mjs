import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isShellRole,
  visibleNavigation,
} from "../apps/web/src/widgets/shell/navigation.ts";
import { catalog as ru } from "../packages/i18n/src/dictionaries/ru.ts";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";

const warehouse =
  "home catalog stock receipts requests issue transfers " +
  "quarantine equipment inventory reports";
const expected = {
  DIR: "home projects teams exceptions warehouses reports settings audit",
  ENG: "home projects work acceptance defects materials teams reports",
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
  assert.equal(paths.size, 35);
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
