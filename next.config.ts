import type { NextConfig } from "next";

function buildMediaOrigin(): string {
  const raw =
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    process.env.R2_PUBLIC_DOMAIN ||
    process.env.PUBLIC_MEDIA_PUBLIC_DOMAIN ||
    "https://media-sb.raflisahrul.my.id";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
}

const mediaOrigin = buildMediaOrigin();
const isDev = process.env.NODE_ENV !== "production";

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} 'report-sample' https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${mediaOrigin} https://*.r2.cloudflarestorage.com`.trim(),
  "font-src 'self' data:",
  `connect-src 'self' ${mediaOrigin} https://*.r2.cloudflarestorage.com https://challenges.cloudflare.com`.trim(),
  "frame-src 'self' https://www.google.com https://maps.google.com https://challenges.cloudflare.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "report-to csp-endpoint",
];

const reportOnlyCspDirectives = [
  "script-src 'self' 'strict-dynamic' 'report-sample' https://challenges.cloudflare.com",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
  "require-trusted-types-for 'script'",
  "report-to csp-endpoint",
];

const securityHeaders = [
  {
    key: "Reporting-Endpoints",
    value: 'default="/api/csp-report", csp-endpoint="/api/csp-report"',
  },
  {
    key: "Content-Security-Policy",
    value: cspDirectives.join("; "),
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: reportOnlyCspDirectives.join("; "),
  },
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin-allow-popups",
  },
  {
    key: "Cross-Origin-Resource-Policy",
    value: "same-origin",
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      {
        source: "/cart",
        destination: "/products",
        permanent: true,
      },
      {
        source: "/produk",
        destination: "/products",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
