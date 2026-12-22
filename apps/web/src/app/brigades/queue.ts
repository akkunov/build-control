// Only tab-scoped data, never a session token.
const prefix = "bc:submission:v1:";
export function clearReports(keep?: string) {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (
        key.startsWith(prefix) &&
        (!keep || !key.startsWith(prefix + keep + ":"))
      )
        sessionStorage.removeItem(key);
    }
  } catch {
    /* Storage may be disabled. Reads and saves fail explicitly in the editor. */
  }
}
export function selectReportScope(owner: string, tenant: string) {
  clearReports(owner + ":" + tenant);
}
export function reportKey(
  owner: string,
  tenant: string,
  crew: string,
  task: string,
) {
  return [prefix + owner, tenant, crew, task].join(":");
}
