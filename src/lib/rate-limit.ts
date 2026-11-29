import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { AppError } from "@/lib/errors";

export interface RateLimitRule {
  name: string;
  limit: number;
  windowSeconds: number;
}

const PREFIX = "rl:sinarberkah";
const MAX_KEY_LENGTH = 240;
const IP_TOKEN_RE = /^[0-9a-fA-F:.]{1,45}$/;

export const RATE_LIMITS = {
  publicRead: { name: `${PREFIX}:public-read`, limit: 120, windowSeconds: 60 },
  health: { name: `${PREFIX}:health`, limit: 30, windowSeconds: 60 },
  cspReport: { name: `${PREFIX}:csp-report`, limit: 60, windowSeconds: 60 },
  login: { name: `${PREFIX}:login`, limit: 5, windowSeconds: 15 * 60 },
  upload: { name: `${PREFIX}:upload`, limit: 20, windowSeconds: 60 },
  adminMutation: { name: `${PREFIX}:admin-mutation`, limit: 60, windowSeconds: 60 },
} satisfies Record<string, RateLimitRule>;

function normalizeIpCandidate(raw: string | null | undefined): string | null {
  const token = raw?.trim();
  if (!token || !IP_TOKEN_RE.test(token)) return null;
  return token.toLowerCase();
}

export function getClientIpFromHeaders(headersList: Headers): string {
  const realIp = normalizeIpCandidate(headersList.get("x-real-ip"));
  if (realIp) return realIp;

  const forwardedFirst = normalizeIpCandidate(
    headersList.get("x-forwarded-for")?.split(",")[0]
  );
  if (forwardedFirst) return forwardedFirst;

  return "unknown";
}

export function getClientIp(request: Request): string {
  return getClientIpFromHeaders(request.headers);
}

function buildRateLimitKey(rule: RateLimitRule, identifier: string): string {
  const raw = `${rule.name}:${identifier}`;
  if (raw.length <= MAX_KEY_LENGTH) return raw;
  const digest = createHash("sha256").update(identifier).digest("hex");
  return `${rule.name}:h:${digest}`;
}

export async function consumeRateLimit(
  rule: RateLimitRule,
  identifier: string,
  options?: { failClosed?: boolean }
): Promise<void> {
  const key = buildRateLimitKey(rule, identifier);
  try {
    const result = await db.execute(sql`
      INSERT INTO rate_limits (key, count, reset_at)
      VALUES (${key}, 1, NOW() + make_interval(secs => ${rule.windowSeconds}::int))
      ON CONFLICT (key) DO UPDATE
      SET
        count = CASE
          WHEN rate_limits.reset_at <= NOW() THEN 1
          ELSE rate_limits.count + 1
        END,
        reset_at = CASE
          WHEN rate_limits.reset_at <= NOW() THEN NOW() + make_interval(secs => ${rule.windowSeconds}::int)
          ELSE rate_limits.reset_at
        END
      RETURNING count, GREATEST(1, EXTRACT(EPOCH FROM (reset_at - NOW()))::int) AS retry_after_seconds
    `);

    const rows = (result.rows ?? []) as Array<{
      count: number | string;
      retry_after_seconds: number | string;
    }>;
    const row = rows[0];
    const count = Number(row?.count ?? 0);
    const retryAfterSeconds = Number(row?.retry_after_seconds ?? rule.windowSeconds);

    if (row && count > rule.limit) {
      const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
      throw new AppError(
        "RATE_LIMITED",
        `Terlalu banyak percobaan. Coba lagi dalam ${minutes} menit.`,
        { retryAfterSeconds }
      );
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.warn("[rate-limit] pengecekan gagal karena error database:", {
      key,
      error,
    });
    if (options?.failClosed) {
      throw new AppError(
        "UNAVAILABLE",
        "Layanan pembatasan akses sedang bermasalah. Coba lagi sebentar."
      );
    }
  }
}

export async function resetRateLimit(
  rule: RateLimitRule,
  identifier: string
): Promise<void> {
  const key = buildRateLimitKey(rule, identifier);
  try {
    await db.execute(sql`DELETE FROM rate_limits WHERE key = ${key}`);
  } catch (error) {
    console.warn("[rate-limit] gagal mereset counter:", { key, error });
  }
}

export async function purgeExpiredRateLimits(): Promise<number> {
  try {
    const result = await db.execute(
      sql`DELETE FROM rate_limits WHERE reset_at < NOW() RETURNING key`
    );
    return result.rows?.length ?? 0;
  } catch (error) {
    console.warn("[rate-limit] gagal membersihkan entri kadaluarsa:", { error });
    return 0;
  }
}
