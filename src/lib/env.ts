import { z } from "zod";

import { ConfigError } from "@/lib/errors";

const requiredTrimmedString = z
  .string({ error: "wajib diisi" })
  .trim()
  .min(1, "wajib diisi");

const optionalHttpsUrl = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value.replace(/\/+$/, "") : undefined))
  .refine(
    (value) => !value || /^https?:\/\//i.test(value),
    "harus diawali http:// atau https://"
  );

function optionalPositiveNumber(
  defaultValue: number,
  options?: { max?: number; integer?: boolean }
) {
  let schema = z.coerce.number().finite().positive();
  if (options?.integer) {
    schema = schema.int();
  }
  if (options?.max !== undefined) {
    schema = schema.max(options.max);
  }
  return z.preprocess(
    (value) =>
      value === undefined || (typeof value === "string" && value.trim() === "")
        ? defaultValue
        : value,
    schema
  );
}

const r2EnvSchema = z.object({
  R2_ACCOUNT_ID: z.string().trim().optional(),
  R2_ENDPOINT: optionalHttpsUrl,
  R2_ACCESS_KEY_ID: requiredTrimmedString,
  R2_SECRET_ACCESS_KEY: requiredTrimmedString,
  R2_BUCKET_NAME: requiredTrimmedString,
  NEXT_PUBLIC_R2_PUBLIC_URL: optionalHttpsUrl,
  R2_PUBLIC_DOMAIN: optionalHttpsUrl,
  PUBLIC_MEDIA_PUBLIC_DOMAIN: optionalHttpsUrl,
  R2_APP_QUOTA_MB: optionalPositiveNumber(2560, { integer: true }),
  MAX_UPLOAD_MB: optionalPositiveNumber(4, { max: 4 }),
});

export interface R2ServerConfig {
  accessKeyId: string;
  secretAccessKey: string;
  endpoint: string;
  bucketName: string;
  publicDomain: string;
  quotaMb: number;
  maxUploadMb: number;
}

export function isNonProductionMediaEnv(
  envSource: Record<string, string | undefined> = process.env
): boolean {
  if (envSource.VERCEL_ENV) {
    return envSource.VERCEL_ENV !== "production";
  }
  return envSource.NODE_ENV !== "production";
}

export function getPublicMediaDomain(): string {
  const raw =
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    process.env.R2_PUBLIC_DOMAIN ||
    process.env.PUBLIC_MEDIA_PUBLIC_DOMAIN ||
    "";
  return raw.trim().replace(/\/+$/, "");
}

export function getR2QuotaConfig(): { quotaMb: number; maxUploadMb: number } {
  const quotaParsed = optionalPositiveNumber(2560, { integer: true }).safeParse(
    process.env.R2_APP_QUOTA_MB
  );
  const maxParsed = optionalPositiveNumber(4, { max: 4 }).safeParse(
    process.env.MAX_UPLOAD_MB
  );
  return {
    quotaMb: quotaParsed.success ? quotaParsed.data : 2560,
    maxUploadMb: maxParsed.success ? maxParsed.data : 4,
  };
}

export function isR2Configured(): boolean {
  try {
    getR2ServerConfig();
    return true;
  } catch {
    return false;
  }
}

export function getR2ServerConfig(): R2ServerConfig {
  const parsed = r2EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join(".")} ${issue.message}`)
      .join("; ");
    throw new ConfigError(`Konfigurasi R2 tidak lengkap: ${problems}`);
  }

  const data = parsed.data;
  const endpoint =
    data.R2_ENDPOINT ||
    (data.R2_ACCOUNT_ID
      ? `https://${data.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
      : undefined);

  if (!endpoint || !endpoint.startsWith("https://")) {
    throw new ConfigError(
      "R2_ENDPOINT atau R2_ACCOUNT_ID wajib diisi untuk menghubungi Cloudflare R2."
    );
  }

  const publicDomain =
    data.NEXT_PUBLIC_R2_PUBLIC_URL ||
    data.R2_PUBLIC_DOMAIN ||
    data.PUBLIC_MEDIA_PUBLIC_DOMAIN;
  if (!publicDomain || !publicDomain.startsWith("https://")) {
    throw new ConfigError(
      "NEXT_PUBLIC_R2_PUBLIC_URL (atau R2_PUBLIC_DOMAIN) wajib memakai https://."
    );
  }

  return {
    accessKeyId: data.R2_ACCESS_KEY_ID,
    secretAccessKey: data.R2_SECRET_ACCESS_KEY,
    endpoint,
    bucketName: data.R2_BUCKET_NAME,
    publicDomain,
    quotaMb: data.R2_APP_QUOTA_MB,
    maxUploadMb: data.MAX_UPLOAD_MB,
  };
}

export function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS;
  if (!raw) return [];
  return raw
    .split(",")
    .map((origin) => {
      const trimmed = origin.trim().replace(/\/+$/, "");
      if (!trimmed) return "";
      try {
        return new URL(trimmed).origin;
      } catch {
        return trimmed;
      }
    })
    .filter(Boolean);
}
