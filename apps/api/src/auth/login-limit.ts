import { createHmac } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client.js";

// Fixed windows use the database clock and atomic upsert, shared by all API
// instances. Global cap bounds the number of per-account keys created.
export function createLoginLimiter(
  db: PrismaClient,
  secret: string,
  purpose:
    "login" | "admin" | "recovery" | "password-change" | "totp" = "login",
) {
  async function consume(key: string, limit: number, seconds: number) {
    const rows = await db.$queryRaw<{ attempts: number }[]>`
      INSERT INTO "ba_login_limit" ("key", "attempts", "expires_at")
      VALUES (${key}, 1, CURRENT_TIMESTAMP + ${seconds} * INTERVAL '1 second')
      ON CONFLICT ("key") DO UPDATE SET
        "attempts" = CASE
          WHEN "ba_login_limit"."expires_at" <= CURRENT_TIMESTAMP THEN 1
          ELSE "ba_login_limit"."attempts" + 1 END,
        "expires_at" = CASE
          WHEN "ba_login_limit"."expires_at" <= CURRENT_TIMESTAMP
          THEN EXCLUDED."expires_at" ELSE "ba_login_limit"."expires_at" END
      WHERE "ba_login_limit"."expires_at" <= CURRENT_TIMESTAMP
        OR "ba_login_limit"."attempts" < ${limit}
      RETURNING "attempts"
    `;
    return rows.length === 1;
  }

  return async (canonicalEmail: string) => {
    if (
      !(await consume(
        purpose === "login" ? "global" : `global:${purpose}`,
        60,
        60,
      ))
    )
      return false;
    await db.$executeRaw`
      DELETE FROM "ba_login_limit" WHERE "expires_at" <= CURRENT_TIMESTAMP
    `;
    const key = createHmac("sha256", secret)
      .update(`build-control-${purpose}:v1:`)
      .update(canonicalEmail)
      .digest("hex");
    return consume(key, 5, 600);
  };
}
