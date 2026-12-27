import Link from "next/link";
import { Clock, MapPin, Star, Utensils } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { RestaurantDiscovery } from "@/types/api";

export function RestaurantCard({ restaurant }: { restaurant: RestaurantDiscovery }) {
  const priceSymbols = "₹".repeat(Math.max(1, Math.min(4, restaurant.price_band)));

  return (
    <article className="card-elevated rounded-2xl overflow-hidden flex flex-col justify-between">
      <div>
        <div className="p-4 border-b border-[#D6A52A]/20 bg-gradient-to-r from-[#FFF8E9] to-white flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-num text-xs px-2 py-0.5 rounded-md bg-[#19253B] text-[#FFF8E9]">
                {restaurant.id}
              </span>
              <span className="text-xs font-medium text-[#2B3A55] flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#FF941F]" />
                {restaurant.city}
              </span>
              <span className="text-xs font-medium text-[#2B3A55] flex items-center gap-1">
                <Utensils className="w-3 h-3 text-[#D6A52A]" />
                {restaurant.cuisine}
              </span>
            </div>
            <h2 className="font-editorial text-lg font-bold text-[#19253B] truncate">
              {restaurant.name}
            </h2>
          </div>

          <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg bg-[#D6A52A]/20 text-[#19253B] inline-flex items-center gap-1 shrink-0">
            <Star className="w-3.5 h-3.5 text-[#D6A52A] fill-[#D6A52A]" />
            {restaurant.rating.toFixed(1)}
          </span>
        </div>

        <div className="p-4 space-y-3">
          {/* Rendered strictly as plain text (never dangerouslySetInnerHTML) */}
          <p className="text-xs text-[#2B3A55] leading-relaxed line-clamp-3">
            {restaurant.description}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <Badge tone={restaurant.currently_available ? "emerald" : "coral"}>
              {restaurant.currently_available
                ? "Open Now"
                : restaurant.is_open
                  ? `Closed · Hours ${restaurant.open_hours}`
                  : "Closed"}
            </Badge>
            <div className="flex items-center gap-3 font-mono-num text-[#2B3A55]">
              {restaurant.estimated_travel_minutes !== null && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#FF941F]" />
                  ~{restaurant.estimated_travel_minutes}m travel
                </span>
              )}
              <span>{priceSymbols}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 bg-[#F5ECD7]/65 border-t border-[#D6A52A]/20 flex items-center justify-between gap-2">
        <span className="text-xs text-[#2B3A55] font-mono-num">{restaurant.open_hours}</span>
        <Link
          href={`/restaurants/${restaurant.id}`}
          className="px-3.5 py-1.5 rounded-xl bg-[#FF941F] text-[#19253B] font-semibold text-xs hover:brightness-105 transition"
        >
          View Menu →
        </Link>
      </div>
    </article>
  );
}
