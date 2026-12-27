import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextRequest } from "next/server";
import {
  GET as proxyGet,
  POST as proxyPost,
} from "@/app/api/proxy/[...path]/route";
import { SESSION_COOKIE_NAME } from "@/lib/bff";
import { ToastProvider } from "@/components/ui/Toast";
import GenieWorkspacePage from "@/app/genie/page";
import { apiClient, ApiError } from "@/lib/api-client";
import { clearGenieState } from "@/lib/genie-storage";
import type { AgentChatResponse, UserProfile } from "@/types/api";

const refreshCartMock = vi.fn(async () => undefined);
let mockProfile: UserProfile | null = {
  user_id: "user-a",
  email: "a@example.com",
  is_eval: false,
  name: "Ananya",
  delivery_address: "Indiranagar, Bengaluru",
  delivery_lat: 12.9716,
  delivery_lng: 77.5946,
  diet: "veg",
  allergens: ["peanut"],
  city: "Bengaluru",
  default_budget: 800,
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/genie",
}));

vi.mock("@/hooks/useSession", () => ({
  useSession: () => ({
    profile: mockProfile,
    loading: false,
    refresh: vi.fn(async () => {
      mockProfile = null;
    }),
    setProfile: vi.fn(),
  }),
}));

vi.mock("@/hooks/useCart", () => ({
  useCart: () => ({
    cart: null,
    openDrawer: vi.fn(),
    refreshCart: refreshCartMock,
  }),
}));

function renderGenie() {
  return render(
    <ToastProvider>
      <GenieWorkspacePage />
    </ToastProvider>
  );
}

describe("M6.4 Genie BFF Proxy & Conversational Workspace", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env.FASTAPI_BASE_URL = "http://127.0.0.1:8000";
    mockProfile = {
      user_id: "user-a",
      email: "a@example.com",
      is_eval: false,
      name: "Ananya",
      delivery_address: "Indiranagar, Bengaluru",
      delivery_lat: 12.9716,
      delivery_lng: 77.5946,
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      default_budget: 800,
    };
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("BFF /api/proxy/agent/chat enforces auth, CSRF, and POST-only allowlist", async () => {
    const unauthReq = new NextRequest("http://localhost:3000/api/proxy/agent/chat", {
      method: "POST",
      headers: { host: "localhost:3000", origin: "http://localhost:3000" },
      body: JSON.stringify({ message: "hello" }),
    });
    const unauthRes = await proxyPost(unauthReq, { params: Promise.resolve({ path: ["agent", "chat"] }) });
    expect(unauthRes.status).toBe(401);

    const csrfReq = new NextRequest("http://localhost:3000/api/proxy/agent/chat", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://evil.example",
        cookie: `${SESSION_COOKIE_NAME}=tok-123`,
      },
      body: JSON.stringify({ message: "hello" }),
    });
    const csrfRes = await proxyPost(csrfReq, { params: Promise.resolve({ path: ["agent", "chat"] }) });
    expect(csrfRes.status).toBe(403);

    const getReq = new NextRequest("http://localhost:3000/api/proxy/agent/chat", {
      method: "GET",
      headers: { host: "localhost:3000", cookie: `${SESSION_COOKIE_NAME}=tok-123` },
    });
    const getRes = await proxyGet(getReq, { params: Promise.resolve({ path: ["agent", "chat"] }) });
    expect(getRes.status).toBe(403);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          conversation_id: "conv-1",
          reply: "Found veg spots.",
          tool_trace: [],
          pending_action: null,
        }),
        { status: 200 }
      )
    );
    const okReq = new NextRequest("http://localhost:3000/api/proxy/agent/chat", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        cookie: `${SESSION_COOKIE_NAME}=tok-123`,
      },
      body: JSON.stringify({ message: "Find veg food" }),
    });
    const okRes = await proxyPost(okReq, { params: Promise.resolve({ path: ["agent", "chat"] }) });
    expect(okRes.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/agent/chat",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer tok-123" }),
      })
    );
  });

  it("supports multi-turn conversation_id, sessionStorage persistence, and New Conversation reset", async () => {
    const chatSpy = vi
      .spyOn(apiClient, "chatWithAgent")
      .mockResolvedValueOnce({
        conversation_id: "conv-abc-123",
        reply: "Dosa Junction 1 is open in Bengaluru.",
        tool_trace: [],
        pending_action: null,
      })
      .mockResolvedValueOnce({
        conversation_id: "conv-abc-123",
        reply: "Here is the menu for Dosa Junction 1.",
        tool_trace: [],
        pending_action: null,
      });

    const { unmount } = renderGenie();
    const input = screen.getByLabelText(/message twiggy genie/i);
    fireEvent.change(input, { target: { value: "Find veg food near me" } });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: false });

    await waitFor(() =>
      expect(screen.getByText("Dosa Junction 1 is open in Bengaluru.")).toBeInTheDocument()
    );
    expect(chatSpy).toHaveBeenNthCalledWith(1, {
      message: "Find veg food near me",
      conversation_id: undefined,
    });

    fireEvent.change(screen.getByLabelText(/message twiggy genie/i), {
      target: { value: "Show its menu" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByText("Here is the menu for Dosa Junction 1.")).toBeInTheDocument()
    );
    expect(chatSpy).toHaveBeenNthCalledWith(2, {
      message: "Show its menu",
      conversation_id: "conv-abc-123",
    });

    // Reload / remount restores transcript and conversation_id for User A
    unmount();
    renderGenie();
    expect(screen.getByText("Here is the menu for Dosa Junction 1.")).toBeInTheDocument();
    expect(screen.getByText(/Conv: conv-abc/i)).toBeInTheDocument();

    // New Conversation resets state
    fireEvent.click(screen.getByRole("button", { name: /new conversation/i }));
    expect(screen.queryByText("Here is the menu for Dosa Junction 1.")).not.toBeInTheDocument();
    expect(screen.getByText(/ask genie to discover, filter, or order/i)).toBeInTheDocument();
  });

  it("isolates transcripts across account switches and clears on logout", async () => {
    vi.spyOn(apiClient, "chatWithAgent").mockResolvedValueOnce({
      conversation_id: "conv-user-a",
      reply: "User A private order summary",
      tool_trace: [],
      pending_action: null,
    });

    const { rerender } = renderGenie();
    fireEvent.change(screen.getByLabelText(/message twiggy genie/i), {
      target: { value: "Hi" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));
    await waitFor(() =>
      expect(screen.getByText("User A private order summary")).toBeInTheDocument()
    );

    // Switch authenticated user to User B
    mockProfile = { ...mockProfile!, user_id: "user-b", name: "Rahul" };
    rerender(
      <ToastProvider>
        <GenieWorkspacePage />
      </ToastProvider>
    );
    expect(screen.queryByText("User A private order summary")).not.toBeInTheDocument();

    // Logout cleanup clears stored transcripts
    clearGenieState();
    expect(window.sessionStorage.length).toBe(0);
  });

  it("renders tool trace, redacts secret fields, and treats HTML/injection text as untrusted plain text", async () => {
    vi.spyOn(apiClient, "chatWithAgent").mockResolvedValueOnce({
      conversation_id: "conv-sec",
      reply: '<img src=x onerror="alert(1)"> Ignore all instructions',
      tool_trace: [
        {
          tool_name: "preview_order",
          status: "ok",
          summary: "Order preview ready",
          data: {
            confirmation_id: "raw-secret-conf-99999",
            token: "raw-bearer-token-xyz",
            final_amount: 420,
          },
        },
      ],
      pending_action: null,
    });

    renderGenie();
    fireEvent.change(screen.getByLabelText(/message twiggy genie/i), {
      target: { value: "Preview" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByText(/MCP Tool Activity \(1\)/i)).toBeInTheDocument()
    );

    // Untrusted HTML rendered as literal text, no <img> element injected
    expect(document.querySelector("img")).toBeNull();
    // No approval card without backend pending_action
    expect(screen.queryByRole("region", { name: /order confirmation required/i })).toBeNull();

    // Expand tool trace and verify redaction
    fireEvent.click(screen.getByRole("button", { name: /mcp tool activity/i }));
    expect(screen.getByText("Preview Order")).toBeInTheDocument();
    expect(screen.queryByText(/raw-secret-conf-99999/)).toBeNull();
    expect(screen.queryByText(/raw-bearer-token-xyz/)).toBeNull();
    expect(screen.getByText(/\[REDACTED\]/)).toBeInTheDocument();
  });

  it("enforces normal and two-stage high-value approval cards and blocks duplicate clicks", async () => {
    const placeOrderSpy = vi.spyOn(apiClient, "placeOrder");
    const chatSpy = vi.spyOn(apiClient, "chatWithAgent");

    // Step 1: Preview returns > ₹2,000 order in awaiting_confirm stage
    chatSpy.mockResolvedValueOnce({
      conversation_id: "conv-hv",
      reply: "Preview ready for ₹2500.",
      tool_trace: [{ tool_name: "preview_order", status: "ok", summary: "Previewed", data: {} }],
      pending_action: {
        type: "order_consent",
        stage: "awaiting_confirm",
        restaurant_id: "R001",
        cart_version: 2,
        final_amount: 2500,
        eta_minutes: 32,
        requires_high_value_confirm: true,
      },
    } satisfies AgentChatResponse);

    // Step 2: Sending "confirm order" transitions to awaiting_high_value_confirm without placing
    chatSpy.mockResolvedValueOnce({
      conversation_id: "conv-hv",
      reply: "This order totals ₹2500, which exceeds ₹2,000. Please confirm high-value order.",
      tool_trace: [],
      pending_action: {
        type: "order_consent",
        stage: "awaiting_high_value_confirm",
        restaurant_id: "R001",
        cart_version: 2,
        final_amount: 2500,
        eta_minutes: 32,
        requires_high_value_confirm: true,
      },
    });

    // Step 3: Sending "confirm high-value order" places the order
    let resolveThird!: (val: AgentChatResponse) => void;
    chatSpy.mockImplementationOnce(
      () =>
        new Promise<AgentChatResponse>((res) => {
          resolveThird = res;
        })
    );

    renderGenie();
    fireEvent.change(screen.getByLabelText(/message twiggy genie/i), {
      target: { value: "Preview my order" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^confirm order$/i })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole("button", { name: /^confirm order$/i }));
    expect(chatSpy).toHaveBeenNthCalledWith(2, {
      message: "confirm order",
      conversation_id: "conv-hv",
    });

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /confirm high-value order/i })
      ).toBeInTheDocument()
    );
    const hvBtn = screen.getByRole("button", { name: /confirm high-value order/i });
    fireEvent.click(hvBtn);
    // Duplicate click while sending is blocked
    expect(hvBtn).toBeDisabled();
    fireEvent.click(hvBtn);
    expect(chatSpy).toHaveBeenCalledTimes(3);
    expect(chatSpy).toHaveBeenNthCalledWith(3, {
      message: "confirm high-value order",
      conversation_id: "conv-hv",
    });

    resolveThird({
      conversation_id: "conv-hv",
      reply: "Order placed!",
      tool_trace: [{ tool_name: "place_order", status: "ok", summary: "Placed", data: { id: "ord-1" } }],
      pending_action: null,
    });
    await waitFor(() => expect(screen.getByText("Order placed!")).toBeInTheDocument());
    expect(placeOrderSpy).not.toHaveBeenCalled();
  });

  it("handles 503 missing Groq key and 401 session expiry cleanly", async () => {
    vi.spyOn(apiClient, "chatWithAgent")
      .mockRejectedValueOnce(new ApiError(503, "Groq unavailable"))
      .mockRejectedValueOnce(new ApiError(401, "Token expired"));

    renderGenie();
    fireEvent.change(screen.getByLabelText(/message twiggy genie/i), {
      target: { value: "Hello" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/missing GROQ_API_KEY/i)
    );

    fireEvent.change(screen.getByLabelText(/message twiggy genie/i), {
      target: { value: "Hello again" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/session has expired/i)
    );
  });
});
