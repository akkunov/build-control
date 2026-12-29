import test from "node:test";
import assert from "node:assert/strict";
import {
  assignmentKey,
  clearReports,
  reportKey,
  selectReportScope,
} from "../apps/web/src/app/brigades/queue.ts";

test("AT-45: isolate tab drafts on tenant and identity changes and clear on logout", () => {
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  const storage = {
    theme: "dark",
    removeItem(key) {
      delete this[key];
    },
  };
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: storage,
  });
  try {
    const first = reportKey("actor", "org", "crew", "task");
    const other = reportKey("actor", "org2", "crew", "task");
    const different = reportKey("actor2", "org", "crew", "task");
    const plan = assignmentKey("actor", "org", "project", "line");
    assert.notEqual(plan, reportKey("actor", "org", "project", "line"));
    storage[plan] = "draft";
    storage[first] = "a";
    storage[other] = "b";
    storage[different] = "c";
    selectReportScope("actor", "org");
    assert.equal(storage[plan], "draft");
    assert.equal(storage[first], "a");
    assert.equal(storage[other], undefined);
    assert.equal(storage[different], undefined);
    selectReportScope("actor", "org2");
    assert.equal(storage[plan], undefined);
    assert.equal(storage[first], undefined);
    storage[other] = "d";
    clearReports();
    assert.equal(storage[other], undefined);
    assert.equal(storage.theme, "dark");
  } finally {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
