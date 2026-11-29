import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { assertSameOrigin, jsonError } from "@/lib/api-helpers";
import { auth } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);

    await auth.api.signOut({
      headers: await headers(),
    });

    const response = NextResponse.json({ ok: true });
    response.headers.set("Clear-Site-Data", '"cookies", "storage", "cache"');
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonError(request, error);
  }
}
