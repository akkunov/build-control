import type { CommandErrorCode } from "@build-control/contracts/access";
import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import type { IamRole } from "../generated/prisma/enums.js";

export class CommandError extends Error {
  constructor(
    readonly status: 401 | 403 | 404 | 409 | 422,
    readonly code: CommandErrorCode,
  ) {
    super(code);
  }
}

export function checkVersion(actual: number, expected: number) {
  if (actual !== expected) throw new CommandError(409, "VERSION_CONFLICT");
}

type Tx = Prisma.TransactionClient;

// authorize acquires the domain locks in stable order and checks live access.
// apply checks the locked aggregate version and records the immutable domain fact.
export function executeCommand<T extends { version: number }>(
  db: PrismaClient,
  command: {
    tenantId: string;
    actorId: string;
    operation: string;
    commandKey: string;
    scopeId: string;
    exclusiveTenant?: boolean;
    correlationId: string;
    payload: object;
    authorize: (tx: Tx) => Promise<IamRole>;
    apply: (tx: Tx) => Promise<{ factId: string; result: T }>;
    parseResult: (value: unknown) => T;
  },
) {
  return db.$transaction(
    async (tx) => {
      // These cross-module snapshots span multiple reads, including absent
      // stock rows. Exclude concurrent writers only for this tenant.
      if (
        command.exclusiveTenant ||
        command.operation === "projects.close" ||
        command.operation === "norms.REPLENISH" ||
        command.operation === "norms.CONSOLIDATE"
      )
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${command.tenantId}::uuid::text,67814))`;
      else
        await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${command.tenantId}::uuid::text,67814))`;
      const role = await command.authorize(tx);
      const { tenantId, actorId, operation, commandKey } = command;
      const identity = JSON.stringify([
        tenantId,
        actorId,
        operation,
        commandKey,
      ]);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${identity},67813))`;
      const hash = Prisma.sql`sha256(convert_to((${JSON.stringify(command.payload)}::jsonb)::text,'UTF8'))`;
      const [previous] = await tx.$queryRaw<
        { same: boolean; result: unknown }[]
      >`
      SELECT request_hash=${hash} AS same,result FROM command_audit
      WHERE tenant_id=${tenantId}::uuid AND actor_id=${actorId}::uuid AND operation=${operation} AND command_key=${commandKey}::uuid`;
      if (previous) {
        if (!previous.same) throw new CommandError(409, "KEY_CONFLICT");
        return command.parseResult(previous.result);
      }
      const { factId, result } = await command
        .apply(tx)
        .catch((error: unknown) => {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2010" &&
            (error.message.includes("PROJECT_CLOSED") ||
              JSON.stringify(error.meta ?? {}).includes("PROJECT_CLOSED"))
          )
            throw new CommandError(409, "VERSION_CONFLICT");
          throw error;
        });
      const validated = command.parseResult(result);
      await tx.$executeRaw`
      WITH audit AS (
        INSERT INTO command_audit(tenant_id,actor_id,actor_role,operation,command_key,scope_id,request_hash,fact_id,version,result,correlation_id)
        VALUES (${tenantId}::uuid,${actorId}::uuid,${role}::"IamRole",${operation},${commandKey}::uuid,
          ${command.scopeId}::uuid,${hash},${factId}::uuid,${validated.version},${JSON.stringify(validated)}::jsonb,${command.correlationId}::uuid)
        RETURNING id)
      INSERT INTO command_outbox(event_id) SELECT id FROM audit`;
      return validated;
    },
    { isolationLevel: "ReadCommitted" },
  );
}
