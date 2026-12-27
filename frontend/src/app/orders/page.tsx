"use client";

import * as React from "react";
import Link from "next/link";
import { Clock, Package, ArrowRight } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { OrderRead, OrderStatus } from "@/types/api";

function statusTone(status: OrderStatus) {
  if (status === "DELIVERED") return "emerald" as const;
  if (status === "CANCELLED") return "coral" as const;
  if (status === "OUT_FOR_DELIVERY") return "saffron" as const;
  return "gold" as const;
}

export default function OrdersPage() {
  const [orders, setOrders] = React.useState<OrderRead[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [authRequired, setAuthRequired] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    apiClient
      .listOrders()
      .then((data) => {
        if (!active) return;
        setOrders(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          setAuthRequired(true);
        } else {
          setError(err instanceof ApiError ? err.message : "Could not load orders.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-4" aria-label="Loading orders">
        <div className="h-28 rounded-2xl bg-[#F5ECD7] animate-pulse" />
        <div className="h-28 rounded-2xl bg-[#F5ECD7] animate-pulse" />
      </div>
    );
  }

  if (authRequired) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="font-editorial text-2xl font-bold">Sign in to View Orders</h1>
          <p className="text-sm text-[#2B3A55]">
            Order history is strictly isolated per authenticated user.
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

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="text-xs font-mono-num uppercase tracking-widest text-[#247A53] font-semibold">
            Your Order Ledger
          </span>
          <h1 className="font-editorial text-3xl font-bold mt-1">Order History</h1>
        </div>
        <Link href="/restaurants">
          <Button variant="outline" size="sm">
            Browse Restaurants
          </Button>
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#E75D4C] bg-[#FDECE9] p-4 text-sm font-semibold text-[#9E2A1C]"
        >
          {error}
        </div>
      )}

      {orders.length === 0 && !error ? (
        <Card className="text-center py-12 space-y-3">
          <Package className="w-9 h-9 mx-auto text-[#D6A52A]" />
          <h2 className="font-editorial text-xl font-bold">No orders placed yet</h2>
          <p className="text-sm text-[#2B3A55]">
            Explore verified kitchens and place your first guarded order.
          </p>
          <Link href="/restaurants">
            <Button>Explore Kitchens</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Card key={order.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-xs px-2 py-0.5 rounded bg-[#19253B] text-[#FFF8E9]">
                      {order.restaurant_id}
                    </span>
                    <span className="font-mono-num text-xs text-[#2B3A55]">
                      Order {order.id}
                    </span>
                  </div>
                  <div className="text-xs text-[#2B3A55]">
                    Placed {new Date(order.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={statusTone(order.status)}>{order.status}</Badge>
                  <span className="font-mono-num text-lg font-bold text-[#19253B]">
                    ₹{order.total_price}
                  </span>
                </div>
              </div>

              <div className="text-sm text-[#19253B]">
                {order.items.map((i) => `${i.quantity} × ${i.item_name}`).join(", ")}
              </div>

              <div className="pt-2 border-t border-[#D6A52A]/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#2B3A55] font-mono-num inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#FF941F]" />
                  ETA {order.eta_minutes} mins
                </span>
                <Link
                  href={`/orders/${order.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#19253B] hover:underline"
                >
                  Track &amp; Details
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
