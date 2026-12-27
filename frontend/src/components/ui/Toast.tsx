"use client";

import * as React from "react";
import { CheckCircle2, AlertTriangle, X } from "lucide-react";

type ToastTone = "success" | "error";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  notify: (message: string, tone?: ToastTone) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);

  const notify = React.useCallback((message: string, tone: ToastTone = "success") => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`flex items-start justify-between gap-2 rounded-xl border px-4 py-3 text-sm shadow-lg ${
              t.tone === "success"
                ? "bg-white border-[#247A53]/40 text-[#19253B]"
                : "bg-[#FDECE9] border-[#E75D4C] text-[#9E2A1C]"
            }`}
          >
            <div className="flex items-start gap-2">
              {t.tone === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-[#247A53] mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[#E75D4C] mt-0.5 shrink-0" />
              )}
              <span className="font-medium">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((i) => i.id !== t.id))}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
