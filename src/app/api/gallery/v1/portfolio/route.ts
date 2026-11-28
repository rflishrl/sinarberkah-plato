import { handlePreflight, jsonError, jsonSuccess } from "@/lib/api-helpers";
import { listPublicGallery, toLegacyGalleryDto } from "@/lib/queries";
import { consumeRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";
import { listQuerySchema } from "@/lib/validations/common";

export async function GET(request: Request) {
  try {
    await consumeRateLimit(RATE_LIMITS.publicRead, getClientIp(request));
    const url = new URL(request.url);
    const { q, page, limit } = listQuerySchema(50).parse(
      Object.fromEntries(url.searchParams)
    );
    const { items, total } = await listPublicGallery("portfolio", {
      q,
      page,
      limit,
    });
    return jsonSuccess(
      request,
      {
        items: items.map(toLegacyGalleryDto),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
      { cors: true }
    );
  } catch (error) {
    return jsonError(request, error, { cors: true });
  }
}

export async function OPTIONS(request: Request) {
  return handlePreflight(request);
}
