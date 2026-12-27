import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: "gold" | "saffron" | "emerald" | "coral" | "navy";
}

const toneClasses: Record<NonNullable<BadgeProps["tone"]>, string> = {
  gold: "bg-[#D6A52A]/20 text-[#19253B] border-[#D6A52A]/50",
  saffron: "bg-[#FF941F]/20 text-[#19253B] border-[#FF941F]/50",
  emerald: "bg-[#247A53]/12 text-[#1A5B3E] border-[#247A53]/35",
  coral: "bg-[#FDECE9] text-[#9E2A1C] border-[#E75D4C]/45",
  navy: "bg-[#19253B] text-[#FFF8E9] border-[#19253B]",
};

export function Badge({ className, tone = "gold", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        toneClasses[tone],
        className
      )}
      {...props}
    />
  );
}
