import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import RestaurantsPage from "@/app/restaurants/page";
import RestaurantMenuPage from "@/app/restaurants/[id]/page";
import { CartProvider } from "@/hooks/useCart";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { ToastProvider } from "@/components/ui/Toast";
import {
  AllergenList,
  JainBadge,
  VegTypeBadge,
} from "@/components/catalog/DietaryBadges";
import type { Cart, DishDiscovery, RestaurantDiscovery } from "@/types/api";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "R001" }),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/restaurants",
}));

const sampleRestaurant: RestaurantDiscovery = {
  id: "R001",
  name: "Chaat Hub 1",
  city: "Bengaluru",
  cuisine: "South Indian",
  description: "South Indian favourites in Bengaluru, cooked fresh.",
  lat: 13.04221,
  lng: 77.61355,
  rating: 4.7,
  open_hours: "10:00-23:00",
  is_open: true,
  price_band: 2,
  currently_available: true,
  estimated_travel_minutes: 18,
  data_trust_note: "untrusted_catalog_data",
};

const sampleDish: DishDiscovery = {
  id: "D0001",
  restaurant_id: "R001",
  name: "Mysore Masala Dosa",
  veg_type: "veg",
  jain_friendly: false,
  spice_level: 4,
  allergens: ["dairy"],
  price: 343,
  prep_minutes: 10,
  rating: 4.1,
  estimated_travel_minutes: 18,
  estimated_eta_minutes: 28,
  is_compatible: true,
  compatibility_reasons: [],
};

const emptyCart: Cart = {
  cart_id: "c1",
  version: 1,
  restaurant: null,
  items: [],
  subtotal: 0,
  total: 0,
  pricing_note: "Total equals sum(unit_price * quantity); no invented fees, taxes, or discounts.",
};

const populatedCart: Cart = {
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
      allergens: ["dairy"],
      unit_price: 343,
      quantity: 1,
      line_total: 343,
    },
  ],
  subtotal: 343,
  total: 343,
  pricing_note: "Total equals sum(unit_price * quantity); no invented fees, taxes, or discounts.",
};

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ToastProvider>
      <CartProvider>{ui}</CartProvider>
    </ToastProvider>
  );
}

describe("M6.2 Discovery, Menu, Dietary Badges & Cart", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders dietary badges and allergen lists accurately", () => {
    render(
      <div>
        <VegTypeBadge vegType="veg" />
        <VegTypeBadge vegType="egg" />
        <VegTypeBadge vegType="nonveg" />
        <JainBadge jainFriendly={true} />
        <AllergenList allergens={["peanut", "dairy"]} />
      </div>
    );
    expect(screen.getByText("Veg")).toBeInTheDocument();
    expect(screen.getByText("Egg")).toBeInTheDocument();
    expect(screen.getByText("Nonveg")).toBeInTheDocument();
    expect(screen.getByText("Jain Friendly")).toBeInTheDocument();
    expect(screen.getByText("peanut")).toBeInTheDocument();
    expect(screen.getByText("dairy")).toBeInTheDocument();
  });

  it("loads restaurants, filters by city, and searches client-side", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/proxy/cart") {
        return new Response(JSON.stringify(emptyCart), { status: 200 });
      }
      if (url.includes("city=Bengaluru")) {
        return new Response(JSON.stringify([sampleRestaurant]), { status: 200 });
      }
      return new Response(
        JSON.stringify([
          sampleRestaurant,
          { ...sampleRestaurant, id: "R002", name: "Mumbai Express", city: "Mumbai" },
        ]),
        { status: 200 }
      );
    });

    renderWithProviders(<RestaurantsPage />);
    await waitFor(() => expect(screen.getByText("Chaat Hub 1")).toBeInTheDocument());
    expect(screen.getByText("Mumbai Express")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/search restaurants by name/i), {
      target: { value: "Chaat" },
    });
    expect(screen.queryByText("Mumbai Express")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/filter by city/i), {
      target: { value: "Bengaluru" },
    });
    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/proxy/restaurants?city=Bengaluru",
        expect.anything()
      )
    );
  });

  it("handles restaurant discovery API errors gracefully", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/proxy/cart") {
        return new Response(JSON.stringify(emptyCart), { status: 200 });
      }
      return new Response(JSON.stringify({ detail: "Backend unavailable" }), { status: 502 });
    });

    renderWithProviders(<RestaurantsPage />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Backend unavailable"));
  });

  it("renders menu, cross-contact disclaimer, and handles add-to-cart + single-restaurant conflict", async () => {
    let addCalls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/proxy/cart") {
        return new Response(JSON.stringify(emptyCart), { status: 200 });
      }
      if (url.startsWith("/api/proxy/restaurants/R001/menu")) {
        return new Response(
          JSON.stringify({
            restaurant: sampleRestaurant,
            dishes: [sampleDish],
            cross_contact_disclaimer:
              "Allergen tags reflect dish metadata; kitchen cross-contact freedom is not guaranteed.",
          }),
          { status: 200 }
        );
      }
      if (url === "/api/proxy/cart/items") {
        addCalls += 1;
        if (addCalls === 1) {
          return new Response(JSON.stringify(populatedCart), { status: 201 });
        }
        return new Response(
          JSON.stringify({
            detail:
              "Cart already contains items from restaurant R001. Clear your cart before ordering from another restaurant.",
          }),
          { status: 409 }
        );
      }
      return new Response(JSON.stringify({ detail: "Not found" }), { status: 404 });
    });

    renderWithProviders(
      <>
        <RestaurantMenuPage />
        <CartDrawer />
      </>
    );

    await waitFor(() => expect(screen.getByText("Mysore Masala Dosa")).toBeInTheDocument());
    expect(screen.getByText(/kitchen cross-contact freedom is not guaranteed/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /add mysore masala dosa to cart/i }));
    await waitFor(() => expect(screen.getByText("Your Royal Cart")).toBeInTheDocument());
    expect(screen.getAllByText("₹343").length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole("button", { name: /add mysore masala dosa to cart/i }));
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Shopping Cart" })).toHaveTextContent(
        /Cart already contains items from restaurant R001/i
      )
    );
  });

  it("supports cart quantity update, removal, and empty cart state", async () => {
    const updatedCart: Cart = {
      ...populatedCart,
      version: 3,
      items: [{ ...populatedCart.items[0], quantity: 2, line_total: 686 }],
      subtotal: 686,
      total: 686,
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url === "/api/proxy/cart") {
        return new Response(JSON.stringify(emptyCart), { status: 200 });
      }
      if (url.startsWith("/api/proxy/restaurants/R001/menu")) {
        return new Response(
          JSON.stringify({
            restaurant: sampleRestaurant,
            dishes: [sampleDish],
            cross_contact_disclaimer: "Cross-contact not guaranteed.",
          }),
          { status: 200 }
        );
      }
      if (url === "/api/proxy/cart/items" && method === "POST") {
        return new Response(JSON.stringify(populatedCart), { status: 201 });
      }
      if (url === "/api/proxy/cart/items/ci-1" && method === "PATCH") {
        return new Response(JSON.stringify(updatedCart), { status: 200 });
      }
      if (url === "/api/proxy/cart/items/ci-1" && method === "DELETE") {
        return new Response(JSON.stringify(emptyCart), { status: 200 });
      }
      return new Response(JSON.stringify({ detail: "Not found" }), { status: 404 });
    });

    renderWithProviders(
      <>
        <RestaurantMenuPage />
        <CartDrawer />
      </>
    );

    await waitFor(() => expect(screen.getByText("Mysore Masala Dosa")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /add mysore masala dosa to cart/i }));
    await waitFor(() => expect(screen.getByText("Your Royal Cart")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /increase quantity for mysore masala dosa/i }));
    await waitFor(() => expect(screen.getAllByText("₹686").length).toBeGreaterThanOrEqual(2));

    fireEvent.click(screen.getByRole("button", { name: /remove mysore masala dosa/i }));
    await waitFor(() => expect(screen.getByText("Your cart is empty")).toBeInTheDocument());
  });
});
