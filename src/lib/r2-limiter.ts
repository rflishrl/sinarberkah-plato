import { asc, desc, eq, inArray, lt, sql } from "drizzle-orm";

import { db, getNeonSql } from "@/db";
import { galleryItems, mediaObjects, products } from "@/db/schema";
import {
  getPublicMediaDomain,
  getR2QuotaConfig,
  isNonProductionMediaEnv,
  isR2Configured,
} from "@/lib/env";
import { AppError } from "@/lib/errors";
import {
  comparableMediaRef,
  deriveThumbKey,
  FULL_MAX_BYTES,
  isValidMediaKey,
  MAX_IMAGE_PIXELS,
  THUMB_MAX_BYTES,
} from "@/lib/media-key";
import {
  deleteR2Objects,
  getPublicMediaUrl,
  getPublicThumbUrl,
  resolveDeletableR2Key,
} from "@/lib/r2";
import { purgeExpiredRateLimits } from "@/lib/rate-limit";
import type { UploadFolder } from "@/lib/validations/upload";

export const BYTES_PER_MIB = 1024 * 1024;
export { FULL_MAX_BYTES, THUMB_MAX_BYTES, MAX_IMAGE_PIXELS };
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
  const { quotaMb } = getR2QuotaConfig();
  const quotaBytes = Math.trunc(quotaMb) * BYTES_PER_MIB;
  const incomingBytes = Math.trunc(input.sizeBytes) + Math.trunc(input.thumbSizeBytes);
  const neonSql = getNeonSql();

  // Separate statements inside an HTTP transaction so statement 2 gets a fresh
  // READ COMMITTED snapshot after pg_advisory_xact_lock is acquired.
  const results = await neonSql.transaction((txn) => [
    txn`SELECT pg_advisory_xact_lock(hashtext('sinarberkah_r2_quota'))`,
    txn`
      INSERT INTO media_objects (key, folder, size_bytes, thumb_size_bytes, content_type, width, height)
      SELECT
        ${input.key},
        ${input.folder},
        ${input.sizeBytes}::bigint,
        ${input.thumbSizeBytes}::bigint,
        'image/webp',
        ${input.width}::integer,
        ${input.height}::integer
      FROM (
        SELECT COALESCE(SUM(size_bytes + thumb_size_bytes), 0)::bigint AS used_bytes
        FROM media_objects
        WHERE key <> ${input.key}
      ) AS current_usage
      WHERE current_usage.used_bytes + ${incomingBytes}::bigint <= ${quotaBytes}::bigint
      ON CONFLICT (key) DO UPDATE
      SET
        folder = EXCLUDED.folder,
        size_bytes = EXCLUDED.size_bytes,
        thumb_size_bytes = EXCLUDED.thumb_size_bytes,
        content_type = 'image/webp',
        width = EXCLUDED.width,
        height = EXCLUDED.height
      RETURNING key
    `,
  ]);

  const insertedRows = results[1] ?? [];
  if (insertedRows.length === 0) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      "Kuota penyimpanan media R2 aplikasi penuh. Hapus media lama terlebih dahulu."
    );
  }
}

export async function getTrackedMediaSize(key: string): Promise<number | null> {
  if (!isValidMediaKey(key)) return null;
  const rows = await db
    .select({
      sizeBytes: mediaObjects.sizeBytes,
      thumbSizeBytes: mediaObjects.thumbSizeBytes,
    })
    .from(mediaObjects)
    .where(eq(mediaObjects.key, key))
    .limit(1);
  if (rows.length === 0) return null;
  return Number(rows[0].sizeBytes) + Number(rows[0].thumbSizeBytes);
}

export async function requireTrackedMediaSize(key: string): Promise<number> {
  const size = await getTrackedMediaSize(key);
  if (size === null) {
    throw new AppError(
      "VALIDATION",
      "Foto belum terkonfirmasi di penyimpanan R2. Silakan unggah ulang."
    );
  }
  return size;
}

export async function deleteStoredMedia(
  keyOrUrl: string | null | undefined
): Promise<void> {
  if (!keyOrUrl) return;
  const r2Key = resolveDeletableR2Key(keyOrUrl);
  if (!r2Key) return;

  try {
    const referencedKeys = await listReferencedMediaKeys();
    if (referencedKeys.has(r2Key)) {
      return;
    }

    if (!isR2Configured()) {
      console.warn("[r2] R2 belum dikonfigurasi; entri media_objects dipertahankan:", {
        key: r2Key,
      });
      return;
    }

    const thumbKey = deriveThumbKey(r2Key);
    const result = await deleteR2Objects([r2Key, thumbKey]);
    for (const failure of result.failed) {
      console.error("[r2] gagal menghapus objek:", failure);
    }

    const deletedSet = new Set(result.deleted);
    if (deletedSet.has(r2Key) && deletedSet.has(thumbKey)) {
      await db.delete(mediaObjects).where(eq(mediaObjects.key, r2Key));
    }
  } catch (error) {
    console.error("[r2] gagal menghapus media lama:", { key: r2Key, error });
  }
}

const INLINE_R2_KEY_RE =
  /(?:^|[^a-z0-9_-])((?:dev\/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:-thumb)?\.webp)(?=$|[^a-z0-9_-])/gi;

function collectInlineMediaRefs(text: unknown, out: Set<string>): void {
  if (typeof text !== "string" || !text) return;
  for (const match of text.matchAll(INLINE_R2_KEY_RE)) {
    const key = match[1];
    if (key) {
      out.add(key.toLowerCase().replace(/-thumb\.webp$/, ".webp"));
    }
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
  includeItems?: boolean;
}): Promise<MediaStorageSummaryDto> {
  const requestedPage = Math.max(1, params?.page ?? 1);
  const limit = Math.min(50, Math.max(1, params?.limit ?? 10));
  const includeItems = params?.includeItems !== false;

  const { quotaMb, maxUploadMb } = getR2QuotaConfig();
  const [usageSummary, entries, referencedKeys] = await Promise.all([
    getMediaUsageSummary(),
    db
      .select({
        key: mediaObjects.key,
        createdAt: mediaObjects.createdAt,
      })
      .from(mediaObjects)
      .orderBy(desc(mediaObjects.createdAt)),
    listReferencedMediaKeys(),
  ]);

  const totalPages = Math.max(1, Math.ceil(usageSummary.totalCount / limit));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * limit;

  const pageRows =
    includeItems && usageSummary.totalCount > 0
      ? await db
          .select()
          .from(mediaObjects)
          .orderBy(desc(mediaObjects.createdAt))
          .limit(limit)
          .offset(offset)
      : [];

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
      totalPages,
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

  const oldCandidates = await db
    .select()
    .from(mediaObjects)
    .where(lt(mediaObjects.createdAt, olderThan))
    .orderBy(asc(mediaObjects.createdAt), asc(mediaObjects.key));

  const orphans = oldCandidates
    .filter((row) => !referencedKeys.has(row.key))
    .slice(0, 500);

  if (orphans.length === 0) {
    return {
      scanned: 0,
      deleted: 0,
      r2: { scanned: 0, deleted: 0 },
      purgedRateLimits,
    };
  }

  const keysToDelete: string[] = [];
  for (const orphan of orphans) {
    keysToDelete.push(orphan.key, deriveThumbKey(orphan.key));
  }

  const deleteResult = await deleteR2Objects(keysToDelete);
  for (const failure of deleteResult.failed) {
    console.error("[cleanup] gagal menghapus objek R2:", failure);
  }
  const deletedSet = new Set(deleteResult.deleted);
  const removedKeys = orphans
    .filter(
      (orphan) =>
        deletedSet.has(orphan.key) && deletedSet.has(deriveThumbKey(orphan.key))
    )
    .map((orphan) => orphan.key);

  if (removedKeys.length > 0) {
    await db.delete(mediaObjects).where(inArray(mediaObjects.key, removedKeys));
  }

  return {
    scanned: orphans.length,
    deleted: removedKeys.length,
    r2: { scanned: orphans.length, deleted: removedKeys.length },
    purgedRateLimits,
  };
}
