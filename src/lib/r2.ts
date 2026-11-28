import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { getPublicMediaDomain, getR2ServerConfig, isNonProductionMediaEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import {
  deriveThumbKey,
  extractCanonicalKeyFromHttpsUrl,
  IMMUTABLE_CACHE_CONTROL,
  isLegacyMediaUrl,
  isValidMediaKey,
  isValidObjectKey,
} from "@/lib/media-key";

let cachedS3Client: { key: string; client: S3Client } | undefined;

function getS3Client(): { client: S3Client; bucketName: string } {
  const config = getR2ServerConfig();
  const cacheKey = `${config.endpoint}|${config.accessKeyId}|${config.bucketName}`;
  if (!cachedS3Client || cachedS3Client.key !== cacheKey) {
    cachedS3Client = {
      key: cacheKey,
      client: new S3Client({
        region: "auto",
        endpoint: config.endpoint,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
        forcePathStyle: true,
      }),
    };
  }
  return { client: cachedS3Client.client, bucketName: config.bucketName };
}

export function assertValidMediaKey(key: string): string {
  if (!isValidMediaKey(key)) {
    throw new AppError("BAD_REQUEST", "Key media tidak valid.");
  }
  return key;
}

export function assertValidObjectKey(key: string): string {
  if (!isValidObjectKey(key)) {
    throw new AppError("BAD_REQUEST", "Key objek media tidak valid.");
  }
  return key;
}

export function generateMediaKey(nonProd = isNonProductionMediaEnv()): string {
  const uuid = crypto.randomUUID().toLowerCase();
  return nonProd ? `dev/${uuid}.webp` : `${uuid}.webp`;
}

export function getPublicMediaUrl(keyOrUrl: string): string {
  if (!keyOrUrl) return "";
  if (isLegacyMediaUrl(keyOrUrl)) return keyOrUrl;
  const key = assertValidMediaKey(keyOrUrl);
  const domain = getPublicMediaDomain();
  if (!domain) return key;
  return `${domain}/${key}`;
}

export function getPublicThumbUrl(keyOrUrl: string): string {
  if (!keyOrUrl) return "";
  if (isLegacyMediaUrl(keyOrUrl)) return keyOrUrl;
  const thumbKey = deriveThumbKey(assertValidMediaKey(keyOrUrl));
  const domain = getPublicMediaDomain();
  if (!domain) return thumbKey;
  return `${domain}/${thumbKey}`;
}

export function normalizeMediaInputForStorage(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (isValidMediaKey(trimmed)) return trimmed;

  const extracted = extractCanonicalKeyFromHttpsUrl(trimmed);
  if (!extracted) {
    throw new AppError(
      "VALIDATION",
      "Alamat foto tidak berasal dari penyimpanan yang diizinkan."
    );
  }

  const configuredDomain = getPublicMediaDomain();
  if (!configuredDomain) {
    throw new AppError(
      "VALIDATION",
      "Domain media R2 belum dikonfigurasi untuk menerima URL R2."
    );
  }

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(configuredDomain).origin;
  } catch (error) {
    throw new AppError(
      "VALIDATION",
      "Domain media R2 tidak valid di konfigurasi server.",
      { cause: error }
    );
  }

  if (extracted.origin !== expectedOrigin) {
    throw new AppError(
      "VALIDATION",
      "Alamat foto tidak berasal dari domain media aplikasi."
    );
  }

  return extracted.key;
}

export function resolveDeletableR2Key(keyOrUrl: string): string | null {
  if (!keyOrUrl) return null;
  if (isValidMediaKey(keyOrUrl)) return keyOrUrl;

  const extracted = extractCanonicalKeyFromHttpsUrl(keyOrUrl);
  if (!extracted) return null;

  const configuredDomain = getPublicMediaDomain();
  if (!configuredDomain) return null;
  try {
    if (new URL(configuredDomain).origin !== extracted.origin) return null;
  } catch {
    return null;
  }
  return extracted.key;
}

export async function createPresignedPutUrl(params: {
  key: string;
  contentLength: number;
  contentType: "image/webp";
  expiresInSeconds?: number;
}): Promise<string> {
  const key = assertValidObjectKey(params.key);
  const { client, bucketName } = getS3Client();

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    ContentType: params.contentType,
    ContentLength: params.contentLength,
    CacheControl: IMMUTABLE_CACHE_CONTROL,
  });

  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 120,
    signableHeaders: new Set(["content-type", "content-length", "cache-control"]),
  });
}

export async function headR2Object(
  rawKey: string
): Promise<{ contentLength: number; contentType: string | null; etag: string | null } | null> {
  const key = assertValidObjectKey(rawKey);
  const { client, bucketName } = getS3Client();
  try {
    const res = await client.send(
      new HeadObjectCommand({
        Bucket: bucketName,
        Key: key,
      })
    );
    return {
      contentLength: Number(res.ContentLength ?? 0),
      contentType: res.ContentType ?? null,
      etag: res.ETag ?? null,
    };
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
      ?.httpStatusCode;
    if (status === 404) return null;
    throw new AppError("UNAVAILABLE", "Gagal memverifikasi objek di penyimpanan R2.", {
      cause: error,
    });
  }
}

export async function deleteR2Objects(
  keys: string[]
): Promise<{ deleted: string[]; failed: Array<{ key: string; message: string }> }> {
  const { client, bucketName } = getS3Client();
  const deleted: string[] = [];
  const failed: Array<{ key: string; message: string }> = [];

  for (const rawKey of keys) {
    const key = assertValidObjectKey(rawKey);
    try {
      await client.send(
        new DeleteObjectCommand({
          Bucket: bucketName,
          Key: key,
        })
      );
      deleted.push(key);
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
        ?.httpStatusCode;
      if (status === 404) {
        deleted.push(key);
      } else {
        failed.push({
          key,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  return { deleted, failed };
}
