import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let cachedSql: NeonQueryFunction<false, false> | null = null;

export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured in environment.");
  }
  return url;
}

export function getSql(): NeonQueryFunction<false, false> {
  if (!cachedSql) {
    cachedSql = neon(getDatabaseUrl());
  }
  return cachedSql;
}

/**
 * Helper to execute a callback inside a Postgres transaction using Neon HTTP/Pool?
 * Note: @neondatabase/serverless `neon()` supports `sql.transaction([...])` for batch
 * atomic statements, or `Pool` for interactive transactions. Let's expose `getPool()` too.
 */
import { Pool } from "@neondatabase/serverless";

let cachedPool: Pool | null = null;

export function getPool(): Pool {
  if (!cachedPool) {
    cachedPool = new Pool({ connectionString: getDatabaseUrl() });
  }
  return cachedPool;
}
