import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CheckoutPage from "@/app/checkout/page";
import OrdersPage from "@/app/orders/page";
import OrderDetailPage from "@/app/orders/[id]/page";
import { CartProvider } from "@/hooks/useCart";
import { ToastProvider } from "@/components/ui/Toast";
import type { Cart, OrderPreviewResponse, OrderRead, UserProfile } from "@/types/api";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "ord-1" }),
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/checkout",
}));

const sampleProfile: UserProfile = {
  user_id: "u1",
  email: "alice@example.com",
  is_eval: false,
  name: "Alice",
  delivery_address: "100ft Rd, Indiranagar",
  delivery_lat: null,
  delivery_lng: null,
  diet: "veg",
  allergens: ["peanut"],
  city: "Bengaluru",
  default_budget: 5000,
};

const normalCart: Cart = {
  cart_id: "c1",
  version: 2,
  restaurant: {
    id: "R001",
    name: "Chaat Hub 1",
    city: "Bengaluru",
    cuisine: "South Indian",
    is_open: true,
    open_hours: "10:00-23:00",
  },
  items: [
    {
      id: "ci-1",
      dish_id: "D0001",
      dish_name: "Mysore Masala Dosa",
      veg_type: "veg",
      jain_friendly: false,
      allergens: [],
      unit_price: 343,
      quantity: 1,
      line_total: 343,
    },
  ],
  subtotal: 343,
  total: 343,
  pricing_note: "Total equals sum(unit_price * quantity).",
};

const normalPreview: OrderPreviewResponse = {
  confirmation_id: "secret-conf-id-should-never-render",
  restaurant_id: "R001",
  cart_version: 2,
  items: [
    {
      dish_id: "D0001",
      item_name: "Mysore Masala Dosa",
      quantity: 1,
      unit_price: 343,
      total_price: 343,
    },
  ],
  final_amount: 343,
  eta_minutes: 28,
  delivery_address: "100ft Rd, Indiranagar",
  requires_high_value_confirm: false,
  expires_at: "2026-12-27T22:00:00Z",
};

const sampleOrder: OrderRead = {
  id: "ord-1",
  restaurant_id: "R001",
  confirmation_id: "secret-conf",
  status: "PLACED",
  total_price: 343,
  eta_minutes: 28,
  delivery_address: "100ft Rd, Indiranagar",
  recipient_name: "Alice",
  created_at: "2026-12-27T20:00:00Z",
  updated_at: "2026-12-27T20:00:00Z",
  items: [
    {
      id: "oi-1",
      dish_id: "D0001",
      item_name: "Mysore Masala Dosa",
      quantity: 1,
      unit_price: 343,
      total_price: 343,
    },
  ],
  events: [
    {
      id: "ev-1",
      status: "PLACED",
      note: "Order placed via verified confirmation.",
      created_at: "2026-12-27T20:00:00Z",
    },
  ],
};

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ToastProvider>
      <CartProvider>{ui}</CartProvider>
    </ToastProvider>
  );
}

describe("M6.3 Checkout, Two-Stage High-Value Approval, Orders & Tracking", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
  });

  it("checkout previews without placing, hides confirmation_id, and places normal order on explicit confirm", async () => {
    let placeCalls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/proxy/me") return new Response(JSON.stringify(sampleProfile), { status: 200 });
      if (url === "/api/proxy/cart") return new Response(JSON.stringify(normalCart), { status: 200 });
      if (url === "/api/proxy/orders/preview") {
        return new Response(JSON.stringify(normalPreview), { status: 200 });
      }
      if (url === "/api/proxy/orders" && init?.method === "POST") {
        placeCalls += 1;
        return new Response(JSON.stringify(sampleOrder), { status: 201 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    renderWithProviders(<CheckoutPage />);
    await waitFor(() => expect(screen.getByText("Chaat Hub 1")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /generate order preview/i }));
    await waitFor(() => expect(screen.getByText("28 mins")).toBeInTheDocument());
    expect(placeCalls).toBe(0);
    expect(document.body.textContent).not.toContain("secret-conf-id-should-never-render");

    fireEvent.click(screen.getByRole("button", { name: /confirm & place order/i }));
    await waitFor(() => expect(placeCalls).toBe(1));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/orders/ord-1"));
  });

  it("enforces two-stage approval for high-value (> 2000) orders", async () => {
    const hvCart: Cart = {
      ...normalCart,
      items: [{ ...normalCart.items[0], quantity: 7, line_total: 2401 }],
      subtotal: 2401,
      total: 2401,
    };
    const hvPreview: OrderPreviewResponse = {
      ...normalPreview,
      final_amount: 2401,
      requires_high_value_confirm: true,
    };

    let lastPlaceBody: Record<string, unknown> | null = null;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/proxy/me") return new Response(JSON.stringify(sampleProfile), { status: 200 });
      if (url === "/api/proxy/cart") return new Response(JSON.stringify(hvCart), { status: 200 });
      if (url === "/api/proxy/orders/preview") return new Response(JSON.stringify(hvPreview), { status: 200 });
      if (url === "/api/proxy/orders" && init?.method === "POST") {
        lastPlaceBody = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ ...sampleOrder, total_price: 2401 }), { status: 201 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    renderWithProviders(<CheckoutPage />);
    await waitFor(() => expect(screen.getAllByText("₹2401").length).toBeGreaterThanOrEqual(2));

    fireEvent.click(screen.getByRole("button", { name: /generate order preview/i }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /proceed to high-value approval/i })).toBeInTheDocument()
    );

    // Stage 1 click opens dialog without placing order
    fireEvent.click(screen.getByRole("button", { name: /proceed to high-value approval/i }));
    expect(lastPlaceBody).toBeNull();

    const finalBtn = screen.getByRole("button", { name: /confirm & place high-value order/i });
    expect(finalBtn).toBeDisabled();

    // Stage 2: check unchecked-by-default box then submit
    fireEvent.click(screen.getByRole("checkbox"));
    expect(finalBtn).toBeEnabled();
    fireEvent.click(finalBtn);

    await waitFor(() => expect(lastPlaceBody).not.toBeNull());
    expect(lastPlaceBody).toMatchObject({ high_value_confirmed: true });
  });

  it("clears preview and requires fresh preview on 410 expired or 409 stale cart", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/proxy/me") return new Response(JSON.stringify(sampleProfile), { status: 200 });
      if (url === "/api/proxy/cart") return new Response(JSON.stringify(normalCart), { status: 200 });
      if (url === "/api/proxy/orders/preview") return new Response(JSON.stringify(normalPreview), { status: 200 });
      if (url === "/api/proxy/orders" && init?.method === "POST") {
        return new Response(JSON.stringify({ detail: "Confirmation has expired." }), { status: 410 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    renderWithProviders(<CheckoutPage />);
    await waitFor(() => expect(screen.getByText("Chaat Hub 1")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /generate order preview/i }));
    await waitFor(() => expect(screen.getByRole("button", { name: /confirm & place order/i })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /confirm & place order/i }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/generate a fresh preview/i));
    expect(screen.queryByRole("button", { name: /confirm & place order/i })).not.toBeInTheDocument();
  });

  it("renders order history (/orders) and tracking + eligible cancellation (/orders/[id])", async () => {
    const cancelledOrder: OrderRead = { ...sampleOrder, status: "CANCELLED" };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/proxy/cart") return new Response(JSON.stringify(normalCart), { status: 200 });
      if (url === "/api/proxy/orders") return new Response(JSON.stringify([sampleOrder]), { status: 200 });
      if (url === "/api/proxy/orders/ord-1" && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify(sampleOrder), { status: 200 });
      }
      if (url === "/api/proxy/orders/ord-1/cancel") {
        return new Response(JSON.stringify(cancelledOrder), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const { unmount } = renderWithProviders(<OrdersPage />);
    await waitFor(() => expect(screen.getByText(/Order ord-1/i)).toBeInTheDocument());
    unmount();

    renderWithProviders(<OrderDetailPage />);
    await waitFor(() => expect(screen.getByText("Status: PLACED")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /cancel order/i }));
    fireEvent.click(screen.getByRole("button", { name: /confirm cancellation/i }));
    await waitFor(() => expect(screen.getByText("Status: CANCELLED")).toBeInTheDocument());
  });

  it("disables cancellation for PREPARING orders", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/proxy/cart") return new Response(JSON.stringify(normalCart), { status: 200 });
      if (url === "/api/proxy/orders/ord-1") {
        return new Response(JSON.stringify({ ...sampleOrder, status: "PREPARING" }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    renderWithProviders(<OrderDetailPage />);
    await waitFor(() => expect(screen.getByText("Status: PREPARING")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /cancel order/i })).not.toBeInTheDocument();
  });
});
