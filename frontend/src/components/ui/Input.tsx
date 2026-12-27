import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className="space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-semibold text-[#19253B]"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          className={cn(
            "w-full rounded-xl bg-white px-3.5 py-2.5 text-sm text-[#19253B] placeholder:text-[#2B3A55]/60 border transition focus:outline-none focus:ring-2",
            error
              ? "border-[#E75D4C] focus:ring-[#E75D4C]/30"
              : "border-[#D6A52A]/45 focus:border-[#FF941F] focus:ring-[#FF941F]/25",
            className
          )}
          {...props}
        />
        {hint && !error && (
          <p id={`${inputId}-hint`} className="text-xs text-[#2B3A55]">
            {hint}
          </p>
        )}
        {error && (
          <p id={`${inputId}-error`} role="alert" className="text-xs font-medium text-[#B93222]">
            {error}
          </p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";
