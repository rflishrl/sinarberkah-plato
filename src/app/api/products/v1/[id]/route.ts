import { handlePreflight, jsonError, jsonSuccess } from "@/lib/api-helpers";
import { notFoundError } from "@/lib/errors";
import { findPublicProductById, toLegacyProductDto } from "@/lib/queries";
import { consumeRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await consumeRateLimit(RATE_LIMITS.publicRead, getClientIp(request));
    const { id } = await context.params;
    const item = await findPublicProductById(id);
    if (!item) throw notFoundError("Produk");
    return jsonSuccess(request, toLegacyProductDto(item), { cors: true });
  } catch (error) {
    return jsonError(request, error, { cors: true });
  }
}

export async function OPTIONS(request: Request) {
  return handlePreflight(request);
}
