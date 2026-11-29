import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { getAllowedOrigins } from "@/lib/env";
import { AppError, ConfigError } from "@/lib/errors";

export function safeEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

function normalizeHostHeader(rawHost: string | null | undefined, protocol = "https:"): string | null {
  const trimmed = rawHost?.trim();
  if (!trimmed) return null;
  try {
    return new URL(`${protocol}//${trimmed}`).host;
  } catch {
    return null;
  }
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  let originUrl: URL | null = null;
  try {
    originUrl = origin ? new URL(origin) : null;
  } catch {
    originUrl = null;
  }
  const rawExpectedHost =
    request.headers.get("x-forwarded-host")?.split(",")[0] ??
    request.headers.get("host");
  const expectedHost = normalizeHostHeader(
    rawExpectedHost,
    originUrl?.protocol || "https:"
  );
  if (!originUrl || !expectedHost || originUrl.host !== expectedHost) {
    throw new AppError("FORBIDDEN", "Asal permintaan tidak diizinkan.");
  }
}

export function applyCors(request: Request, response: Response): void {
  const origin = request.headers.get("origin");
  if (origin && getAllowedOrigins().includes(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, x-request-id"
    );
    response.headers.append("Vary", "Origin");
  }
}

export function handlePreflight(request: Request): Response {
  const origin = request.headers.get("origin");
  const headers = new Headers();
  if (origin && getAllowedOrigins().includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
    headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, x-request-id"
    );
    headers.set("Access-Control-Max-Age", "86400");
    headers.append("Vary", "Origin");
  }
  return new Response(null, { status: 204, headers });
}

export function jsonSuccess<T>(
  request: Request,
  data: T,
  options?: { status?: number; cors?: boolean }
): Response {
  const requestId = request.headers.get("x-vercel-id") ?? crypto.randomUUID();
  const response = Response.json(
    { success: true, data },
    { status: options?.status ?? 200 }
  );
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("x-request-id", requestId);
  if (options?.cors) applyCors(request, response);
  return response;
}

export function jsonError(
  request: Request,
  error: unknown,
  options?: { cors?: boolean }
): Response {
  const requestId = request.headers.get("x-vercel-id") ?? crypto.randomUUID();
  let status = 500;
  let message = "Terjadi kesalahan pada server.";
  let retryAfter: number | undefined;

  if (error instanceof AppError) {
    status = error.status;
    message = error.message;
    retryAfter = error.retryAfterSeconds;
  } else if (error instanceof z.ZodError) {
    status = 422;
    message = error.issues[0]?.message ?? "Data yang dikirim tidak valid.";
  } else if (error instanceof ConfigError) {
    status = 500;
    message = "Server belum dikonfigurasi dengan benar.";
  } else {
    console.error("[api] error tak terduga:", error);
  }

  const response = Response.json({ success: false, error: message }, { status });
  if (retryAfter !== undefined) {
    response.headers.set("Retry-After", String(retryAfter));
  }
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("x-request-id", requestId);
  if (options?.cors) applyCors(request, response);
  return response;
}
