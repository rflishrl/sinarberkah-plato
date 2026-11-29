import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";

const handler = toNextJsHandler(auth);

export const { GET } = handler;

export async function POST(request: Request) {
  let pathname: string;
  try {
    pathname = new URL(request.url, "http://localhost").pathname
      .replace(/\/+$/, "")
      .toLowerCase();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  // Password login must go through loginAdminAction (Turnstile + honeypot + role + rate limit)
  if (pathname === "/api/auth/sign-in/email") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return handler.POST(request);
}
