"use client";

import Image from "next/image";
import { Clock, Plus, Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  AllergenList,
  JainBadge,
  SpiceMeter,
  VegTypeBadge,
} from "@/components/catalog/DietaryBadges";
import type { DishDiscovery } from "@/types/api";

interface DishCardProps {
  dish: DishDiscovery;
  restaurantAvailable: boolean;
  onAdd: (dishId: string) => void;
  adding?: boolean;
}

export function DishCard({
  dish,
  restaurantAvailable,
  onAdd,
  adding = false,
}: DishCardProps) {
  const numericId = Number(dish.id.replace(/\D/g, "")) || 1;
  const imageSrc =
    numericId % 2 === 1 ? "/images/hero-dosa.jpg" : "/images/hero-biryani.jpg";

  return (
    <article className="card-elevated rounded-2xl overflow-hidden flex flex-col justify-between">
      <div>
        <div className="relative h-36 bg-[#243554]">
          <Image
            src={imageSrc}
            alt={dish.name}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 33vw"
          />
          <div className="absolute top-2.5 left-2.5 font-mono-num text-xs px-2 py-0.5 rounded-md bg-[#19253B]/90 text-[#FFF8E9]">
            {dish.id}
          </div>
          <div className="absolute top-2.5 right-2.5 font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-white/95 text-[#19253B] inline-flex items-center gap-1">
            <Star className="w-3 h-3 text-[#D6A52A] fill-[#D6A52A]" />
            {dish.rating.toFixed(1)}
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-editorial text-lg font-bold text-[#19253B]">
              {dish.name}
            </h3>
            <span className="font-mono-num text-base font-bold text-[#19253B] shrink-0">
              ₹{dish.price}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <VegTypeBadge vegType={dish.veg_type} />
            <JainBadge jainFriendly={dish.jain_friendly} />
            <SpiceMeter level={dish.spice_level} />
          </div>

          <div className="text-xs text-[#2B3A55] font-mono-num flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#FF941F]" />
              Prep {dish.prep_minutes}m
            </span>
            {dish.estimated_eta_minutes !== null && (
              <span>ETA ~{dish.estimated_eta_minutes}m</span>
            )}
          </div>

          <AllergenList allergens={dish.allergens} />
        </div>
      </div>

      <div className="px-4 py-3 bg-[#F5ECD7]/60 border-t border-[#D6A52A]/20 flex items-center justify-between gap-2">
        <span className="text-xs text-[#2B3A55]">
          {dish.is_compatible === false
            ? dish.compatibility_reasons[0] ?? "Incompatible with profile"
            : "Server-verified"}
        </span>
        <Button
          size="sm"
          disabled={!restaurantAvailable || adding || dish.is_compatible === false}
          onClick={() => onAdd(dish.id)}
          aria-label={`Add ${dish.name} to cart`}
        >
          <Plus className="w-3.5 h-3.5" />
          {!restaurantAvailable ? "Closed" : adding ? "Adding..." : "Add"}
        </Button>
      </div>
    </article>
  );
}
