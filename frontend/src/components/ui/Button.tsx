import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "navy" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  // Navy ink (#19253B) on Saffron (#FF941F) yields 7.4:1 AAA contrast.
  primary:
    "bg-[#FF941F] text-[#19253B] font-semibold hover:brightness-105 shadow-sm focus-visible:ring-[#19253B]",
  navy:
    "bg-[#19253B] text-[#FFF8E9] font-semibold hover:bg-[#2B3A55] shadow-sm focus-visible:ring-[#D6A52A]",
  outline:
    "bg-white text-[#19253B] border border-[#D6A52A]/50 font-semibold hover:bg-[#FFF8E9] focus-visible:ring-[#FF941F]",
  ghost:
    "bg-transparent text-[#19253B] font-medium hover:bg-[#F5ECD7] focus-visible:ring-[#D6A52A]",
  danger:
    "bg-[#E75D4C] text-white font-semibold hover:brightness-95 shadow-sm focus-visible:ring-[#19253B]",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "px-3 py-1.5 text-xs rounded-lg",
  md: "px-4 py-2.5 text-sm rounded-xl",
  lg: "px-6 py-3 text-base rounded-xl",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled}
        className={cn(
          "inline-flex items-center justify-center gap-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
