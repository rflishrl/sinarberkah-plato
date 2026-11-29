import crypto from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { AppError, ConfigError } from "@/lib/errors";

const SESSION_EXPIRES_IN_SECONDS = 60 * 60 * 24 * 7; // 7 days
const DEV_ONLY_KNOWN_SECRET =
  "development-only-fallback-secret-replace-in-production-32chars";
const IS_PROD_ENV =
  process.env.VERCEL_ENV === "production" ||
  (!process.env.VERCEL_ENV && process.env.NODE_ENV === "production");
const IS_BUILD_PHASE = process.env.NEXT_PHASE === "phase-production-build";

function resolveAuthSecret(): string | undefined {
  const configured =
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    "";
  if (IS_PROD_ENV && configured === DEV_ONLY_KNOWN_SECRET) {
    throw new ConfigError(
      "BETTER_AUTH_SECRET tidak boleh menggunakan nilai placeholder di produksi."
    );
  }
  if (!configured) {
    if (IS_BUILD_PHASE) {
      return crypto.randomBytes(32).toString("hex");
    }
    if (IS_PROD_ENV) {
      throw new ConfigError(
        "BETTER_AUTH_SECRET (atau SESSION_SECRET) wajib dikonfigurasi di produksi."
      );
    }
    return undefined;
  }
  return configured;
}

const DEFAULT_BASE_URL =
  process.env.BETTER_AUTH_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "") ||
  "http://localhost:3000";

export const auth = betterAuth({
  baseURL: DEFAULT_BASE_URL,
  secret: resolveAuthSecret(),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      auth_rate_limits: schema.authRateLimits,
    },
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
    maxPasswordLength: 200,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "admin",
        input: false,
      },
    },
  },
  session: {
    expiresIn: SESSION_EXPIRES_IN_SECONDS,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: false,
    },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "auth_rate_limits",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": {
        window: 15 * 60,
        max: 5,
      },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    ipAddress: {
      ipAddressHeaders: ["x-real-ip", "x-forwarded-for"],
    },
  },
  plugins: [nextCookies()],
});

export type AdminSession = NonNullable<
  Awaited<ReturnType<typeof auth.api.getSession>>
>;

export const getAdminSession = cache(async (): Promise<AdminSession | null> => {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
  if (!session) return null;
  const role = (session.user as { role?: string }).role;
  if (role !== "admin") return null;
  return session;
});

export async function requireAdminPageSession(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireAdminSession(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    throw new AppError("UNAUTHENTICATED", "Anda harus login sebagai admin.");
  }
  return session;
}
