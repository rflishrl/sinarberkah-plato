"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { mediaObjects } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { AppError, toSafeErrorMessage } from "@/lib/errors";
import { deriveThumbKey, IMMUTABLE_CACHE_CONTROL, isValidMediaKey } from "@/lib/media-key";
import {
  createPresignedPutUrl,
  deleteR2Objects,
  generateMediaKey,
  getPublicMediaUrl,
  getPublicThumbUrl,
  headR2Object,
} from "@/lib/r2";
import {
  enforceR2BucketQuota,
  FULL_MAX_BYTES,
  reserveMediaObject,
  runOrphanMediaCleanup,
  THUMB_MAX_BYTES,
  type MediaCleanupResult,
} from "@/lib/r2-limiter";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import {
  confirmUploadSchema,
  presignRequestSchema,
  type PresignRequestInput,
} from "@/lib/validations/upload";

export type ActionResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface PresignedUploadPayload {
  key: string;
  thumbKey: string;
  fullUploadUrl: string;
  thumbUploadUrl: string;
  publicUrl: string;
  thumbPublicUrl: string;
  cacheControl: string;
}

export async function requestUploadPresignAction(
  rawInput: PresignRequestInput
): Promise<ActionResponse<PresignedUploadPayload>> {
  try {
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.upload, session.user.id);

    const parsed = presignRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Permintaan unggah tidak valid.",
      };
    }

    const input = parsed.data;
    await enforceR2BucketQuota({
      fullSizeBytes: input.fullSizeBytes,
      thumbSizeBytes: input.thumbSizeBytes,
      width: input.width,
      height: input.height,
    });

    const key = generateMediaKey();
    const thumbKey = deriveThumbKey(key);

    await reserveMediaObject({
      key,
      folder: input.folder,
      sizeBytes: input.fullSizeBytes,
      thumbSizeBytes: input.thumbSizeBytes,
      width: input.width,
      height: input.height,
    });

    try {
      const [fullUploadUrl, thumbUploadUrl] = await Promise.all([
        createPresignedPutUrl({
          key,
          contentLength: input.fullSizeBytes,
          contentType: "image/webp",
          expiresInSeconds: 120,
        }),
        createPresignedPutUrl({
          key: thumbKey,
          contentLength: input.thumbSizeBytes,
          contentType: "image/webp",
          expiresInSeconds: 120,
        }),
      ]);

      return {
        ok: true,
        data: {
          key,
          thumbKey,
          fullUploadUrl,
          thumbUploadUrl,
          publicUrl: getPublicMediaUrl(key),
          thumbPublicUrl: getPublicThumbUrl(key),
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
      };
    } catch (error) {
      await db.delete(mediaObjects).where(eq(mediaObjects.key, key));
      throw error;
    }
  } catch (error) {
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}

export async function confirmUploadAction(
  rawKey: string
): Promise<ActionResponse<{ key: string; url: string; thumbUrl: string }>> {
  try {
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.upload, session.user.id);
    const parsed = confirmUploadSchema.safeParse({ key: rawKey });
    if (!parsed.success || !isValidMediaKey(parsed.data.key)) {
      throw new AppError("BAD_REQUEST", "Key media tidak valid.");
    }

    const key = parsed.data.key;
    const thumbKey = deriveThumbKey(key);

    const [fullHead, thumbHead] = await Promise.all([
      headR2Object(key),
      headR2Object(thumbKey),
    ]);

    if (!fullHead || !thumbHead) {
      const deleteResult = await deleteR2Objects([key, thumbKey]);
      const deletedSet = new Set(deleteResult.deleted);
      if (deletedSet.has(key) && deletedSet.has(thumbKey)) {
        await db.delete(mediaObjects).where(eq(mediaObjects.key, key));
      }
      throw new AppError(
        "BAD_REQUEST",
        "File gambar tidak ditemukan di penyimpanan R2. Silakan unggah ulang."
      );
    }

    const fullMime = fullHead.contentType?.split(";")[0]?.trim().toLowerCase();
    const thumbMime = thumbHead.contentType?.split(";")[0]?.trim().toLowerCase();
    const validContentType =
      (!fullMime || fullMime === "image/webp") &&
      (!thumbMime || thumbMime === "image/webp");
    const validSizes =
      fullHead.contentLength > 0 &&
      fullHead.contentLength <= FULL_MAX_BYTES &&
      thumbHead.contentLength > 0 &&
      thumbHead.contentLength <= THUMB_MAX_BYTES;

    if (!validContentType || !validSizes) {
      const deleteResult = await deleteR2Objects([key, thumbKey]);
      const deletedSet = new Set(deleteResult.deleted);
      if (deletedSet.has(key) && deletedSet.has(thumbKey)) {
        await db.delete(mediaObjects).where(eq(mediaObjects.key, key));
      }
      throw new AppError(
        "BAD_REQUEST",
        "Format atau ukuran file R2 tidak sesuai kebijakan WebP."
      );
    }

    const updated = await db
      .update(mediaObjects)
      .set({
        sizeBytes: fullHead.contentLength,
        thumbSizeBytes: thumbHead.contentLength,
      })
      .where(eq(mediaObjects.key, key))
      .returning({ key: mediaObjects.key });

    if (updated.length === 0) {
      await deleteR2Objects([key, thumbKey]);
      throw new AppError(
        "BAD_REQUEST",
        "Reservasi unggahan sudah dibatalkan atau tidak ditemukan. Silakan unggah ulang."
      );
    }

    revalidatePath("/admin/storage");
    revalidatePath("/admin");

    return {
      ok: true,
      data: {
        key,
        url: getPublicMediaUrl(key),
        thumbUrl: getPublicThumbUrl(key),
      },
    };
  } catch (error) {
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}

export async function abortUploadAction(rawKey: string): Promise<void> {
  try {
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.adminMutation, session.user.id);
    if (!isValidMediaKey(rawKey)) return;
    const thumbKey = deriveThumbKey(rawKey);
    const deleteResult = await deleteR2Objects([rawKey, thumbKey]);
    const deletedSet = new Set(deleteResult.deleted);
    if (deletedSet.has(rawKey) && deletedSet.has(thumbKey)) {
      await db.delete(mediaObjects).where(eq(mediaObjects.key, rawKey));
    }
  } catch (error) {
    console.warn("[upload] gagal membersihkan unggahan yang dibatalkan:", {
      rawKey,
      error,
    });
  }
}

export async function triggerOrphanCleanupAction(): Promise<
  ActionResponse<MediaCleanupResult>
> {
  try {
    const session = await requireAdminSession();
    await consumeRateLimit(RATE_LIMITS.adminMutation, session.user.id);
    const result = await runOrphanMediaCleanup();
    revalidatePath("/admin/storage");
    revalidatePath("/admin");
    return { ok: true, data: result };
  } catch (error) {
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}
