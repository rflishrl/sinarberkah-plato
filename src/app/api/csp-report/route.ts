import type { NextRequest } from "next/server";

import { AppError } from "@/lib/errors";
import { consumeRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";

const MAX_REPORT_BYTES = 16_384;

function stripQueryAndHash(raw: unknown): string | undefined {
  if (typeof raw !== "string" || !raw) return undefined;
  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return raw.slice(0, 120);
  }
}

async function readBoundedText(
  request: NextRequest,
  maxBytes: number
): Promise<{ text: string; tooLarge: boolean }> {
  if (!request.body) {
    return { text: "", tooLarge: false };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { text: "", tooLarge: true };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { text: new TextDecoder().decode(merged), tooLarge: false };
}

export async function POST(request: NextRequest) {
  const lengthHeader = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(lengthHeader) && lengthHeader > MAX_REPORT_BYTES) {
    return new Response(null, { status: 413 });
  }

  try {
    await consumeRateLimit(RATE_LIMITS.cspReport, getClientIp(request));
  } catch (error) {
    if (error instanceof AppError && error.status === 429) {
      return new Response(null, { status: 429 });
    }
  }

  try {
    const { text, tooLarge } = await readBoundedText(request, MAX_REPORT_BYTES);
    if (tooLarge) {
      return new Response(null, { status: 413 });
    }
    if (text) {
      const payload = JSON.parse(text) as unknown;
      const items = Array.isArray(payload) ? payload : [payload];
      for (const item of items.slice(0, 5)) {
        if (item && typeof item === "object") {
          const rec = item as Record<string, unknown>;
          const body =
            (rec.body as Record<string, unknown> | undefined) ??
            (rec["csp-report"] as Record<string, unknown> | undefined) ??
            rec;
          console.warn("[csp-report]", {
            type: typeof rec.type === "string" ? rec.type : "csp-violation",
            directive:
              body.effectiveDirective ??
              body["effective-directive"] ??
              body.violatedDirective,
            blocked: stripQueryAndHash(
              body.blockedURL ?? body["blocked-uri"]
            ),
            document: stripQueryAndHash(
              body.documentURL ?? body["document-uri"] ?? rec.url
            ),
          });
        }
      }
    }
  } catch {
    // Ignore malformed report payloads to prevent noisy log flooding
  }

  return new Response(null, { status: 204 });
}
