import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../generated/prisma/client.js";

export function createDatabase(
  url: string,
  { connectionTimeoutMillis = 1000 }: { connectionTimeoutMillis?: number } = {},
) {
  const pool = new Pool({
    connectionString: url,
    connectionTimeoutMillis,
    query_timeout: 1000,
    statement_timeout: 1000,
    max: 5,
  });
  // Idle connections may be discarded when PostgreSQL shuts down.
  pool.on("error", () => {});
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  return {
    prisma,
    async close() {
      try {
        await prisma.$disconnect();
      } finally {
        await pool.end();
      }
    },
  };
}
