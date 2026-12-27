"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Clock, MapPin, ShieldCheck, Star, AlertTriangle } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useCart } from "@/hooks/useCart";
import { DishCard } from "@/components/catalog/DishCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  DIET_OPTIONS,
  KNOWN_ALLERGENS,
  type DietType,
  type RestaurantMenuResponse,
} from "@/types/api";

function RestaurantMenuContent() {
  const params = useParams<{ id: string }>();
  const restaurantId = params?.id ?? "";
  const { addItem, openDrawer } = useCart();

  const [menu, setMenu] = React.useState<RestaurantMenuResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [addingDishId, setAddingDishId] = React.useState<string | null>(null);
  const [cartFeedbackError, setCartFeedbackError] = React.useState<string | null>(null);

  // Supported backend menu filters
  const [diet, setDiet] = React.useState<DietType | "">("");
  const [jainOnly, setJainOnly] = React.useState(false);
  const [maxPrice, setMaxPrice] = React.useState("");
  const [maxSpice, setMaxSpice] = React.useState("");
  const [maxEta, setMaxEta] = React.useState("");
  const [excludedAllergens, setExcludedAllergens] = React.useState<string[]>([]);

  const loadMenu = React.useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getRestaurantMenu(restaurantId, {
        diet: diet || undefined,
        jain_friendly: jainOnly || undefined,
        max_price: maxPrice ? Number(maxPrice) : undefined,
        max_spice: maxSpice !== "" ? Number(maxSpice) : undefined,
        max_eta: maxEta ? Number(maxEta) : undefined,
        exclude_allergen: excludedAllergens.length > 0 ? excludedAllergens : undefined,
      });
      setMenu(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load menu.");
    } finally {
      setLoading(false);
    }
  }, [restaurantId, diet, jainOnly, maxPrice, maxSpice, maxEta, excludedAllergens]);

  React.useEffect(() => {
    if (!restaurantId) return;
    let active = true;
    apiClient
      .getRestaurantMenu(restaurantId, {
        diet: diet || undefined,
        jain_friendly: jainOnly || undefined,
        max_price: maxPrice ? Number(maxPrice) : undefined,
        max_spice: maxSpice !== "" ? Number(maxSpice) : undefined,
        max_eta: maxEta ? Number(maxEta) : undefined,
        exclude_allergen: excludedAllergens.length > 0 ? excludedAllergens : undefined,
      })
      .then((data) => {
        if (!active) return;
        setMenu(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Could not load menu.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [restaurantId, diet, jainOnly, maxPrice, maxSpice, maxEta, excludedAllergens]);

  const toggleExcludeAllergen = (allergen: string) => {
    setExcludedAllergens((prev) =>
      prev.includes(allergen) ? prev.filter((a) => a !== allergen) : [...prev, allergen]
    );
  };

  const handleAddDish = async (dishId: string) => {
    setAddingDishId(dishId);
    setCartFeedbackError(null);
    try {
      const ok = await addItem(dishId, 1);
      if (ok) {
        openDrawer();
      }
    } finally {
      setAddingDishId(null);
    }
  };

  if (loading && !menu) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-44 rounded-3xl bg-[#F5ECD7] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-72 rounded-2xl bg-[#F5ECD7] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !menu) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="font-editorial text-2xl font-bold">Could Not Load Menu</h1>
          <p className="text-sm text-[#9E2A1C]">{error}</p>
          <div className="flex justify-center gap-3">
            <Link href="/restaurants">
              <Button variant="outline">Back to Restaurants</Button>
            </Link>
            <Button onClick={() => void loadMenu()}>Retry</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!menu) return null;

  const { restaurant, dishes, cross_contact_disclaimer } = menu;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <Link
        href="/restaurants"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#19253B] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        All Restaurants
      </Link>

      {/* Restaurant Hero */}
      <section className="rounded-3xl royal-gradient text-[#FFF8E9] gold-border p-6 sm:p-8 space-y-4 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-num text-xs px-2.5 py-0.5 rounded-md bg-[#D6A52A] text-[#19253B] font-bold">
                {restaurant.id}
              </span>
              <span className="text-xs text-[#FFF8E9]/80 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#FF941F]" />
                {restaurant.city} · {restaurant.cuisine}
              </span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
              {restaurant.name}
            </h1>
            {/* Strictly plain text rendering */}
            <p className="text-sm text-[#FFF8E9]/85 max-w-2xl">{restaurant.description}</p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <span className="font-mono-num text-sm font-bold px-3 py-1 rounded-xl bg-white/15 inline-flex items-center gap-1.5">
              <Star className="w-4 h-4 text-[#D6A52A] fill-[#D6A52A]" />
              {restaurant.rating.toFixed(1)}
            </span>
            <Badge tone={restaurant.currently_available ? "emerald" : "coral"}>
              {restaurant.currently_available ? "Open Now" : "Currently Closed"}
            </Badge>
            {restaurant.estimated_travel_minutes !== null && (
              <span className="text-xs font-mono-num text-[#FFF8E9]/80 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#FF941F]" />
                ~{restaurant.estimated_travel_minutes}m travel · {restaurant.open_hours}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 text-xs text-[#FFF8E9]/90 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-[#247A53] mt-0.5 shrink-0" />
          <span>{cross_contact_disclaimer}</span>
        </div>
      </section>

      {!restaurant.currently_available && (
        <div
          role="alert"
          className="rounded-2xl border border-[#E75D4C] bg-[#FDECE9] p-4 text-sm font-semibold text-[#9E2A1C] flex items-center gap-2.5"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>
            This restaurant is currently closed ({restaurant.open_hours}). Ordering is
            disabled.
          </span>
        </div>
      )}

      {cartFeedbackError && (
        <div
          role="alert"
          className="rounded-2xl border border-[#E75D4C] bg-[#FDECE9] p-4 text-sm font-semibold text-[#9E2A1C]"
        >
          {cartFeedbackError}
        </div>
      )}

      {/* Menu Filters */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            aria-label="Menu diet filter"
            value={diet}
            onChange={(e) => setDiet(e.target.value as DietType | "")}
            className="rounded-xl bg-white px-3 py-2 text-sm border border-[#D6A52A]/45"
          >
            <option value="">Profile Default Diet</option>
            {DIET_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1}
            placeholder="Max price (₹)"
            aria-label="Max price"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="rounded-xl bg-white px-3 py-2 text-sm border border-[#D6A52A]/45 font-mono-num"
          />

          <select
            aria-label="Max spice level"
            value={maxSpice}
            onChange={(e) => setMaxSpice(e.target.value)}
            className="rounded-xl bg-white px-3 py-2 text-sm border border-[#D6A52A]/45"
          >
            <option value="">Any Spice (0–5)</option>
            {[0, 1, 2, 3, 4, 5].map((lvl) => (
              <option key={lvl} value={lvl}>
                Max Spice {lvl}/5
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1}
            placeholder="Max ETA (mins)"
            aria-label="Max ETA minutes"
            value={maxEta}
            onChange={(e) => setMaxEta(e.target.value)}
            className="rounded-xl bg-white px-3 py-2 text-sm border border-[#D6A52A]/45 font-mono-num"
          />

          <label className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl bg-[#FFF8E9] border border-[#D6A52A]/35 cursor-pointer">
            <input
              type="checkbox"
              checked={jainOnly}
              onChange={(e) => setJainOnly(e.target.checked)}
              className="w-4 h-4 accent-[#247A53]"
            />
            Jain-friendly only
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#2B3A55]">Exclude allergens:</span>
          {KNOWN_ALLERGENS.map((a) => {
            const active = excludedAllergens.includes(a);
            return (
              <button
                key={a}
                type="button"
                onClick={() => toggleExcludeAllergen(a)}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? "bg-[#B83223] text-white border-[#9E2A1C]"
                    : "bg-[#FFF8E9] text-[#19253B] border-[#D6A52A]/40"
                }`}
              >
                {a}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Dishes Grid */}
      {dishes.length === 0 ? (
        <Card className="text-center py-10 space-y-2">
          <h2 className="font-editorial text-xl font-bold">No dishes match your filters</h2>
          <p className="text-sm text-[#2B3A55]">
            Your active dietary/allergen profile or menu filters excluded all dishes here.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {dishes.map((dish) => (
            <DishCard
              key={dish.id}
              dish={dish}
              restaurantAvailable={restaurant.currently_available}
              adding={addingDishId === dish.id}
              onAdd={(id) => void handleAddDish(id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function RestaurantMenuPage() {
  return (
    <React.Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="h-44 rounded-3xl bg-[#F5ECD7] animate-pulse" />
        </div>
      }
    >
      <RestaurantMenuContent />
    </React.Suspense>
  );
}
