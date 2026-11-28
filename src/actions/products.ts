"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { products } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { AppError, notFoundError, toSafeErrorMessage } from "@/lib/errors";
import { isUuid } from "@/lib/format";
import { comparableMediaRef } from "@/lib/media-key";
import { normalizeMediaInputForStorage } from "@/lib/r2";
import { deleteStoredMedia, getTrackedMediaSize } from "@/lib/r2-limiter";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import {
  productCreateSchema,
  productUpdateSchema,
  type ProductFormValues,
} from "@/lib/validations/product";

export type MutationResult<T = { id: string }> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function revalidateProductRoutes() {
  revalidatePath("/");
  revalidatePath("/products");
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  revalidatePath("/admin/storage");
}

export async function createProductAction(
  rawInput: ProductFormValues
): Promise<MutationResult> {
  try {
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.adminMutation, session.user.id);

    const parsed = productCreateSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data produk tidak valid.",
      };
    }

    const normalizedKey = parsed.data.imageUrl
      ? normalizeMediaInputForStorage(parsed.data.imageUrl)
      : "";
    const imageSize = normalizedKey ? await getTrackedMediaSize(normalizedKey) : 0;

    const inserted = await db
      .insert(products)
      .values({
        name: parsed.data.name,
        category: parsed.data.category,
        description: parsed.data.description,
        price: parsed.data.price,
        imageUrl: normalizedKey,
        imageKey: normalizedKey,
        imageSize,
        isActive: parsed.data.isActive,
      })
      .returning({ id: products.id });

    const id = inserted[0]?.id;
    if (!id) {
      throw new AppError("INTERNAL", "Gagal menyimpan produk baru.");
    }

    revalidateProductRoutes();
    return { ok: true, data: { id } };
  } catch (error) {
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}

export async function updateProductAction(
  id: string,
  rawInput: Partial<ProductFormValues>
): Promise<MutationResult> {
  try {
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.adminMutation, session.user.id);

    if (!isUuid(id)) throw notFoundError("Produk");

    const parsed = productUpdateSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data produk tidak valid.",
      };
    }

    const existingRows = await db
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) throw notFoundError("Produk");

    const previousImageRef = existing.imageKey || existing.imageUrl;
    const nextImageKey =
      parsed.data.imageUrl !== undefined
        ? parsed.data.imageUrl
          ? normalizeMediaInputForStorage(parsed.data.imageUrl)
          : ""
        : previousImageRef;
    const nextImageSize =
      parsed.data.imageUrl !== undefined
        ? nextImageKey
          ? await getTrackedMediaSize(nextImageKey)
          : 0
        : Number(existing.imageSize ?? 0);

    await db
      .update(products)
      .set({
        name: parsed.data.name ?? existing.name,
        category: parsed.data.category ?? existing.category,
        description: parsed.data.description ?? existing.description,
        price: parsed.data.price ?? existing.price,
        imageUrl: nextImageKey,
        imageKey: nextImageKey,
        imageSize: nextImageSize,
        isActive: parsed.data.isActive ?? existing.isActive,
        updatedAt: new Date(),
      })
      .where(eq(products.id, id));

    if (
      previousImageRef &&
      comparableMediaRef(previousImageRef) !== comparableMediaRef(nextImageKey)
    ) {
      await deleteStoredMedia(previousImageRef);
    }

    revalidateProductRoutes();
    return { ok: true, data: { id } };
  } catch (error) {
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}

export async function deleteProductAction(id: string): Promise<MutationResult> {
  try {
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.adminMutation, session.user.id);

    if (!isUuid(id)) throw notFoundError("Produk");

    const deletedRows = await db
      .delete(products)
      .where(eq(products.id, id))
      .returning();
    const deleted = deletedRows[0];
    if (!deleted) throw notFoundError("Produk");

    await deleteStoredMedia(deleted.imageKey || deleted.imageUrl);
    revalidateProductRoutes();
    return { ok: true, data: { id } };
  } catch (error) {
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}
