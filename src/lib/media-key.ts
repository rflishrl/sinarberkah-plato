const UUID_PATTERN =
  "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const CANONICAL_FULL_KEY_RE = new RegExp(`^(?:dev\\/)?${UUID_PATTERN}\\.webp$`);
const CANONICAL_OBJECT_KEY_RE = new RegExp(
  `^(?:dev\\/)?${UUID_PATTERN}(?:-thumb)?\\.webp$`
);

export const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

export function isLegacyMediaUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

export function isValidMediaKey(key: string): boolean {
  return CANONICAL_FULL_KEY_RE.test(key);
}

export function isValidObjectKey(key: string): boolean {
  return CANONICAL_OBJECT_KEY_RE.test(key);
}

export function deriveThumbKey(fullKey: string): string {
  if (!isValidMediaKey(fullKey)) {
    throw new Error("Key media tidak valid.");
  }
  return fullKey.replace(/\.webp$/, "-thumb.webp");
}

export function extractCanonicalKeyFromHttpsUrl(
  value: string
): { origin: string; key: string } | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.search || parsed.hash) {
      return null;
    }
    const candidateKey = parsed.pathname.replace(/^\/+/, "");
    if (!isValidMediaKey(candidateKey)) return null;
    return { origin: parsed.origin, key: candidateKey };
  } catch {
    return null;
  }
}

export function isAcceptedMediaInput(value: string): boolean {
  return (
    isValidMediaKey(value) || extractCanonicalKeyFromHttpsUrl(value) !== null
  );
}

export function comparableMediaRef(value: string): string {
  return extractCanonicalKeyFromHttpsUrl(value)?.key ?? value;
}
