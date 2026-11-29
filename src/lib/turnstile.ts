export interface TurnstileVerificationResponse {
  success: boolean;
  "error-codes"?: string[];
  challenge_ts?: string;
  hostname?: string;
  action?: string;
  cdata?: string;
}

export interface TurnstileVerifyResult {
  success: boolean;
  reason?: string;
  hostname?: string;
  action?: string;
  errorCodes?: string[];
}

const CLOUDFLARE_SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 5000;
const DUMMY_SECRET_KEY = "1x0000000000000000000000000000000AA";
const IS_PRODUCTION =
  process.env.VERCEL_ENV === "production" ||
  (!process.env.VERCEL_ENV && process.env.NODE_ENV === "production");

function getAllowedHostnames(secretKey: string): Set<string> {
  const raw = process.env.TURNSTILE_ALLOWED_HOSTNAMES ?? "";
  const hostnames = raw
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  if (hostnames.length === 0) {
    return new Set();
  }

  if (!IS_PRODUCTION && secretKey === DUMMY_SECRET_KEY && !hostnames.includes("example.com")) {
    hostnames.push("example.com");
  }

  return new Set(hostnames);
}

export async function verifyTurnstile(
  token: unknown,
  expectedAction: string,
  clientIp?: string
): Promise<TurnstileVerifyResult> {
  if (typeof token !== "string" || !token.trim()) {
    return { success: false, reason: "empty_token" };
  }

  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secretKey) {
    console.error("[turnstile] TURNSTILE_SECRET_KEY belum dikonfigurasi.");
    return { success: false, reason: "missing_secret_key" };
  }

  if (IS_PRODUCTION && secretKey === DUMMY_SECRET_KEY) {
    console.error("[turnstile] Dummy secret key tidak diizinkan di production.");
    return { success: false, reason: "dummy_secret_not_allowed_in_production" };
  }

  const allowedHostnames = getAllowedHostnames(secretKey);
  if (allowedHostnames.size === 0) {
    console.error("[turnstile] TURNSTILE_ALLOWED_HOSTNAMES belum dikonfigurasi.");
    return { success: false, reason: "missing_allowed_hostnames" };
  }

  const form = new URLSearchParams();
  form.append("secret", secretKey);
  form.append("response", token.trim());
  if (clientIp && clientIp !== "unknown") {
    form.append("remoteip", clientIp);
  }

  try {
    const res = await fetch(CLOUDFLARE_SITEVERIFY_URL, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      return { success: false, reason: "http_error" };
    }

    const data = (await res.json()) as TurnstileVerificationResponse;
    if (!data.success) {
      return {
        success: false,
        reason: "verification_rejected",
        errorCodes: data["error-codes"],
      };
    }

    if (expectedAction && data.action !== expectedAction) {
      return { success: false, reason: "action_mismatch" };
    }

    if (!data.hostname || !allowedHostnames.has(data.hostname.toLowerCase())) {
      return { success: false, reason: "hostname_mismatch" };
    }

    return {
      success: true,
      hostname: data.hostname,
      action: data.action,
    };
  } catch (error) {
    console.error("[turnstile] permintaan siteverify gagal atau timeout:", error);
    return { success: false, reason: "timeout_or_network_error" };
  }
}
