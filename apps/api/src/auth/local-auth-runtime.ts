import type { PrismaClient } from "../generated/prisma/client.js";

export async function verifyDatabaseRole(
  db: PrismaClient,
  role: "foundation_runtime" | "foundation_auth",
) {
  const result = await db.$queryRaw<{ allowed: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM pg_roles
        WHERE rolname = current_user AND rolname = ${role}
          AND session_user = current_user
          AND NOT (rolsuper OR rolcreaterole OR rolcreatedb
            OR rolreplication OR rolbypassrls)
      ) AS allowed
    `;
  if (result[0]?.allowed !== true) {
    throw new Error("Local auth database role rejected");
  }
}
// Neither pool may authenticate as a migration owner or privileged role.
export async function verifyLocalAuthRoles(
  runtime: PrismaClient,
  auth: PrismaClient,
) {
  await verifyDatabaseRole(runtime, "foundation_runtime");
  await verifyDatabaseRole(auth, "foundation_auth");
  const grants = await auth.$queryRaw<{ allowed: boolean }[]>`
    SELECT
      has_table_privilege(current_user, 'ba_user', 'SELECT')
      AND has_table_privilege(current_user, 'ba_session', 'INSERT')
      AND has_table_privilege(current_user, 'ba_session', 'DELETE')
      AND has_table_privilege(current_user, 'ba_login_limit', 'INSERT')
      AND has_table_privilege(current_user, 'ba_login_limit', 'UPDATE')
      AND has_table_privilege(current_user, 'ba_login_limit', 'DELETE')
      AND has_table_privilege(current_user, 'auth_security_event', 'INSERT')
      AND NOT has_table_privilege(current_user, 'auth_security_event', 'SELECT')
      AND NOT has_table_privilege(current_user, 'auth_security_event', 'UPDATE')
      AND NOT has_table_privilege(current_user, 'auth_security_event', 'DELETE')
      AND NOT has_table_privilege(current_user, 'iam_system_admin', 'SELECT')
      AND NOT has_table_privilege(current_user, 'iam_system_admin', 'INSERT')
      AND NOT has_table_privilege(current_user, 'iam_system_admin', 'UPDATE')
      AND NOT has_table_privilege(current_user, 'iam_system_admin', 'DELETE')
      AND NOT has_table_privilege(current_user, 'iam_user', 'UPDATE')
      AND NOT has_any_column_privilege(current_user, 'ba_account', 'UPDATE')
      AND NOT has_table_privilege(current_user, 'auth_recovery_code', 'DELETE')
      AND has_function_privilege(
        current_user,
        'public.bc_replace_own_password(uuid,text,text,text)',
        'EXECUTE'
      )
      AND NOT has_function_privilege(
        'foundation_runtime',
        'public.bc_replace_own_password(uuid,text,text,text)',
        'EXECUTE'
      )
      AND NOT has_function_privilege(
        'foundation_identity',
        'public.bc_replace_own_password(uuid,text,text,text)',
        'EXECUTE'
      )
      AND NOT has_table_privilege(current_user,'auth_admin_factor','SELECT')
      AND NOT has_table_privilege(current_user,'auth_admin_challenge','SELECT')
      AND NOT has_table_privilege(current_user, 'ba_admin_session', 'SELECT')
      AND NOT has_table_privilege(current_user, 'auth_recovery_code', 'SELECT')
      AND NOT has_table_privilege(current_user, 'auth_admin_event', 'INSERT')
      AS allowed
  `;
  if (grants[0]?.allowed !== true) {
    throw new Error("Local auth database grants rejected");
  }
}
