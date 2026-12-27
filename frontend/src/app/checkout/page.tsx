"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useCart } from "@/hooks/useCart";
import { useSession } from "@/hooks/useSession";
import { useToast } from "@/components/ui/Toast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import type { OrderPreviewResponse } from "@/types/api";

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, loading: cartLoading, refreshCart } = useCart();
  const { profile, loading: profileLoading } = useSession();
  const { notify } = useToast();

  // Transient in-memory preview state (confirmation_id is never persisted or rendered).
  const [preview, setPreview] = React.useState<OrderPreviewResponse | null>(null);
  const [previewing, setPreviewing] = React.useState(false);
  const [placing, setPlacing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [ambiguousError, setAmbiguousError] = React.useState<string | null>(null);

  // Delivery & budget inputs (null = fallback to loaded profile values)
  const [deliveryAddressInput, setDeliveryAddressInput] = React.useState<string | null>(null);
  const [recipientNameInput, setRecipientNameInput] = React.useState<string | null>(null);
  const [maxBudget, setMaxBudget] = React.useState("");

  // Two-stage high-value approval state (> ₹2,000)
  const [highValueDialogOpen, setHighValueDialogOpen] = React.useState(false);
  const [highValueChecked, setHighValueChecked] = React.useState(false);

  const deliveryAddress = deliveryAddressInput ?? profile?.delivery_address ?? "";
  const recipientName = recipientNameInput ?? profile?.name ?? "";

  // Preview is valid only while cart exists and matches previewed cart_version
  const activePreview =
    preview && cart && preview.cart_version === cart.version ? preview : null;

  const handleGeneratePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAmbiguousError(null);
    setHighValueDialogOpen(false);
    setHighValueChecked(false);

    const parsedBudget = maxBudget.trim() ? Number(maxBudget) : null;
    if (parsedBudget !== null && (!Number.isInteger(parsedBudget) || parsedBudget <= 0)) {
      setError("Max budget must be a positive whole number.");
      return;
    }

    setPreviewing(true);
    try {
      const res = await apiClient.previewOrder({
        delivery_address: deliveryAddress.trim() || null,
        max_budget: parsedBudget,
      });
      setPreview(res);
    } catch (err) {
      setPreview(null);
      setError(err instanceof ApiError ? err.message : "Could not generate order preview.");
    } finally {
      setPreviewing(false);
    }
  };

  const executePlaceOrder = async (highValueConfirmed: boolean) => {
    if (!activePreview || placing) return;
    setPlacing(true);
    setError(null);
    setAmbiguousError(null);

    const parsedBudget = maxBudget.trim() ? Number(maxBudget) : null;

    try {
      const order = await apiClient.placeOrder({
        confirmation_id: activePreview.confirmation_id,
        recipient_name: recipientName.trim() || null,
        delivery_address: activePreview.delivery_address,
        max_budget: parsedBudget,
        high_value_confirmed: highValueConfirmed,
      });
      setPreview(null);
      setHighValueDialogOpen(false);
      setHighValueChecked(false);
      await refreshCart();
      notify("Order placed successfully!", "success");
      router.push(`/orders/${order.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 || err.status === 410) {
          // Stale or expired confirmation: clear pending preview, refresh cart, require fresh preview
          setPreview(null);
          setHighValueDialogOpen(false);
          setHighValueChecked(false);
          await refreshCart();
          setError(`${err.message} Please generate a fresh preview.`);
        } else if (err.status >= 500) {
          setAmbiguousError(
            "The server returned an unexpected response during placement. Do not retry blindly—please check your Order History first."
          );
        } else {
          setError(err.message);
        }
      } else {
        // Never silently retry placement on network timeout/failure
        setAmbiguousError(
          "Network error or timeout while placing order. Please check your Order History before attempting another order."
        );
      }
    } finally {
      setPlacing(false);
    }
  };

  if (cartLoading || profileLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-4">
        <div className="h-40 rounded-2xl bg-[#F5ECD7] animate-pulse" />
        <div className="h-64 rounded-2xl bg-[#F5ECD7] animate-pulse" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="font-editorial text-2xl font-bold">Sign in to Checkout</h1>
          <p className="text-sm text-[#2B3A55]">
            Order previews and placement require an authenticated session.
          </p>
          <div className="flex justify-center gap-3">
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

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="font-editorial text-2xl font-bold">Your Cart is Empty</h1>
          <p className="text-sm text-[#2B3A55]">
            Add dishes from a verified kitchen before generating an order preview.
          </p>
          <Link href="/restaurants">
            <Button>Browse Restaurants</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="text-xs font-mono-num uppercase tracking-widest text-[#247A53] font-semibold">
            Secure Two-Step Checkout
          </span>
          <h1 className="font-editorial text-3xl font-bold mt-1">Review &amp; Confirm Order</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="emerald">Diet: {profile.diet}</Badge>
          {profile.allergens.length > 0 && (
            <Badge tone="coral">Excluded: {profile.allergens.join(", ")}</Badge>
          )}
          {profile.default_budget !== null && (
            <Badge tone="gold">Profile Budget: ₹{profile.default_budget}</Badge>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#E75D4C] bg-[#FDECE9] p-4 text-sm font-semibold text-[#9E2A1C] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {ambiguousError && (
        <div
          role="alert"
          className="rounded-2xl border border-[#E75D4C] bg-[#FDECE9] p-4 text-sm text-[#9E2A1C] space-y-2"
        >
          <div className="font-semibold">{ambiguousError}</div>
          <Link href="/orders" className="inline-block underline font-semibold">
            Verify in Order History →
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Cart Items & Delivery Form */}
        <div className="lg:col-span-7 space-y-5">
          <Card className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#D6A52A]/25 pb-3">
              <div>
                <div className="text-xs text-[#2B3A55]">Restaurant</div>
                <h2 className="font-editorial text-xl font-bold">
                  {cart.restaurant?.name}{" "}
                  <span className="font-mono-num text-xs text-[#2B3A55]">
                    ({cart.restaurant?.id})
                  </span>
                </h2>
              </div>
              <Badge tone="gold">Cart v{cart.version}</Badge>
            </div>

            <ul className="divide-y divide-[#D6A52A]/20 text-sm">
              {cart.items.map((item) => (
                <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-[#19253B]">
                      {item.quantity} × {item.dish_name}
                    </div>
                    <div className="text-xs text-[#2B3A55] font-mono-num">
                      ₹{item.unit_price} each · {item.dish_id}
                    </div>
                  </div>
                  <span className="font-mono-num font-bold">₹{item.line_total}</span>
                </li>
              ))}
            </ul>

            <div className="pt-3 border-t border-[#D6A52A]/25 flex items-center justify-between font-bold text-base">
              <span>Cart Total</span>
              <span className="font-mono-num text-xl">₹{cart.total}</span>
            </div>
          </Card>

          <Card>
            <form onSubmit={handleGeneratePreview} className="space-y-4">
              <h2 className="font-editorial text-xl font-bold">Delivery &amp; Budget Details</h2>
              <Input
                label="Delivery Address"
                placeholder="100ft Rd, Indiranagar, Bengaluru"
                value={deliveryAddress}
                onChange={(e) => {
                  setDeliveryAddressInput(e.target.value);
                  setPreview(null);
                }}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Recipient Name (Optional)"
                  placeholder="Aarav"
                  value={recipientName}
                  onChange={(e) => setRecipientNameInput(e.target.value)}
                />
                <Input
                  label="Active Max Budget ₹ (Optional)"
                  type="number"
                  min={1}
                  placeholder={profile.default_budget ? String(profile.default_budget) : "No limit"}
                  value={maxBudget}
                  onChange={(e) => {
                    setMaxBudget(e.target.value);
                    setPreview(null);
                  }}
                />
              </div>
              <Button
                type="submit"
                variant="navy"
                disabled={previewing || placing}
                className="w-full"
              >
                {previewing
                  ? "Generating Verified Preview..."
                  : activePreview
                    ? "Refresh Order Preview"
                    : "Generate Order Preview"}
              </Button>
            </form>
          </Card>
        </div>

        {/* Right: Verified Preview & Explicit Approval */}
        <div className="lg:col-span-5">
          <Card className="space-y-4 sticky top-24">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-bold">Verified Preview</h2>
              <Lock className="w-4 h-4 text-[#D6A52A]" />
            </div>

            {!activePreview ? (
              <div className="rounded-xl bg-[#FFF8E9] border border-[#D6A52A]/35 p-5 text-xs text-[#2B3A55] space-y-2">
                <p className="font-semibold text-[#19253B]">Preview required before placement</p>
                <p>
                  Generate an order preview to lock in backend-calculated totals, delivery ETA,
                  and expiry before confirming your order.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#FFF8E9] border border-[#D6A52A]/40 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#2B3A55]">Final Amount</span>
                    <span className="font-mono-num text-lg font-bold text-[#19253B]">
                      ₹{activePreview.final_amount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#2B3A55] inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#FF941F]" />
                      Estimated Delivery
                    </span>
                    <span className="font-mono-num font-semibold">
                      {activePreview.eta_minutes} mins
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#2B3A55]">Delivery Address</span>
                    <span className="font-semibold text-right max-w-[60%]">
                      {activePreview.delivery_address || "City Reference (Eval/No street address)"}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#D6A52A]/25">
                    <span className="text-[#2B3A55]">Preview Expires</span>
                    <span className="font-mono-num">
                      {new Date(activePreview.expires_at).toLocaleTimeString()}
                    </span>
                  </div>
                </div>

                {activePreview.requires_high_value_confirm ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-[#E75D4C] bg-[#FDECE9] p-3 text-xs font-semibold text-[#9E2A1C] flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        High-value order (&gt; ₹2,000): requires a separate explicit
                        second confirmation step.
                      </span>
                    </div>
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={placing}
                      onClick={() => {
                        setHighValueChecked(false);
                        setHighValueDialogOpen(true);
                      }}
                      className="w-full"
                    >
                      Proceed to High-Value Approval
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    disabled={placing}
                    onClick={() => void executePlaceOrder(false)}
                    className="w-full"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {placing ? "Placing Order..." : "Confirm & Place Order"}
                  </Button>
                )}

                <p className="text-xs text-[#2B3A55] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#247A53] shrink-0" />
                  Single-use confirmation bound to Cart v{activePreview.cart_version}.
                </p>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Stage 2: Separate High-Value Approval Dialog (> ₹2,000) */}
      <Dialog
        open={highValueDialogOpen}
        onClose={() => !placing && setHighValueDialogOpen(false)}
        title="High-Value Order Approval (> ₹2,000)"
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-xl bg-[#FDECE9] border border-[#E75D4C] p-3.5 text-xs text-[#9E2A1C] space-y-1">
            <div className="font-bold">Additional Approval Required</div>
            <p>
              This order totals{" "}
              <strong className="font-mono-num">₹{activePreview?.final_amount}</strong>, which
              exceeds ₹2,000. Please confirm explicitly before placement.
            </p>
          </div>

          <label className="flex items-start gap-2.5 text-xs font-semibold text-[#19253B] cursor-pointer">
            <input
              type="checkbox"
              checked={highValueChecked}
              onChange={(e) => setHighValueChecked(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-[#E75D4C]"
            />
            <span>
              I explicitly confirm placing this high-value order of ₹
              {activePreview?.final_amount}.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              disabled={placing}
              onClick={() => setHighValueDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!highValueChecked || placing}
              onClick={() => void executePlaceOrder(true)}
            >
              {placing ? "Placing Order..." : "Confirm & Place High-Value Order"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
