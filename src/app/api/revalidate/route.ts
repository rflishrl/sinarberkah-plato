import { revalidatePath } from "next/cache";
import { z } from "zod";

import { jsonError, jsonSuccess, safeEqual } from "@/lib/api-helpers";
import { AppError } from "@/lib/errors";

const KNOWN_TAGS = new Set(["products", "portfolio", "gallery", "articles"]);
const bodySchema = z.object({
  tags: z.array(z.string()).min(1).max(10),
});

export async function POST(request: Request) {
  try {
    const secret = process.env.REVALIDATE_SECRET?.trim();
    if (!secret) {
      throw new AppError("UNAVAILABLE", "Layanan revalidasi belum tersedia.");
    }
    const header = request.headers.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!safeEqual(token, secret)) {
      throw new AppError("UNAUTHENTICATED", "Tidak diizinkan.");
    }

    const raw = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError("BAD_REQUEST", "Isi permintaan salah.");
    }

    const tags = parsed.data.tags.filter((tag) => KNOWN_TAGS.has(tag));
    if (tags.includes("products")) {
      revalidatePath("/");
      revalidatePath("/products");
    }
    if (tags.includes("portfolio")) {
      revalidatePath("/");
      revalidatePath("/portfolio");
    }
    if (tags.includes("gallery")) {
      revalidatePath("/");
      revalidatePath("/gallery");
    }
    if (tags.includes("articles")) {
      revalidatePath("/article");
    }

    return jsonSuccess(request, { revalidated: tags });
  } catch (error) {
    return jsonError(request, error);
  }
}
