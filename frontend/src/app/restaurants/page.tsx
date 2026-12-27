"use client";

import * as React from "react";
import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { RestaurantCard } from "@/components/catalog/RestaurantCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  CITY_OPTIONS,
  CUISINE_OPTIONS,
  type CityType,
  type RestaurantDiscovery,
} from "@/types/api";

export default function RestaurantsPage() {
  const [restaurants, setRestaurants] = React.useState<RestaurantDiscovery[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [authRequired, setAuthRequired] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Backend-supported query filters
  const [city, setCity] = React.useState<CityType | "">("");
  const [cuisine, setCuisine] = React.useState("");
  const [minRating, setMinRating] = React.useState("");
  const [priceBand, setPriceBand] = React.useState("");
  const [maxTravelEta, setMaxTravelEta] = React.useState("");
  const [availableOnly, setAvailableOnly] = React.useState(false);

  // Client-side name search over fetched results
  const [searchText, setSearchText] = React.useState("");

  const fetchRestaurants = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuthRequired(false);
    try {
      const data = await apiClient.listRestaurants({
        city: city || undefined,
        cuisine: cuisine || undefined,
        min_rating: minRating ? Number(minRating) : undefined,
        price_band: priceBand ? Number(priceBand) : undefined,
        max_travel_eta: maxTravelEta ? Number(maxTravelEta) : undefined,
        available_only: availableOnly,
      });
      setRestaurants(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthRequired(true);
      } else {
        setError(
          err instanceof ApiError ? err.message : "Could not load restaurants."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [city, cuisine, minRating, priceBand, maxTravelEta, availableOnly]);

  React.useEffect(() => {
    let active = true;
    apiClient
      .listRestaurants({
        city: city || undefined,
        cuisine: cuisine || undefined,
        min_rating: minRating ? Number(minRating) : undefined,
        price_band: priceBand ? Number(priceBand) : undefined,
        max_travel_eta: maxTravelEta ? Number(maxTravelEta) : undefined,
        available_only: availableOnly,
      })
      .then((data) => {
        if (!active) return;
        setRestaurants(data);
        setError(null);
        setAuthRequired(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          setAuthRequired(true);
        } else {
          setError(
            err instanceof ApiError ? err.message : "Could not load restaurants."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [city, cuisine, minRating, priceBand, maxTravelEta, availableOnly]);

  const visibleRestaurants = React.useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return restaurants;
    return restaurants.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q)
    );
  }, [restaurants, searchText]);

  if (authRequired) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="font-editorial text-2xl font-bold">Sign in to Browse Kitchens</h1>
          <p className="text-sm text-[#2B3A55]">
            Discovery uses your authenticated profile coordinates and dietary guardrails.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/login">
              <Button>Log in</Button>
            </Link>
            <Link href="/eval">
              <Button variant="outline">Evaluation Access</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="text-xs font-mono-num uppercase tracking-widest text-[#247A53] font-semibold">
            Verified Catalogue · 120 Restaurants
          </span>
          <h1 className="font-editorial text-3xl font-bold mt-1">
            Restaurant Discovery
          </h1>
        </div>
        <div className="text-xs text-[#2B3A55]">
          Showing <span className="font-mono-num font-bold">{visibleRestaurants.length}</span>{" "}
          restaurants · Descriptions treated as untrusted data
        </div>
      </div>

      {/* Filters Panel */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#19253B]">
          <SlidersHorizontal className="w-4 h-4 text-[#FF941F]" />
          <span>Filter Kitchens</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Input
              aria-label="Search restaurants by name"
              placeholder="Search name or ID (e.g. R001)..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <Search className="w-4 h-4 text-[#2B3A55]/60 absolute right-3 top-3 pointer-events-none" />
          </div>

          <select
            aria-label="Filter by city"
            value={city}
            onChange={(e) => setCity(e.target.value as CityType | "")}
            className="rounded-xl bg-white px-3 py-2.5 text-sm border border-[#D6A52A]/45 focus:border-[#FF941F] focus:outline-none"
          >
            <option value="">All Cities</option>
            {CITY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by cuisine"
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            className="rounded-xl bg-white px-3 py-2.5 text-sm border border-[#D6A52A]/45 focus:border-[#FF941F] focus:outline-none"
          >
            <option value="">All Cuisines</option>
            {CUISINE_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Minimum rating"
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="rounded-xl bg-white px-3 py-2.5 text-sm border border-[#D6A52A]/45 focus:border-[#FF941F] focus:outline-none"
          >
            <option value="">Any Rating</option>
            <option value="4.5">★ 4.5+</option>
            <option value="4.0">★ 4.0+</option>
            <option value="3.5">★ 3.5+</option>
          </select>

          <select
            aria-label="Price band"
            value={priceBand}
            onChange={(e) => setPriceBand(e.target.value)}
            className="rounded-xl bg-white px-3 py-2.5 text-sm border border-[#D6A52A]/45 focus:border-[#FF941F] focus:outline-none"
          >
            <option value="">All Price Bands</option>
            <option value="1">₹ (Budget)</option>
            <option value="2">₹₹ (Moderate)</option>
            <option value="3">₹₹₹ (Premium)</option>
            <option value="4">₹₹₹₹ (Luxury)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
                className="w-4 h-4 accent-[#247A53]"
              />
              Open now only
            </label>

            <label className="inline-flex items-center gap-2 font-semibold">
              <span>Max travel (mins):</span>
              <input
                type="number"
                min={1}
                placeholder="Any"
                aria-label="Max travel minutes"
                value={maxTravelEta}
                onChange={(e) => setMaxTravelEta(e.target.value)}
                className="w-20 rounded-lg bg-white px-2.5 py-1 border border-[#D6A52A]/45 font-mono-num"
              />
            </label>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setCity("");
              setCuisine("");
              setMinRating("");
              setPriceBand("");
              setMaxTravelEta("");
              setAvailableOnly(false);
              setSearchText("");
            }}
          >
            Reset Filters
          </Button>
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#E75D4C] bg-[#FDECE9] p-4 text-sm font-semibold text-[#9E2A1C] flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={() => void fetchRestaurants()}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-label="Loading restaurants">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-64 rounded-2xl bg-[#F5ECD7] animate-pulse" />
          ))}
        </div>
      ) : visibleRestaurants.length === 0 ? (
        <Card className="text-center py-12 space-y-3">
          <h2 className="font-editorial text-xl font-bold">No matching kitchens found</h2>
          <p className="text-sm text-[#2B3A55]">
            Try broadening your city, rating, or travel ETA filters.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleRestaurants.map((r) => (
            <RestaurantCard key={r.id} restaurant={r} />
          ))}
        </div>
      )}
    </div>
  );
}
