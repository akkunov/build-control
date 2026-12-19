import {
  validateTopology,
  type Block,
  type Floor,
  type Zone,
} from "../src/modules/projects/topology.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDraft,
  changeProject,
  holdsForemanGrant,
  type Member,
} from "../src/modules/projects/project.js";

const director: Member = {
  tenantId: "org",
  membershipId: "dir",
  active: true,
  roles: ["DIR"],
};
const first: Member = { ...director, membershipId: "a", roles: ["ENG"] };
const second: Member = { ...first, membershipId: "b" };
const input = {
  tenantId: "org",
  id: "project",
  name: "  Block A  ",
  address: null,
};
const draft = createDraft(director, input, null);
const activate = { kind: "ACTIVATE", currentForeman: null } as const;
const assign = (next: Member) => ({ kind: "ASSIGN_FOREMAN", next }) as const;

test("a director can activate without a foreman and replace a later assignment without reactivation", () => {
  const active = changeProject(draft, director, 1, activate).project;
  assert.equal(active.status, "ACTIVE");
  assert.equal(active.foremanId, null);
  assert.equal(active.name, "Block A");
  assert.equal(holdsForemanGrant(active, director), false);
  const assigned = changeProject(active, director, 2, assign(first)).project;
  const other = { ...assigned, id: "other" };
  const replacement = changeProject(assigned, director, 3, assign(second));
  assert.deepEqual(replacement.project, {
    ...active,
    foremanId: "b",
    version: 4,
  });
  assert.equal(replacement.fact.actorMembershipId, "dir");
  assert.equal(replacement.fact.previousForemanId, "a");
  assert.equal(replacement.fact.foremanId, "b");
  assert.equal(assigned.foremanId, "a");
  assert.equal(holdsForemanGrant(replacement.project, first), false);
  assert.equal(holdsForemanGrant(replacement.project, second), true);
  assert.equal(holdsForemanGrant(other, first), true);
  assert.throws(
    () => changeProject(replacement.project, director, 3, assign(first)),
    { code: "VERSION_CONFLICT" },
  );
  assert.throws(() => changeProject(active, director, 2, activate), {
    code: "INVALID_TRANSITION",
  });
});

test("assignment and activation require the same live ENG membership in this tenant", () => {
  const assigned = createDraft(director, input, first);
  for (const bad of [
    { ...first, tenantId: "foreign" },
    { ...first, active: false },
    { ...first, roles: ["WH"] },
  ]) {
    assert.throws(() => createDraft(director, input, bad), {
      code: "TARGET_UNAVAILABLE",
    });
    assert.throws(() => changeProject(assigned, director, 1, assign(bad)), {
      code: "TARGET_UNAVAILABLE",
    });
    assert.equal(holdsForemanGrant(assigned, bad), false);
  }
  for (const currentForeman of [null, second, { ...first, active: false }]) {
    assert.throws(
      () =>
        changeProject(assigned, director, 1, { ...activate, currentForeman }),
      { code: "TARGET_UNAVAILABLE" },
    );
  }
  assert.equal(
    changeProject(assigned, director, 1, { ...activate, currentForeman: first })
      .project.foremanId,
    "a",
  );
});

test("director command path rejects inactive, foreign or unauthorized actors before version checks", () => {
  for (const actor of [
    first,
    { ...director, active: false },
    { ...director, tenantId: "foreign" },
  ]) {
    assert.throws(() => createDraft(actor, input, null), { code: "FORBIDDEN" });
    assert.throws(() => changeProject(draft, actor, 0, activate), {
      code: "FORBIDDEN",
    });
    assert.throws(() => changeProject(draft, actor, 1, assign(second)), {
      code: "FORBIDDEN",
    });
  }
  assert.throws(() => createDraft(director, { ...input, name: " " }, null), {
    code: "INVALID_NAME",
  });
});

const location = { tenantId: input.tenantId, projectId: input.id };
const block: Block = { ...location, kind: "BLOCK", id: "block", label: "A" };
const floor: Floor = {
  ...location,
  kind: "FLOOR",
  id: "floor",
  blockId: block.id,
  label: "1",
};
const zone: Zone = {
  ...location,
  kind: "ZONE",
  id: "zone",
  floorId: floor.id,
  label: "101",
};
const tree = { blocks: [block], floors: [floor], zones: [zone] };
const used = new Set([zone.id]);

test("renaming preserves identity and deleting a subtree cannot discard a used zone", () => {
  validateTopology(
    draft,
    tree,
    { ...tree, zones: [{ ...zone, label: "102" }] },
    used,
  );
  validateTopology(draft, tree, { ...tree, zones: [] }, new Set());
  assert.throws(
    () =>
      validateTopology(
        draft,
        tree,
        { blocks: [], floors: [], zones: [] },
        used,
      ),
    /ZONE_IN_USE/,
  );
  assert.throws(
    () =>
      validateTopology(
        draft,
        tree,
        {
          ...tree,
          floors: [floor, { ...floor, id: "second" }],
          zones: [{ ...zone, floorId: "second" }],
        },
        used,
      ),
    /NODE_ID_REUSED/,
  );
});
test("topology rejects cross-project nodes, orphaned parents and duplicate identifiers", () => {
  for (const change of [{ tenantId: "other" }, { projectId: "other" }]) {
    assert.throws(
      () =>
        validateTopology(
          draft,
          tree,
          { ...tree, zones: [{ ...zone, ...change }] },
          used,
        ),
      /TARGET_UNAVAILABLE/,
    );
  }
  assert.throws(
    () => validateTopology(draft, tree, { ...tree, blocks: [] }, used),
    /UNKNOWN_BLOCK/,
  );
  assert.throws(
    () => validateTopology(draft, tree, { ...tree, floors: [] }, used),
    /UNKNOWN_FLOOR/,
  );
  assert.throws(
    () => validateTopology(draft, tree, { ...tree, zones: [zone, zone] }, used),
    /DUPLICATE_NODE/,
  );
});
