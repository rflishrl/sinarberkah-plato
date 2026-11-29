import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const ALLOWED_FETCH_SITES = new Set(["same-origin", "none"]);

function isPublicCorsApiRequest(request: NextRequest, pathname: string): boolean {
  if (request.method !== "GET" && request.method !== "OPTIONS") {
    return false;
  }
  return (
    pathname === "/api/products/v1" ||
    pathname.startsWith("/api/products/v1/") ||
    pathname === "/api/gallery/v1" ||
    pathname.startsWith("/api/gallery/v1/")
  );
}

function isBlockedCrossSiteRequest(request: NextRequest, pathname: string): boolean {
  if (isPublicCorsApiRequest(request, pathname)) return false;

  const site = request.headers.get("sec-fetch-site");
  if (!site || ALLOWED_FETCH_SITES.has(site)) return false;

  const mode = request.headers.get("sec-fetch-mode");
  const dest = request.headers.get("sec-fetch-dest") ?? "";
  if (
    (site === "cross-site" || site === "same-site") &&
    mode === "navigate" &&
    request.method === "GET" &&
    !["object", "embed"].includes(dest)
  ) {
    return false;
  }

  return true;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isBlockedCrossSiteRequest(request, pathname)) {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: {
        Vary: "Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site",
      },
    });
  }

  const sessionCookie = getSessionCookie(request);

  if (pathname.startsWith("/admin") && !sessionCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.headers.set("Vary", "Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site");
    redirectRes.headers.set("Cache-Control", "private, no-store");
    return redirectRes;
  }

  const response = NextResponse.next();
  response.headers.set("Vary", "Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site");
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/login", "/api/:path*"],
};
