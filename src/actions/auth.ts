"use server";

import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { z } from "zod";

import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { AppError, toSafeErrorMessage } from "@/lib/errors";
import {
  consumeRateLimit,
  getClientIpFromHeaders,
  RATE_LIMITS,
  resetRateLimit,
} from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Email tidak valid.")),
  password: z.string().min(1, "Password wajib diisi.").max(200),
  turnstileToken: z.string().min(1, "Verifikasi keamanan Turnstile diperlukan."),
  website: z.string().optional(),
});

export type LoginActionResult =
  | { ok: true; email: string }
  | { ok: false; error: string; retryAfterSeconds?: number };

export async function loginAdminAction(rawInput: {
  email: string;
  password: string;
  turnstileToken: string;
  website?: string;
}): Promise<LoginActionResult> {
  try {
    const normalizedEmail = (rawInput.email ?? "").trim().toLowerCase().slice(0, 320);

    if ((rawInput.website ?? "").trim().length > 0) {
      return { ok: true, email: normalizedEmail };
    }

    const requestHeaders = await headers();
    const clientIp = getClientIpFromHeaders(requestHeaders);
    const loginKey = `${clientIp}:${normalizedEmail || "anonymous"}`;

    await consumeRateLimit(RATE_LIMITS.login, loginKey, { failClosed: true });

    const parsed = loginSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data login tidak valid.",
      };
    }

    const turnstile = await verifyTurnstile(
      parsed.data.turnstileToken,
      "login",
      clientIp
    );
    if (!turnstile.success) {
      return {
        ok: false,
        error: "Verifikasi gagal. Muat ulang halaman dan coba lagi.",
      };
    }

    const result = await auth.api.signInEmail({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
      },
      headers: requestHeaders,
    });

    const role = (result?.user as { role?: string } | undefined)?.role;
    if (role !== "admin") {
      if (result?.token) {
        await db.delete(schema.session).where(eq(schema.session.token, result.token));
      }
      const cookieStore = await cookies();
      for (const cookie of cookieStore.getAll()) {
        if (cookie.name.includes("better-auth.session_token")) {
          cookieStore.delete(cookie.name);
        }
      }
      return { ok: false, error: "Akun ini tidak punya akses admin." };
    }

    await resetRateLimit(RATE_LIMITS.login, loginKey);
    return { ok: true, email: parsed.data.email };
  } catch (error) {
    if (error instanceof AppError) {
      return {
        ok: false,
        error: error.message,
        retryAfterSeconds: error.retryAfterSeconds,
      };
    }
    const status = (error as { statusCode?: number; status?: number })?.statusCode ??
      (error as { status?: number })?.status;
    if (status === 429) {
      return {
        ok: false,
        error: "Terlalu banyak percobaan login. Tunggu beberapa menit lalu coba lagi.",
      };
    }
    if (status === 401 || status === 403) {
      return { ok: false, error: "Email atau password salah." };
    }
    return { ok: false, error: toSafeErrorMessage(error) };
  }
}
