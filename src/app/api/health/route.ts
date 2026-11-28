import { sql } from "drizzle-orm";

import { db } from "@/db";
import { jsonError, jsonSuccess } from "@/lib/api-helpers";
import { AppError } from "@/lib/errors";
import { consumeRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";

export async function GET(request: Request) {
  try {
    await consumeRateLimit(RATE_LIMITS.health, getClientIp(request));
    try {
      await db.execute(sql`SELECT 1`);
    } catch (cause) {
      throw new AppError("UNAVAILABLE", "Database tidak dapat dijangkau.", {
        cause,
      });
    }
    return jsonSuccess(request, { status: "ok", database: "ok" });
  } catch (error) {
    return jsonError(request, error);
  }
}
