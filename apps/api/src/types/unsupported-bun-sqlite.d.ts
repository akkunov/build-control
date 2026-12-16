// Better Auth 1.7.30 references this optional adapter in its declarations.
// BUILD CONTROL runs on Node.js with Prisma/PostgreSQL, not Bun/SQLite.
// Deliberately make the unsupported adapter uninhabitable; no runtime export.
// Remove this mapping once upstream makes the optional type dependency safe.
export type Database = never;
