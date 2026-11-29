import { isValidMediaKey, deriveThumbKey } from "@/lib/media-key";

export type MediaVariant = "thumb" | "full";

export interface ResolveMediaOptions {
  thumbUrl?: string | null | undefined;
  variant?: MediaVariant;
  fallback?: string;
  mediaDomain?: string;
}

const DEFAULT_R2_PUBLIC_URL = "https://media-sb.raflisahrul.my.id";

function readConfiguredDomain(explicitDomain?: string): string | undefined {
  if (explicitDomain !== undefined) {
    return explicitDomain.trim() || undefined;
  }
  const configured = (
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    process.env.R2_PUBLIC_DOMAIN ||
    process.env.PUBLIC_MEDIA_PUBLIC_DOMAIN ||
    DEFAULT_R2_PUBLIC_URL
  ).trim();
  return configured || undefined;
}

export function getConfiguredMediaOrigin(explicitDomain?: string): string | null {
  const raw = readConfiguredDomain(explicitDomain);
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isAllowedMediaUrl(src: string, explicitDomain?: string): boolean {
  const value = src.trim();
  if (!value) return false;

  if (value.startsWith("/")) {
    return !value.startsWith("//") && !value.startsWith("/\\");
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  const configuredOrigin = getConfiguredMediaOrigin(explicitDomain);
  if (configuredOrigin && parsed.origin === configuredOrigin) {
    return true;
  }

  return false;
}

export function deriveThumbUrl(src: string, explicitDomain?: string): string {
  const value = src.trim();
  if (!value || value.startsWith("/")) return value;

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return value;
  }

  const configuredOrigin = getConfiguredMediaOrigin(explicitDomain);
  if (!configuredOrigin || parsed.origin !== configuredOrigin) {
    return value;
  }

  const lowerPath = parsed.pathname.toLowerCase();
  if (!lowerPath.endsWith(".webp") || lowerPath.endsWith("-thumb.webp")) {
    return value;
  }

  parsed.pathname = `${parsed.pathname.slice(0, -".webp".length)}-thumb.webp`;
  return parsed.toString();
}

export function keyToPublicUrl(
  keyOrUrl: string,
  variant: MediaVariant = "full",
  explicitDomain?: string
): string {
  const value = keyOrUrl.trim();
  if (!value) return "";
  if (value.startsWith("/") || /^https?:\/\//i.test(value)) {
    return variant === "thumb" ? deriveThumbUrl(value, explicitDomain) : value;
  }
  if (!isValidMediaKey(value)) return "";
  const domain = readConfiguredDomain(explicitDomain)?.replace(/\/+$/, "");
  if (!domain) return "";
  const finalKey = variant === "thumb" ? deriveThumbKey(value) : value;
  return `${domain}/${finalKey}`;
}

export function resolveMediaUrl(
  src: string | null | undefined,
  options: ResolveMediaOptions = {}
): string {
  const { thumbUrl, variant = "full", fallback = "", mediaDomain } = options;

  if (variant === "thumb" && thumbUrl) {
    const trimmedThumb = thumbUrl.trim();
    if (isAllowedMediaUrl(trimmedThumb, mediaDomain)) {
      return trimmedThumb;
    }
  }

  if (!src) return fallback;
  const trimmed = src.trim();

  if (isValidMediaKey(trimmed)) {
    const resolved = keyToPublicUrl(trimmed, variant, mediaDomain);
    return resolved || fallback;
  }

  if (!isAllowedMediaUrl(trimmed, mediaDomain)) {
    return fallback;
  }

  if (variant === "thumb") {
    return deriveThumbUrl(trimmed, mediaDomain);
  }

  return trimmed;
}
