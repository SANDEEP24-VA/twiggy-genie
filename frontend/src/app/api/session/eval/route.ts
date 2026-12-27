import { NextRequest, NextResponse } from "next/server";
import {
  getFastApiBaseUrl,
  parseBackendError,
  setSessionCookie,
  validateCsrfOrigin,
} from "@/lib/bff";

export async function POST(request: NextRequest) {
  const csrfErr = validateCsrfOrigin(request);
  if (csrfErr) return csrfErr;

  const baseUrl = getFastApiBaseUrl();
  if (!baseUrl) {
    return NextResponse.json(
      { detail: "Server configuration missing: FASTAPI_BASE_URL." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON request body." }, { status: 400 });
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { detail: "Backend service is currently unavailable." },
      { status: 502 }
    );
  }

  if (!upstream.ok) {
    return parseBackendError(upstream);
  }

  const data = (await upstream.json()) as { token?: string };
  if (!data.token) {
    return NextResponse.json({ detail: "Invalid upstream token response." }, { status: 502 });
  }

  // Raw token is stored exclusively in the HttpOnly cookie, never returned to browser JS.
  const res = NextResponse.json(
    { authenticated: true, is_eval: true },
    { status: 200 }
  );
  setSessionCookie(res, data.token, 60 * 60 * 4);
  return res;
}
