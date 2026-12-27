import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  getFastApiBaseUrl,
  validateCsrfOrigin,
} from "@/lib/bff";

export async function POST(request: NextRequest) {
  const csrfErr = validateCsrfOrigin(request);
  if (csrfErr) return csrfErr;

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const baseUrl = getFastApiBaseUrl();

  if (token && baseUrl) {
    try {
      await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
    } catch {
      // Clear local session cookie even if upstream is unreachable.
    }
  }

  const res = NextResponse.json({ authenticated: false }, { status: 200 });
  clearSessionCookie(res);
  return res;
}
