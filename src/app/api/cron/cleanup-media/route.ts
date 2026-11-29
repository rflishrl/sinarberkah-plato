import { jsonError, jsonSuccess, safeEqual } from "@/lib/api-helpers";
import { AppError } from "@/lib/errors";
import { runOrphanMediaCleanup } from "@/lib/r2-limiter";

export async function GET(request: Request) {
  try {
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret) {
      throw new AppError("UNAVAILABLE", "Layanan pembersihan terjadwal belum tersedia.");
    }
    const authHeader = request.headers.get("authorization") ?? "";
    if (!safeEqual(authHeader, `Bearer ${secret}`)) {
      throw new AppError("UNAUTHENTICATED", "Tidak diizinkan.");
    }
    const result = await runOrphanMediaCleanup();
    return jsonSuccess(request, result);
  } catch (error) {
    return jsonError(request, error);
  }
}
