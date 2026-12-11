import { createApplication } from "./application.js";
import { createDatabase } from "../common/database.js";
import { readEnvironment } from "../common/environment.js";

async function main() {
  const environment = readEnvironment(process.env);
  const database = createDatabase(environment.DATABASE_URL);
  try {
    const app = await createApplication(
      () => database.prisma.$queryRaw`SELECT 1`,
      () => database.close(),
    );
    app.enableShutdownHooks();
    await app.listen(environment.API_PORT, environment.API_HOST);
  } catch {
    await database.close();
    throw new Error("API startup failed");
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "API startup failed");
  process.exitCode = 1;
});
