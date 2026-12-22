import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { reservationsCommand } from "@build-control/contracts/access";
test("reservation contracts reject invalid amounts, missing deadlines and public dispatch", () => {
  const command = {
    kind: "RESERVE",
    tenantId: randomUUID(),
    commandKey: randomUUID(),
    lineId: randomUUID(),
    locationId: randomUUID(),
    assetId: null,
    quantity: "0.001",
    expectedVersion: 0,
    expiresAt: "2027-05-01T00:00:00.000Z",
  };
  assert.deepEqual(reservationsCommand.parse(command), command);
  for (const invalid of [
    { kind: "DISPATCH" },
    { expiresAt: undefined },
    { expiresAt: "yesterday" },
    { assetId: "unknown" },
    { expectedVersion: -1 },
    { actor: randomUUID() },
    ...["0", "-1", "0.00", "1e2", 1].map((quantity) => ({ quantity })),
  ])
    assert.equal(
      reservationsCommand.safeParse({ ...command, ...invalid }).success,
      false,
    );
});
