import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as loginPost } from "@/app/api/session/login/route";
import { POST as signupPost } from "@/app/api/session/signup/route";
import { POST as evalPost } from "@/app/api/session/eval/route";
import { POST as logoutPost } from "@/app/api/session/logout/route";
import { GET as proxyGet, PATCH as proxyPatch, POST as proxyPost } from "@/app/api/proxy/[...path]/route";
import { SESSION_COOKIE_NAME, getFastApiBaseUrl, isAllowedProxyPath } from "@/lib/bff";

function makeReq(
  url: string,
  init: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
    cookie?: string;
  } = {}
): NextRequest {
  const headers = new Headers({
    host: "localhost:3000",
    origin: "http://localhost:3000",
    ...(init.headers ?? {}),
  });
  if (init.cookie) {
    headers.set("cookie", `${SESSION_COOKIE_NAME}=${init.cookie}`);
  }
  return new NextRequest(url, {
    method: init.method ?? "POST",
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

describe("M6.1 BFF Session, Cookie, CSRF & Proxy Security", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env.FASTAPI_BASE_URL = "http://127.0.0.1:8000";
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("login stores token in HttpOnly cookie and never returns raw token to browser JS", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ token: "secret-opaque-token", expires_at: "2026-12-28T00:00:00Z" }), {
        status: 200,
      })
    );

    const res = await loginPost(
      makeReq("http://localhost:3000/api/session/login", {
        body: { email: "a@example.com", password: "Password123!" },
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ authenticated: true, expires_at: "2026-12-28T00:00:00Z" });
    expect(JSON.stringify(json)).not.toContain("secret-opaque-token");

    const cookie = res.cookies.get(SESSION_COOKIE_NAME);
    expect(cookie?.value).toBe("secret-opaque-token");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
    expect(cookie?.path).toBe("/");
  });

  it("sets Secure cookie flag in production", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ token: "prod-token" }), { status: 200 })
    );

    const res = await loginPost(
      makeReq("http://localhost:3000/api/session/login", {
        body: { email: "a@example.com", password: "Password123!" },
      })
    );
    expect(res.cookies.get(SESSION_COOKIE_NAME)?.secure).toBe(true);
  });

  it("signup forwards to /api/auth/signup and sets HttpOnly cookie", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ token: "signup-token", expires_at: "2026-12-28T00:00:00Z" }), {
        status: 201,
      })
    );

    const res = await signupPost(
      makeReq("http://localhost:3000/api/session/signup", {
        body: { email: "new@example.com", password: "Password123!", name: "New User" },
      })
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.authenticated).toBe(true);
    expect(JSON.stringify(json)).not.toContain("signup-token");
    expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe("signup-token");
  });

  it("eval token requires no email/password and never exposes token to JS", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ token: "eval-secret-token" }), { status: 200 })
    );

    const res = await evalPost(
      makeReq("http://localhost:3000/api/session/eval", {
        body: { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 },
      })
    );
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/eval/token",
      expect.objectContaining({ method: "POST" })
    );
    const json = await res.json();
    expect(json).toEqual({ authenticated: true, is_eval: true });
    expect(JSON.stringify(json)).not.toContain("eval-secret-token");
    expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe("eval-secret-token");
  });

  it("logout clears the HttpOnly cookie", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 204 }));
    const res = await logoutPost(
      makeReq("http://localhost:3000/api/session/logout", { cookie: "active-tok" })
    );
    expect(res.status).toBe(200);
    expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe("");
    expect(res.cookies.get(SESSION_COOKIE_NAME)?.maxAge).toBe(0);
  });

  it("rejects cross-origin CSRF state-changing requests", async () => {
    const res = await loginPost(
      makeReq("http://localhost:3000/api/session/login", {
        headers: { origin: "https://evil.example.com" },
        body: { email: "a@example.com", password: "Password123!" },
      })
    );
    expect(res.status).toBe(403);
  });

  it("proxy rejects missing cookie (401) and unsupported/mcp paths (403)", async () => {
    const unauth = await proxyGet(
      makeReq("http://localhost:3000/api/proxy/me", { method: "GET" }),
      { params: Promise.resolve({ path: ["me"] }) }
    );
    expect(unauth.status).toBe(401);

    const mcpAttempt = await proxyPost(
      makeReq("http://localhost:3000/api/proxy/mcp", { method: "POST", cookie: "tok" }),
      { params: Promise.resolve({ path: ["mcp"] }) }
    );
    expect(mcpAttempt.status).toBe(403);

    expect(isAllowedProxyPath(["..", "etc", "passwd"], "GET")).toBe(false);
    expect(isAllowedProxyPath(["eval", "token"], "POST")).toBe(false);
    expect(isAllowedProxyPath(["me"], "GET")).toBe(true);
    expect(isAllowedProxyPath(["me"], "PATCH")).toBe(true);
    expect(isAllowedProxyPath(["me"], "DELETE")).toBe(false);
  });

  it("proxy forwards authenticated GET and PATCH /api/me requests", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ user_id: "u1", name: "Alice", diet: "veg", allergens: [], city: "Bengaluru" }), {
        status: 200,
      })
    );

    const res = await proxyPatch(
      makeReq("http://localhost:3000/api/proxy/me", {
        method: "PATCH",
        cookie: "user-tok",
        body: { diet: "jain" },
      }),
      { params: Promise.resolve({ path: ["me"] }) }
    );
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/me",
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({ Authorization: "Bearer user-tok" }),
      })
    );
  });

  it("normalizes bare Render hostnames in FASTAPI_BASE_URL to https:// while preserving explicit URLs", () => {
    process.env.FASTAPI_BASE_URL = "twiggy-genie-api.onrender.com/";
    expect(getFastApiBaseUrl()).toBe("https://twiggy-genie-api.onrender.com");

    process.env.FASTAPI_BASE_URL = "http://127.0.0.1:8000/";
    expect(getFastApiBaseUrl()).toBe("http://127.0.0.1:8000");
  });
});
