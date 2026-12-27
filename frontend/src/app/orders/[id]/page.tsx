"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import {
  CANCELLABLE_ORDER_STATUSES,
  ORDER_LIFECYCLE,
  type OrderRead,
} from "@/types/api";

function OrderDetailContent() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? "";
  const { notify } = useToast();

  const [order, setOrder] = React.useState<OrderRead | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [autoRefresh, setAutoRefresh] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState("");
  const [cancelling, setCancelling] = React.useState(false);

  const loadOrder = React.useCallback(
    async (isManual = false) => {
      if (!orderId) return;
      if (isManual) setRefreshing(true);
      try {
        const data = await apiClient.getOrder(orderId);
        setOrder(data);
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Could not load order.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orderId]
  );

  React.useEffect(() => {
    if (!orderId) return;
    let active = true;
    apiClient
      .getOrder(orderId)
      .then((data) => {
        if (!active) return;
        setOrder(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Could not load order.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  React.useEffect(() => {
    if (!autoRefresh || !orderId) return;
    const timer = setInterval(() => {
      void loadOrder(false);
    }, 15_000);
    return () => clearInterval(timer);
  }, [autoRefresh, orderId, loadOrder]);

  const handleConfirmCancel = async () => {
    if (!order || cancelling) return;
    setCancelling(true);
    try {
      const updated = await apiClient.cancelOrder(order.id, cancelReason.trim() || null);
      setOrder(updated);
      setCancelOpen(false);
      setCancelReason("");
      notify("Order cancelled.", "success");
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : "Could not cancel order.",
        "error"
      );
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-4">
        <div className="h-44 rounded-3xl bg-[#F5ECD7] animate-pulse" />
        <div className="h-56 rounded-2xl bg-[#F5ECD7] animate-pulse" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="font-editorial text-2xl font-bold">Order Unavailable</h1>
          <p className="text-sm text-[#9E2A1C]">{error ?? "Order not found."}</p>
          <Link href="/orders">
            <Button variant="outline">Back to Order History</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const isCancelled = order.status === "CANCELLED";
  const currentIdx = ORDER_LIFECYCLE.indexOf(
    order.status as (typeof ORDER_LIFECYCLE)[number]
  );
  const canCancel = CANCELLABLE_ORDER_STATUSES.has(order.status);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#19253B] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Order History
        </Link>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="w-4 h-4 accent-[#247A53]"
            />
            Periodic refresh (every 15s)
          </label>
          <Button
            variant="outline"
            size="sm"
            disabled={refreshing}
            onClick={() => void loadOrder(true)}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh Status
          </Button>
        </div>
      </div>

      {/* Header Card */}
      <section className="rounded-3xl royal-gradient text-[#FFF8E9] gold-border p-6 sm:p-8 space-y-4 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <span className="font-mono-num text-xs text-[#D6A52A] break-all">
              ORDER {order.id} · RESTAURANT {order.restaurant_id}
            </span>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold">
              Status: {order.status}
            </h1>
            <p className="text-xs text-[#FFF8E9]/75 font-mono-num">
              Last updated: {new Date(order.updated_at).toLocaleString()}
            </p>
          </div>
          <div className="text-right space-y-1">
            <div className="font-mono-num text-2xl font-bold text-[#FF941F]">
              ₹{order.total_price}
            </div>
            <div className="text-xs text-[#FFF8E9]/80 font-mono-num inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              ETA {order.eta_minutes} mins
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Timeline */}
        <div className="lg:col-span-7 space-y-5">
          <Card className="space-y-4">
            <h2 className="font-editorial text-xl font-bold">Order Progress</h2>

            {isCancelled ? (
              <div className="rounded-xl border border-[#E75D4C] bg-[#FDECE9] p-4 text-sm font-semibold text-[#9E2A1C] flex items-center gap-2">
                <XCircle className="w-5 h-5 shrink-0" />
                <span>This order has been cancelled.</span>
              </div>
            ) : (
              <ol className="space-y-3" aria-label="Order lifecycle timeline">
                {ORDER_LIFECYCLE.map((step, idx) => {
                  const completed = currentIdx >= idx;
                  const active = currentIdx === idx;
                  return (
                    <li
                      key={step}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
                        active
                          ? "border-[#FF941F] bg-[#FFF8E9] font-bold text-[#19253B]"
                          : completed
                            ? "border-[#247A53]/40 bg-[#247A53]/5 text-[#1A5B3E]"
                            : "border-[#D6A52A]/25 bg-white text-[#2B3A55]/85"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 font-mono-num">
                        <CheckCircle2
                          className={`w-4 h-4 ${
                            completed ? "text-[#247A53]" : "text-[#2B3A55]/30"
                          }`}
                        />
                        {step}
                      </span>
                      {active && <Badge tone="saffron">Current</Badge>}
                    </li>
                  );
                })}
              </ol>
            )}

            {/* Backend Events Log */}
            <div className="pt-4 border-t border-[#D6A52A]/25 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#2B3A55]">
                Persisted Status Events
              </h3>
              <ul className="space-y-2 text-xs">
                {order.events.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FFF8E9] px-3 py-2"
                  >
                    <div>
                      <span className="font-mono-num font-bold">{ev.status}</span>
                      {ev.note && <span className="text-[#2B3A55]"> — {ev.note}</span>}
                    </div>
                    <span className="font-mono-num text-[#2B3A55]">
                      {new Date(ev.created_at).toLocaleTimeString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </div>

        {/* Items & Cancellation */}
        <div className="lg:col-span-5 space-y-5">
          <Card className="space-y-4">
            <h2 className="font-editorial text-xl font-bold">Order Items</h2>
            <ul className="divide-y divide-[#D6A52A]/20 text-sm">
              {order.items.map((item) => (
                <li key={item.id} className="py-2 flex justify-between gap-2">
                  <span>
                    {item.quantity} × {item.item_name}{" "}
                    <span className="font-mono-num text-xs text-[#2B3A55]">
                      ({item.dish_id})
                    </span>
                  </span>
                  <span className="font-mono-num font-semibold">₹{item.total_price}</span>
                </li>
              ))}
            </ul>
            {order.delivery_address && (
              <div className="pt-3 border-t border-[#D6A52A]/25 text-xs text-[#2B3A55]">
                <strong>Delivery Address:</strong> {order.delivery_address}
              </div>
            )}

            <div className="pt-3 border-t border-[#D6A52A]/25 space-y-2">
              {canCancel ? (
                <Button
                  variant="danger"
                  className="w-full"
                  onClick={() => setCancelOpen(true)}
                >
                  Cancel Order
                </Button>
              ) : (
                <p className="text-xs text-[#2B3A55]">
                  Cancellation is only available while status is{" "}
                  <code className="font-mono-num">PLACED</code> or{" "}
                  <code className="font-mono-num">ACCEPTED</code>.
                </p>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Cancel Confirmation Dialog */}
      <Dialog
        open={cancelOpen}
        onClose={() => !cancelling && setCancelOpen(false)}
        title="Cancel Order"
      >
        <div className="space-y-4 text-sm">
          <p className="text-xs text-[#2B3A55]">
            Are you sure you want to cancel order{" "}
            <code className="font-mono-num font-semibold">{order.id}</code>? This action
            cannot be undone.
          </p>
          <Input
            label="Reason (Optional)"
            placeholder="Ordered by mistake"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={cancelling}
              onClick={() => setCancelOpen(false)}
            >
              Keep Order
            </Button>
            <Button
              variant="danger"
              disabled={cancelling}
              onClick={() => void handleConfirmCancel()}
            >
              {cancelling ? "Cancelling..." : "Confirm Cancellation"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export default function OrderDetailPage() {
  return (
    <React.Suspense
      fallback={
        <div className="max-w-4xl mx-auto px-4 py-10">
          <div className="h-44 rounded-3xl bg-[#F5ECD7] animate-pulse" />
        </div>
      }
    >
      <OrderDetailContent />
    </React.Suspense>
  );
}
