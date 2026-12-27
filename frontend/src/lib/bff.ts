import { NextRequest, NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "tg_session";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function getFastApiBaseUrl(): string | null {
  const raw = process.env.FASTAPI_BASE_URL?.trim();
  if (!raw) return null;
  const cleaned = raw.replace(/\/+$/, "");
  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned;
  }
  return `https://${cleaned}`;
}

export function validateCsrfOrigin(request: NextRequest): NextResponse | null {
  if (!STATE_CHANGING_METHODS.has(request.method.toUpperCase())) {
    return null;
  }

  const hostHeader =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!hostHeader) {
    return NextResponse.json(
      { detail: "Missing Host header." },
      { status: 400 }
    );
  }
  const expectedHost = hostHeader.split(",")[0].trim().toLowerCase();

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== expectedHost) {
        return NextResponse.json(
          { detail: "Cross-origin state-changing request rejected." },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { detail: "Invalid Origin header." },
        { status: 403 }
      );
    }
  } else {
    const referer = request.headers.get("referer");
    if (referer) {
      try {
        const refererHost = new URL(referer).host.toLowerCase();
        if (refererHost !== expectedHost) {
          return NextResponse.json(
            { detail: "Cross-origin referer rejected." },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { detail: "Invalid Referer header." },
          { status: 403 }
        );
      }
    }
  }

  return null;
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  maxAgeSeconds = 60 * 60 * 24
): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: maxAgeSeconds,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}

export function isAllowedProxyPath(segments: string[], method: string): boolean {
  if (!segments || segments.length === 0) return false;
  const upperMethod = method.toUpperCase();

  for (const seg of segments) {
    const decoded = decodeURIComponent(seg);
    if (
      !seg ||
      seg === "." ||
      seg === ".." ||
      decoded.includes("..") ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      decoded.includes(":")
    ) {
      return false;
    }
  }

  const joined = segments.join("/");
  if (segments[0] === "mcp" || segments[0] === "eval") {
    return false;
  }

  if (joined === "me") {
    return upperMethod === "GET" || upperMethod === "PATCH";
  }
  if (joined === "restaurants") {
    return upperMethod === "GET";
  }
  if (/^restaurants\/[^/]+$/.test(joined)) {
    return upperMethod === "GET";
  }
  if (/^restaurants\/[^/]+\/menu$/.test(joined)) {
    return upperMethod === "GET";
  }
  if (/^dishes\/[^/]+$/.test(joined)) {
    return upperMethod === "GET";
  }
  if (joined === "cart") {
    return upperMethod === "GET";
  }
  if (joined === "cart/items") {
    return upperMethod === "POST";
  }
  if (/^cart\/items\/[^/]+$/.test(joined)) {
    return upperMethod === "PATCH" || upperMethod === "DELETE";
  }
  if (joined === "orders") {
    return upperMethod === "GET" || upperMethod === "POST";
  }
  if (joined === "orders/preview") {
    return upperMethod === "POST";
  }
  if (/^orders\/[^/]+$/.test(joined)) {
    return upperMethod === "GET";
  }
  if (/^orders\/[^/]+\/cancel$/.test(joined)) {
    return upperMethod === "POST";
  }
  if (joined === "agent/chat") {
    return upperMethod === "POST";
  }

  return false;
}

export async function parseBackendError(res: Response): Promise<NextResponse> {
  let payload: unknown = { detail: "Upstream request failed." };
  try {
    payload = await res.json();
  } catch {
    // fallback to generic message
  }
  return NextResponse.json(payload, { status: res.status });
}
