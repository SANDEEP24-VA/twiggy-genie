import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  getFastApiBaseUrl,
  isAllowedProxyPath,
  parseBackendError,
  validateCsrfOrigin,
} from "@/lib/bff";

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const csrfErr = validateCsrfOrigin(request);
  if (csrfErr) return csrfErr;

  const { path } = await context.params;
  if (!isAllowedProxyPath(path, request.method)) {
    return NextResponse.json(
      { detail: "Proxy path or method is not permitted." },
      { status: 403 }
    );
  }

  const baseUrl = getFastApiBaseUrl();
  if (!baseUrl) {
    return NextResponse.json(
      { detail: "Server configuration missing: FASTAPI_BASE_URL." },
      { status: 503 }
    );
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json(
      { detail: "Authentication required." },
      { status: 401 }
    );
  }

  const query = request.nextUrl.search;
  const targetUrl = `${baseUrl}/api/${path.join("/")}${query}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  let body: string | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const text = await request.text();
    if (text) {
      headers["Content-Type"] = "application/json";
      body = text;
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { detail: "Backend service is currently unavailable." },
      { status: 502 }
    );
  }

  if (upstream.status === 401) {
    const errRes = await parseBackendError(upstream);
    clearSessionCookie(errRes);
    return errRes;
  }

  if (!upstream.ok) {
    return parseBackendError(upstream);
  }

  if (upstream.status === 204) {
    return new NextResponse(null, { status: 204 });
  }

  const data = await upstream.json();
  return NextResponse.json(data, { status: upstream.status });
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
