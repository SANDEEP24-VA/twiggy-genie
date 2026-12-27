import { Flame, Leaf, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { VegType } from "@/types/api";

export function VegTypeBadge({ vegType }: { vegType: VegType }) {
  if (vegType === "veg") {
    return (
      <Badge tone="emerald">
        <span className="w-2 h-2 rounded-full bg-[#247A53]" aria-hidden="true" />
        Veg
      </Badge>
    );
  }
  if (vegType === "egg") {
    return (
      <Badge tone="gold">
        <span className="w-2 h-2 rounded-full bg-[#D6A52A]" aria-hidden="true" />
        Egg
      </Badge>
    );
  }
  return (
    <Badge tone="coral">
      <span className="w-2 h-2 rounded-full bg-[#E75D4C]" aria-hidden="true" />
      Nonveg
    </Badge>
  );
}

export function JainBadge({ jainFriendly }: { jainFriendly: boolean }) {
  if (!jainFriendly) return null;
  return (
    <Badge tone="emerald" className="border-[#D6A52A]/60">
      <Leaf className="w-3 h-3" />
      Jain Friendly
    </Badge>
  );
}

export function SpiceMeter({ level }: { level: number }) {
  return (
    <span
      className="inline-flex items-center gap-1 text-xs text-[#2B3A55] font-mono-num"
      title={`Spice level ${level} of 5`}
    >
      <Flame className="w-3.5 h-3.5 text-[#FF941F]" />
      Spice {level}/5
    </span>
  );
}

export function AllergenList({ allergens }: { allergens: string[] }) {
  if (!allergens || allergens.length === 0) {
    return (
      <span className="text-xs text-[#2B3A55]">
        No listed allergens (cross-contact not guaranteed)
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9E2A1C]">
        <ShieldAlert className="w-3.5 h-3.5" />
        Allergens:
      </span>
      {allergens.map((a) => (
        <Badge key={a} tone="coral">
          {a}
        </Badge>
      ))}
    </div>
  );
}
