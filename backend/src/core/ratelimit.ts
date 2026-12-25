import { getSql } from "@/lib/db";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
}

/**
 * Fixed-window rate limiter stored in Postgres (`rate_limits` table).
 * Safe across serverless instances.
 */
export async function checkRateLimit(
  bucket: string,
  limit: number,
  windowSeconds: number,
  now: Date = new Date()
): Promise<RateLimitResult> {
  const windowMs = windowSeconds * 1000;
  const windowStartMs = Math.floor(now.getTime() / windowMs) * windowMs;
  const windowStartIso = new Date(windowStartMs).toISOString();
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowStartMs + windowMs - now.getTime()) / 1000)
  );

  const sql = getSql();
  const rows = (await sql`
    INSERT INTO rate_limits (bucket, window_start, count)
    VALUES (${bucket}, ${windowStartIso}::timestamptz, 1)
    ON CONFLICT (bucket, window_start)
    DO UPDATE SET count = rate_limits.count + 1
    RETURNING count
  `) as { count: number }[];

  const count = rows[0]?.count ?? 1;
  return {
    allowed: count <= limit,
    count,
    limit,
    retryAfterSeconds,
  };
}

export function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    return fwd.split(",")[0].trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
