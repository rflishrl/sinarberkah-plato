"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { galleryItems } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { AppError, notFoundError, toSafeErrorMessage } from "@/lib/errors";
import { isUuid } from "@/lib/format";
import { comparableMediaRef } from "@/lib/media-key";
import { normalizeMediaInputForStorage } from "@/lib/r2";
import { deleteStoredMedia, requireTrackedMediaSize } from "@/lib/r2-limiter";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import {
  galleryCreateSchema,
  galleryUpdateSchema,
  type GalleryFormValues,
  type GalleryKind,
} from "@/lib/validations/gallery";

export type MutationResult<T = { id: string }> =
  | { ok: true; data: T }
  | { ok: false; error: string };

const galleryKindSchema = z.enum(["portfolio", "pattern"]);

function assertGalleryKind(kind: GalleryKind): GalleryKind {
  const parsed = galleryKindSchema.safeParse(kind);
  if (!parsed.success) {
    throw new AppError("BAD_REQUEST", "Jenis galeri tidak valid.");
  }
  return parsed.data;
}

function revalidateGalleryRoutes(kind: GalleryKind) {
  revalidatePath("/");
  revalidatePath(kind === "portfolio" ? "/portfolio" : "/gallery");
  revalidatePath("/admin");
  revalidatePath(kind === "portfolio" ? "/admin/portfolio" : "/admin/patterns");
  revalidatePath("/admin/storage");
}

function kindLabel(kind: GalleryKind): string {
  return kind === "portfolio" ? "Portofolio" : "Pola";
}

export async function createGalleryItemAction(
  kind: GalleryKind,
  rawInput: GalleryFormValues
): Promise<MutationResult> {
  try {
    const safeKind = assertGalleryKind(kind);
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.adminMutation, session.user.id);

    const parsed = galleryCreateSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data tidak valid.",
      };
    }

    const normalizedKey = normalizeMediaInputForStorage(parsed.data.imageUrl);
    const imageSize = await requireTrackedMediaSize(normalizedKey);

    const inserted = await db
      .insert(galleryItems)
      .values({
        kind: safeKind,
        title: parsed.data.title,
        type: parsed.data.type,
        description: parsed.data.description,
        imageUrl: normalizedKey,
        imageKey: normalizedKey,
        imageSize,
      })
      .returning({ id: galleryItems.id });

    const id = inserted[0]?.id;
    if (!id) {
      throw new AppError("INTERNAL", `Gagal menyimpan ${kindLabel(safeKind).toLowerCase()} baru.`);
    }

    revalidateGalleryRoutes(safeKind);
    return { ok: true, data: { id } };
  } catch (error) {
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}

export async function updateGalleryItemAction(
  kind: GalleryKind,
  id: string,
  rawInput: Partial<GalleryFormValues>
): Promise<MutationResult> {
  try {
    const safeKind = assertGalleryKind(kind);
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.adminMutation, session.user.id);

    if (!isUuid(id)) throw notFoundError(kindLabel(safeKind));

    const parsed = galleryUpdateSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data tidak valid.",
      };
    }

    const existingRows = await db
      .select()
      .from(galleryItems)
      .where(and(eq(galleryItems.id, id), eq(galleryItems.kind, safeKind)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) throw notFoundError(kindLabel(safeKind));

    const previousImageRef = existing.imageKey || existing.imageUrl;
    const isImageUpdated = parsed.data.imageUrl !== undefined;
    const nextImageKey = isImageUpdated
      ? normalizeMediaInputForStorage(parsed.data.imageUrl ?? "")
      : "";
    const nextImageUrl = isImageUpdated ? nextImageKey : existing.imageUrl;
    const nextImageKeyColumn = isImageUpdated ? nextImageKey : existing.imageKey;
    const imageChanged =
      isImageUpdated &&
      comparableMediaRef(previousImageRef) !== comparableMediaRef(nextImageKey);
    const nextImageSize = isImageUpdated
      ? imageChanged
        ? await requireTrackedMediaSize(nextImageKey)
        : Number(existing.imageSize ?? 0)
      : Number(existing.imageSize ?? 0);

    await db
      .update(galleryItems)
      .set({
        title: parsed.data.title ?? existing.title,
        type: parsed.data.type ?? existing.type,
        description: parsed.data.description ?? existing.description,
        imageUrl: nextImageUrl,
        imageKey: nextImageKeyColumn,
        imageSize: nextImageSize,
        updatedAt: new Date(),
      })
      .where(and(eq(galleryItems.id, id), eq(galleryItems.kind, safeKind)));

    if (previousImageRef && imageChanged) {
      await deleteStoredMedia(previousImageRef);
    }

    revalidateGalleryRoutes(safeKind);
    return { ok: true, data: { id } };
  } catch (error) {
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}

export async function deleteGalleryItemAction(
  kind: GalleryKind,
  id: string
): Promise<MutationResult> {
  try {
    const safeKind = assertGalleryKind(kind);
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.adminMutation, session.user.id);

    if (!isUuid(id)) throw notFoundError(kindLabel(safeKind));

    const deletedRows = await db
      .delete(galleryItems)
      .where(and(eq(galleryItems.id, id), eq(galleryItems.kind, safeKind)))
      .returning();
    const deleted = deletedRows[0];
    if (!deleted) throw notFoundError(kindLabel(safeKind));

    await deleteStoredMedia(deleted.imageKey || deleted.imageUrl);
    revalidateGalleryRoutes(safeKind);
    return { ok: true, data: { id } };
  } catch (error) {
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}
