import { desc, eq, lt, sql } from "drizzle-orm";

import { db } from "@/db";
import { galleryItems, mediaObjects, products } from "@/db/schema";
import {
  getPublicMediaDomain,
  getR2QuotaConfig,
  isNonProductionMediaEnv,
  isR2Configured,
} from "@/lib/env";
import { AppError } from "@/lib/errors";
import { comparableMediaRef, deriveThumbKey, isValidMediaKey } from "@/lib/media-key";
import {
  deleteR2Objects,
  getPublicMediaUrl,
  getPublicThumbUrl,
  resolveDeletableR2Key,
} from "@/lib/r2";
import { purgeExpiredRateLimits } from "@/lib/rate-limit";
import type { UploadFolder } from "@/lib/validations/upload";

export const BYTES_PER_MIB = 1024 * 1024;
export const FULL_MAX_BYTES = 1_048_576; // 1 MB (legacy FULL_MAX_BYTES)
export const THUMB_MAX_BYTES = 262_144; // 256 KB
export const MAX_IMAGE_PIXELS = 50_000_000;
export const MIN_ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;

export type MediaQuotaStatus = "normal" | "warning" | "critical";

export interface MediaUsageSummary {
  totalBytes: number;
  totalThumbBytes: number;
  totalCount: number;
}

export interface MediaAssetItem {
  key: string;
  url: string;
  thumbUrl: string;
  folder: string;
  sizeBytes: number;
  thumbSizeBytes: number;
  totalBytes: number;
  width: number;
  height: number;
  contentType: string;
  isReferenced: boolean;
  isEligibleForCleanup: boolean;
  createdAt: string;
}

export interface MediaStorageSummaryDto {
  usage: {
    usedBytes: number;
    fullBytes: number;
    thumbBytes: number;
    quotaMb: number;
    quotaBytes: number;
    remainingBytes: number;
    usedPercent: number;
    status: MediaQuotaStatus;
    totalCount: number;
    activeCount: number;
    orphanCount: number;
    gracePeriodOrphanCount: number;
    eligibleCleanupCount: number;
  };
  config: {
    provider: "r2";
    bucketName: string | null;
    publicDomainConfigured: boolean;
    keyPrefix: string;
    environment: string;
    quotaMb: number;
    maxUploadMb: number;
  };
  items: MediaAssetItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export function resolveQuotaStatus(usedPercent: number): MediaQuotaStatus {
  if (usedPercent >= 90) return "critical";
  if (usedPercent >= 70) return "warning";
  return "normal";
}

export async function getMediaUsageSummary(): Promise<MediaUsageSummary> {
  const rows = await db
    .select({
      totalBytes: sql<number>`COALESCE(SUM(${mediaObjects.sizeBytes}), 0)`,
      totalThumbBytes: sql<number>`COALESCE(SUM(${mediaObjects.thumbSizeBytes}), 0)`,
      totalCount: sql<number>`COUNT(*)`,
    })
    .from(mediaObjects);

  const row = rows[0];
  return {
    totalBytes: Number(row?.totalBytes ?? 0),
    totalThumbBytes: Number(row?.totalThumbBytes ?? 0),
    totalCount: Number(row?.totalCount ?? 0),
  };
}

export async function enforceR2BucketQuota(params: {
  fullSizeBytes: number;
  thumbSizeBytes: number;
  width: number;
  height: number;
}): Promise<void> {
  const { quotaMb, maxUploadMb } = getR2QuotaConfig();
  const maxRawBytes = maxUploadMb * BYTES_PER_MIB;

  if (params.fullSizeBytes <= 0 || params.thumbSizeBytes <= 0) {
    throw new AppError("BAD_REQUEST", "File foto tidak boleh kosong.");
  }

  if (params.fullSizeBytes > FULL_MAX_BYTES) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      "Ukuran gambar WebP melebihi batas maksimal 1 MB. Perkecil resolusi atau gunakan gambar lain."
    );
  }

  if (params.thumbSizeBytes > THUMB_MAX_BYTES) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      "Ukuran thumbnail WebP terlalu besar (maksimal 256 KB)."
    );
  }

  if (params.fullSizeBytes + params.thumbSizeBytes > maxRawBytes) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      `Ukuran foto maksimal ${maxUploadMb} MB.`
    );
  }

  if (params.width * params.height > MAX_IMAGE_PIXELS) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      "Resolusi gambar terlalu besar (maksimal 50 megapiksel)."
    );
  }

  const quotaBytes = quotaMb * BYTES_PER_MIB;
  const usage = await getMediaUsageSummary();
  const currentUsed = usage.totalBytes + usage.totalThumbBytes;
  const incomingBytes = params.fullSizeBytes + params.thumbSizeBytes;

  if (currentUsed + incomingBytes > quotaBytes) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      "Kuota penyimpanan media R2 aplikasi penuh. Hapus media lama terlebih dahulu."
    );
  }
}

export async function reserveMediaObject(input: {
  key: string;
  folder: UploadFolder;
  sizeBytes: number;
  thumbSizeBytes: number;
  width: number;
  height: number;
}): Promise<void> {
  await db
    .insert(mediaObjects)
    .values({
      key: input.key,
      folder: input.folder,
      sizeBytes: input.sizeBytes,
      thumbSizeBytes: input.thumbSizeBytes,
      contentType: "image/webp",
      width: input.width,
      height: input.height,
    })
    .onConflictDoUpdate({
      target: mediaObjects.key,
      set: {
        folder: input.folder,
        sizeBytes: input.sizeBytes,
        thumbSizeBytes: input.thumbSizeBytes,
        contentType: "image/webp",
        width: input.width,
        height: input.height,
      },
    });
}

export async function getTrackedMediaSize(key: string): Promise<number> {
  if (!isValidMediaKey(key)) return 0;
  const rows = await db
    .select({
      sizeBytes: mediaObjects.sizeBytes,
      thumbSizeBytes: mediaObjects.thumbSizeBytes,
    })
    .from(mediaObjects)
    .where(eq(mediaObjects.key, key))
    .limit(1);
  if (rows.length === 0) return 0;
  return Number(rows[0].sizeBytes) + Number(rows[0].thumbSizeBytes);
}

export async function deleteStoredMedia(
  keyOrUrl: string | null | undefined
): Promise<void> {
  if (!keyOrUrl) return;
  const r2Key = resolveDeletableR2Key(keyOrUrl);
  if (!r2Key) return;

  try {
    if (isR2Configured()) {
      const thumbKey = deriveThumbKey(r2Key);
      const result = await deleteR2Objects([r2Key, thumbKey]);
      for (const failure of result.failed) {
        console.error("[r2] gagal menghapus objek:", failure);
      }
    }
    await db.delete(mediaObjects).where(eq(mediaObjects.key, r2Key));
  } catch (error) {
    console.error("[r2] gagal menghapus media lama:", { key: r2Key, error });
  }
}

const INLINE_R2_KEY_RE =
  /\b(?:dev\/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:-thumb)?\.webp\b/gi;

function collectInlineMediaRefs(text: unknown, out: Set<string>): void {
  if (typeof text !== "string" || !text) return;
  for (const match of text.matchAll(INLINE_R2_KEY_RE)) {
    out.add(match[0].replace(/-thumb\.webp$/, ".webp"));
  }
}

export async function listReferencedMediaKeys(): Promise<Set<string>> {
  const [productRows, galleryRows] = await Promise.all([
    db
      .select({
        imageUrl: products.imageUrl,
        imageKey: products.imageKey,
        description: products.description,
      })
      .from(products),
    db
      .select({
        imageUrl: galleryItems.imageUrl,
        imageKey: galleryItems.imageKey,
        description: galleryItems.description,
      })
      .from(galleryItems),
  ]);

  const rawRefs = new Set<string>();
  for (const row of productRows) {
    if (row.imageUrl) rawRefs.add(row.imageUrl);
    if (row.imageKey) rawRefs.add(row.imageKey);
    collectInlineMediaRefs(row.description, rawRefs);
  }
  for (const row of galleryRows) {
    if (row.imageUrl) rawRefs.add(row.imageUrl);
    if (row.imageKey) rawRefs.add(row.imageKey);
    collectInlineMediaRefs(row.description, rawRefs);
  }

  const canonical = new Set<string>();
  for (const ref of rawRefs) {
    const token = comparableMediaRef(ref);
    if (isValidMediaKey(token)) {
      canonical.add(token);
    }
  }
  return canonical;
}

export async function getMediaStorageSummary(params?: {
  page?: number;
  limit?: number;
}): Promise<MediaStorageSummaryDto> {
  const page = Math.max(1, params?.page ?? 1);
  const limit = Math.min(50, Math.max(1, params?.limit ?? 10));
  const offset = (page - 1) * limit;

  const { quotaMb, maxUploadMb } = getR2QuotaConfig();
  const [usageSummary, entries, pageRows, referencedKeys] = await Promise.all([
    getMediaUsageSummary(),
    db
      .select({
        key: mediaObjects.key,
        createdAt: mediaObjects.createdAt,
      })
      .from(mediaObjects)
      .orderBy(desc(mediaObjects.createdAt)),
    db
      .select()
      .from(mediaObjects)
      .orderBy(desc(mediaObjects.createdAt))
      .limit(limit)
      .offset(offset),
    listReferencedMediaKeys(),
  ]);

  const cutoffMs = Date.now() - MIN_ORPHAN_AGE_MS;
  let activeCount = 0;
  let orphanCount = 0;
  let gracePeriodOrphanCount = 0;
  let eligibleCleanupCount = 0;

  for (const entry of entries) {
    if (referencedKeys.has(entry.key)) {
      activeCount += 1;
    } else {
      orphanCount += 1;
      const createdMs = entry.createdAt.getTime();
      if (Number.isFinite(createdMs) && createdMs < cutoffMs) {
        eligibleCleanupCount += 1;
      } else {
        gracePeriodOrphanCount += 1;
      }
    }
  }

  const fullBytes = usageSummary.totalBytes;
  const thumbBytes = usageSummary.totalThumbBytes;
  const usedBytes = fullBytes + thumbBytes;
  const quotaBytes = quotaMb * BYTES_PER_MIB;
  const remainingBytes = Math.max(0, quotaBytes - usedBytes);
  const usedPercent =
    quotaBytes > 0
      ? Number(Math.min(100, (usedBytes / quotaBytes) * 100).toFixed(1))
      : 0;

  const items: MediaAssetItem[] = pageRows.map((row) => {
    const isReferenced = referencedKeys.has(row.key);
    const createdMs = row.createdAt.getTime();
    const isEligibleForCleanup =
      !isReferenced && Number.isFinite(createdMs) && createdMs < cutoffMs;

    return {
      key: row.key,
      url: getPublicMediaUrl(row.key),
      thumbUrl: getPublicThumbUrl(row.key),
      folder: row.folder,
      sizeBytes: Number(row.sizeBytes),
      thumbSizeBytes: Number(row.thumbSizeBytes),
      totalBytes: Number(row.sizeBytes) + Number(row.thumbSizeBytes),
      width: row.width,
      height: row.height,
      contentType: row.contentType,
      isReferenced,
      isEligibleForCleanup,
      createdAt: row.createdAt.toISOString(),
    };
  });

  const nonProd = isNonProductionMediaEnv();

  return {
    usage: {
      usedBytes,
      fullBytes,
      thumbBytes,
      quotaMb,
      quotaBytes,
      remainingBytes,
      usedPercent,
      status: resolveQuotaStatus(usedPercent),
      totalCount: usageSummary.totalCount,
      activeCount,
      orphanCount,
      gracePeriodOrphanCount,
      eligibleCleanupCount,
    },
    config: {
      provider: "r2",
      bucketName: process.env.R2_BUCKET_NAME?.trim() || null,
      publicDomainConfigured: Boolean(getPublicMediaDomain()),
      keyPrefix: nonProd ? "dev/" : "(root)",
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
      quotaMb,
      maxUploadMb,
    },
    items,
    pagination: {
      page,
      limit,
      total: usageSummary.totalCount,
      totalPages: Math.max(1, Math.ceil(usageSummary.totalCount / limit)),
    },
  };
}

export interface MediaCleanupResult {
  scanned: number;
  deleted: number;
  r2: { scanned: number; deleted: number };
  purgedRateLimits: number;
}

export async function runOrphanMediaCleanup(): Promise<MediaCleanupResult> {
  const purgedRateLimits = await purgeExpiredRateLimits();
  const olderThan = new Date(Date.now() - MIN_ORPHAN_AGE_MS);
  const referencedKeys = await listReferencedMediaKeys();

  if (!isR2Configured()) {
    return {
      scanned: 0,
      deleted: 0,
      r2: { scanned: 0, deleted: 0 },
      purgedRateLimits,
    };
  }

  const candidates = await db
    .select()
    .from(mediaObjects)
    .where(lt(mediaObjects.createdAt, olderThan))
    .limit(500);

  const orphans = candidates.filter((row) => !referencedKeys.has(row.key));
  if (orphans.length === 0) {
    return {
      scanned: candidates.length,
      deleted: 0,
      r2: { scanned: candidates.length, deleted: 0 },
      purgedRateLimits,
    };
  }

  const keysToDelete: string[] = [];
  for (const orphan of orphans) {
    keysToDelete.push(orphan.key, deriveThumbKey(orphan.key));
  }

  const deleteResult = await deleteR2Objects(keysToDelete);
  const deletedSet = new Set(deleteResult.deleted);
  const removedKeys = orphans
    .filter(
      (orphan) =>
        deletedSet.has(orphan.key) && deletedSet.has(deriveThumbKey(orphan.key))
    )
    .map((orphan) => orphan.key);

  let dbDeleted = 0;
  for (const key of removedKeys) {
    await db.delete(mediaObjects).where(eq(mediaObjects.key, key));
    dbDeleted += 1;
  }

  return {
    scanned: candidates.length,
    deleted: dbDeleted,
    r2: { scanned: candidates.length, deleted: dbDeleted },
    purgedRateLimits,
  };
}
