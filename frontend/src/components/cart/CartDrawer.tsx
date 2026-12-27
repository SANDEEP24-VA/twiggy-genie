"use client";

import * as React from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2, X, AlertTriangle } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export function CartDrawer() {
  const {
    cart,
    loading,
    mutating,
    error,
    drawerOpen,
    closeDrawer,
    updateItem,
    removeItem,
  } = useCart();

  const closeBtnRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    if (!drawerOpen) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen, closeDrawer]);

  if (!drawerOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#19253B]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart"
    >
      <div className="w-full sm:max-w-md bg-[#FFF8E9] h-full flex flex-col border-l border-[#D6A52A]/40 shadow-2xl">
        {/* Header */}
        <div className="royal-gradient text-[#FFF8E9] px-5 py-4 flex items-center justify-between border-b border-[#D6A52A]/40">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#FF941F]" />
            <div>
              <h2 className="font-editorial text-lg font-bold">Your Royal Cart</h2>
              {cart && (
                <p className="text-xs text-[#FFF8E9]/75 font-mono-num">
                  Version #{cart.version} · Single-restaurant cart
                </p>
              )}
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart"
            className="p-1.5 rounded-lg text-[#FFF8E9]/85 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#E75D4C] bg-[#FDECE9] p-3 text-xs font-semibold text-[#9E2A1C] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="space-y-3" aria-label="Loading cart">
              <div className="h-20 rounded-xl bg-[#F5ECD7] animate-pulse" />
              <div className="h-20 rounded-xl bg-[#F5ECD7] animate-pulse" />
            </div>
          ) : !cart ? (
            <div className="rounded-2xl bg-white gold-border p-6 text-center space-y-3">
              <p className="text-sm font-medium text-[#19253B]">
                Sign in or start an evaluation session to manage your cart.
              </p>
              <div className="flex justify-center gap-2">
                <Link href="/login" onClick={closeDrawer}>
                  <Button size="sm">Log in</Button>
                </Link>
                <Link href="/eval" onClick={closeDrawer}>
                  <Button size="sm" variant="outline">
                    Eval Access
                  </Button>
                </Link>
              </div>
            </div>
          ) : cart.items.length === 0 ? (
            <div className="rounded-2xl bg-white gold-border p-8 text-center space-y-3">
              <ShoppingBag className="w-8 h-8 mx-auto text-[#D6A52A]" />
              <div className="font-editorial text-lg font-bold">Your cart is empty</div>
              <p className="text-xs text-[#2B3A55]">
                Explore verified kitchens across 6 cities and add dishes that match your
                dietary profile.
              </p>
              <Link href="/restaurants" onClick={closeDrawer}>
                <Button size="sm">Browse Restaurants</Button>
              </Link>
            </div>
          ) : (
            <>
              {cart.restaurant && (
                <div className="rounded-xl bg-white gold-border p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-[#2B3A55]">Ordering from</div>
                    <div className="font-editorial font-bold text-base text-[#19253B]">
                      {cart.restaurant.name}{" "}
                      <span className="font-mono-num text-xs text-[#2B3A55]">
                        ({cart.restaurant.id})
                      </span>
                    </div>
                  </div>
                  <Badge tone={cart.restaurant.is_open ? "emerald" : "coral"}>
                    {cart.restaurant.is_open ? "Open" : "Closed"}
                  </Badge>
                </div>
              )}

              <ul className="space-y-3">
                {cart.items.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl bg-white gold-border p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-semibold text-sm text-[#19253B]">
                        {item.dish_name}{" "}
                        <span className="font-mono-num text-xs text-[#2B3A55]">
                          ({item.dish_id})
                        </span>
                      </div>
                      <div className="text-xs text-[#2B3A55] font-mono-num">
                        ₹{item.unit_price} × {item.quantity} = ₹{item.line_total}
                      </div>
                      {item.allergens.length > 0 && (
                        <div className="text-xs text-[#9E2A1C]">
                          Allergens: {item.allergens.join(", ")}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={mutating}
                        aria-label={`Decrease quantity for ${item.dish_name}`}
                        onClick={() =>
                          item.quantity > 1
                            ? void updateItem(item.id, item.quantity - 1)
                            : void removeItem(item.id)
                        }
                        className="w-7 h-7 rounded-lg border border-[#D6A52A]/45 bg-[#FFF8E9] flex items-center justify-center hover:bg-[#F5ECD7] disabled:opacity-50"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono-num text-sm font-semibold w-5 text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={mutating || item.quantity >= 50}
                        aria-label={`Increase quantity for ${item.dish_name}`}
                        onClick={() => void updateItem(item.id, item.quantity + 1)}
                        className="w-7 h-7 rounded-lg bg-[#FF941F] text-[#19253B] flex items-center justify-center hover:brightness-105 disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={mutating}
                        aria-label={`Remove ${item.dish_name}`}
                        onClick={() => void removeItem(item.id)}
                        className="w-7 h-7 rounded-lg text-[#9E2A1C] hover:bg-[#FDECE9] flex items-center justify-center ml-1 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {/* Footer */}
        {cart && cart.items.length > 0 && (
          <div className="border-t border-[#D6A52A]/35 bg-[#F5ECD7] p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#2B3A55]">Subtotal</span>
              <span className="font-mono-num font-semibold">₹{cart.subtotal}</span>
            </div>
            <div className="flex items-center justify-between text-base font-bold">
              <span>Backend Total</span>
              <span className="font-mono-num text-xl text-[#19253B]">₹{cart.total}</span>
            </div>
            <p className="text-xs text-[#2B3A55]">{cart.pricing_note}</p>
            <Link href="/checkout" onClick={closeDrawer} className="block">
              <Button variant="primary" className="w-full">
                Proceed to Checkout →
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
