import { samplePdf } from "./attachment-fixture.js";
import { createHash, randomUUID } from "node:crypto";
import {
  readAttachment,
  scanAttachment,
} from "../src/modules/attachments/content.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matrix } from "@build-control/contracts/access";
import * as contracts from "@build-control/contracts/access";
import { z } from "zod";
import schemas from "../src/modules/access/openapi.json" with { type: "json" };
test("published OpenAPI schemas match the shared runtime contract", () => {
  for (const key of [
    "powersRequest",
    "powersResponse",
    "auditRequest",
    "auditResponse",
    "directoryRequest",
    "directoryResponse",
    "assignmentSchema",
    "revision",
    "commandFailure",
    "scopeRequest",
    "scopeResponse",
  ] as const) {
    assert.deepEqual(
      schemas[key],
      z.toJSONSchema(contracts[key], { target: "openapi-3.0", io: "input" }),
    );
  }
});
import {
  permits,
  roles,
  type AccessFacts,
  type Member,
} from "../src/modules/access/matrix.js";
import { applicable, withinLimits } from "../src/modules/access/delegation.js";
import type { Delegation } from "@build-control/contracts/access";

test("all BUS-05 §09 cells in source order, including qualified modes", () => {
  const source = readFileSync("../../docs/specifications/BUS-05.md", "utf8")
    .split("## 09.")[1]!
    .split("Делегирование:")[0]!;
  const rows = source
    .split(/\r?\n/)
    .filter((s) => s.startsWith("| "))
    .slice(1)
    .map((s) =>
      s
        .split("|")
        .slice(2, -1)
        .map((c) => c.trim()),
    );
  const symbols = {
    execute: "Д",
    ownRead: "Ч (своё)",
    requestPolicy: "З/У",
    denied: "—",
    read: "Ч",
    necessaryRead: ["Ч (необходимое)", "Ч (нужное)"],
    policy: "У",
    request: "З",
    exception: "У (исключение)",
    replenish: "Ч/З (пополнение)",
    standardTool: "У (типовой инструмент)",
    recipient: "У (назначен получателем)",
    assist: "Ч/помощь",
    explain: "З/объяснение",
    ownExecute: "Д (своё)",
    receive: "З/приём",
    implement: "У (исполнение)",
    documented: "Д (по документу)",
    readPolicy: "Ч/У",
    participate: "Участие",
  };
  assert.equal(rows.length, 37);
  assert.equal(Object.keys(matrix).length, 37);
  Object.values(matrix).forEach((row, i) =>
    row.forEach((cell, j) => {
      const symbol = symbols[cell];
      assert.ok([symbol].flat().includes(rows[i]![j]!));
    }),
  );
});
test("separation of actors takes precedence over combined roles", () => {
  const target = { tenantId: "t", kind: "project", id: "a" } as const;
  const member: Member = {
    tenantId: "t",
    actorId: "one",
    role: "ENG",
    scopes: [target],
  };
  const facts: AccessFacts = {
    tenantId: "t",
    scopes: [target],
    policyAllows: true,
    conditions: new Set(),
    explicitlyDenied: false,
  };
  for (const role of roles) {
    for (const action of [
      "finance",
      "deletePosted",
      "writeOffOwnLoss",
    ] as const)
      assert.equal(
        permits({ ...member, role }, action, "execute", facts),
        false,
      );
    assert.equal(
      permits({ ...member, role }, "adjustDiscrepancy", "execute", {
        ...facts,
        review: { kind: "shortage", originatorId: "one" },
      }),
      false,
    );
  }
  assert.equal(
    permits(member, "approveDemand", "execute", {
      ...facts,
      review: { kind: "technicalRequest", originatorId: "one" },
    }),
    true,
  );
  assert.equal(
    permits(member, "approveDemand", "execute", {
      ...facts,
      policyAllows: false,
    }),
    false,
  );
  assert.equal(
    permits(member, "assignCrews", "execute", {
      ...facts,
      scopes: [target, { ...target, id: "b" }],
    }),
    false,
  );
  assert.equal(
    permits(member, "assignCrews", "execute", {
      ...facts,
      explicitlyDenied: true,
    }),
    false,
  );
});
test("limits preserve decimals, period boundaries, deny and zero", () => {
  const p: Delegation = {
    action: "approveDemand",
    effect: "allow",
    subject: "material",
    material: "m",
    basis: "b",
    unit: "kg",
    absolute: "100000000000000000",
    percent: "0.000001",
    from: "2026-01-01T00:00:00Z",
    until: "2027-01-01T00:00:00Z",
    periodStart: "2026-12-01T00:00:00Z",
    periodEnd: "2027-01-01T00:00:00Z",
    crossProject: false,
  };
  const d = {
    action: p.action,
    material: "m",
    basis: "b",
    unit: "kg",
    quantity: "0.000001",
    baseline: "100",
    crossProject: false,
  };
  assert.equal(withinLimits(p, d, "100"), true);
  assert.equal(withinLimits(p, d, "100.000001"), false);
  assert.equal(withinLimits({ ...p, percent: "0" }, d, "0"), false);
  assert.equal(withinLimits({ ...p, effect: "deny" }, d, "0"), false);
  assert.equal(withinLimits(p, { ...d, crossProject: true }, "0"), false);
  assert.equal(applicable(p, d, new Date(p.periodStart)), true);
  assert.equal(applicable(p, d, new Date(p.periodEnd)), false);
});

test("attachments enforce the size, digest, media allowlist and content signature", async () => {
  const bytes = samplePdf();
  const declared = {
    size: bytes.length,
    mediaType: "application/pdf" as const,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  async function* chunks() {
    yield bytes.subarray(0, 3);
    yield bytes.subarray(3);
  }
  const policy = {
    maxBytes: bytes.length,
    mediaTypes: ["application/pdf" as const],
  };
  assert.deepEqual(await readAttachment(chunks(), declared, policy), bytes);
  for (const size of [0, -1, bytes.length - 1, bytes.length + 1])
    await assert.rejects(
      readAttachment(chunks(), { ...declared, size }, policy),
      /INVALID_ATTACHMENT/,
    );
  await assert.rejects(
    readAttachment(chunks(), { ...declared, sha256: "a".repeat(64) }, policy),
    /INVALID_ATTACHMENT/,
  );
  await assert.rejects(
    readAttachment(chunks(), declared, { ...policy, mediaTypes: [] }),
    /INVALID_ATTACHMENT/,
  );
  await assert.rejects(
    readAttachment(
      chunks(),
      { ...declared, mediaType: "image/png" },
      { ...policy, mediaTypes: ["image/png"] },
    ),
    /INVALID_ATTACHMENT/,
  );
});

test("missing scanner socket fails closed", async () => {
  const socket =
    process.platform === "win32"
      ? "\\\\.\\pipe\\bc-missing-" + randomUUID()
      : "/tmp/bc-missing-" + randomUUID();
  assert.equal(await scanAttachment(samplePdf(), socket), "unavailable");
});
test("truncated media containers are rejected even with matching digests", async () => {
  for (const [mediaType, data] of [
    ["application/pdf", Buffer.from("%PDF-1.7\n%%EOF")],
    ["image/jpeg", Buffer.from([0xff, 0xd8, 0xff, 0xd9])],
    ["image/png", Buffer.from("89504e470d0a1a0a", "hex")],
  ] as const) {
    async function* source() {
      yield data;
    }
    await assert.rejects(
      readAttachment(
        source(),
        {
          size: data.length,
          sha256: createHash("sha256").update(data).digest("hex"),
          mediaType,
        },
        { maxBytes: 1024, mediaTypes: [mediaType] },
      ),
      /INVALID_ATTACHMENT/,
    );
  }
});
