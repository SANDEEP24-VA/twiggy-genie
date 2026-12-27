"use client";

import * as React from "react";
import { ShieldCheck, ShieldAlert, Clock, IndianRupee, Store } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { PendingActionSummary } from "@/types/api";

interface PendingApprovalCardProps {
  pendingAction: PendingActionSummary | null;
  sending: boolean;
  onSendApproval: (phrase: string) => void;
}

export function PendingApprovalCard({
  pendingAction,
  sending,
  onSendApproval,
}: PendingApprovalCardProps) {
  if (!pendingAction || pendingAction.type !== "order_consent") {
    return null;
  }

  const isHighValueStage = pendingAction.stage === "awaiting_high_value_confirm";
  const isNormalStage = pendingAction.stage === "awaiting_confirm";

  if (!isHighValueStage && !isNormalStage) {
    return null;
  }

  if (isHighValueStage) {
    return (
      <Card
        role="region"
        aria-label="High-value order confirmation required"
        className="border-2 border-[#E75D4C] bg-[#FDECE9]/80 p-5 space-y-4 shadow-md"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E75D4C] text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-editorial text-lg font-bold text-[#19253B]">
                  High-Value Order Approval Required
                </h2>
                <Badge tone="coral">Stage 2 of 2</Badge>
              </div>
              <p className="text-xs text-[#9E2A1C] font-medium mt-0.5">
                This order exceeds ₹2,000 and is still NOT placed. A separate explicit second approval is required.
              </p>
            </div>
          </div>
          {pendingAction.final_amount != null && (
            <div className="text-right">
              <span className="text-[11px] uppercase tracking-wider text-[#9E2A1C] font-semibold block">
                Final Amount
              </span>
              <span className="font-mono-num text-xl font-bold text-[#19253B]">
                ₹{pendingAction.final_amount}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-white/80 rounded-xl p-3 border border-[#E75D4C]/30">
          {pendingAction.restaurant_id && (
            <div className="flex items-center gap-2">
              <Store className="w-3.5 h-3.5 text-[#19253B]/70" />
              <span>Restaurant: <strong className="font-mono-num">{pendingAction.restaurant_id}</strong></span>
            </div>
          )}
          {pendingAction.final_amount != null && (
            <div className="flex items-center gap-2">
              <IndianRupee className="w-3.5 h-3.5 text-[#19253B]/70" />
              <span>Total: <strong className="font-mono-num">₹{pendingAction.final_amount}</strong></span>
            </div>
          )}
          {pendingAction.eta_minutes != null && (
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-[#19253B]/70" />
              <span>ETA: <strong className="font-mono-num">{pendingAction.eta_minutes} mins</strong></span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="danger"
            disabled={sending}
            onClick={() => onSendApproval("confirm high-value order")}
          >
            Confirm High-Value Order (₹{pendingAction.final_amount ?? "—"})
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={sending}
            onClick={() => onSendApproval("cancel")}
          >
            Decline Order
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card
      role="region"
      aria-label="Order confirmation required"
      className="border-2 border-[#D6A52A] bg-[#FFF8E9] p-5 space-y-4 shadow-md"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl saffron-gradient text-[#19253B] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-editorial text-lg font-bold text-[#19253B]">
                Review & Confirm Order
              </h2>
              <Badge tone="gold">
                {pendingAction.requires_high_value_confirm ? "Stage 1 of 2" : "Awaiting Consent"}
              </Badge>
            </div>
            <p className="text-xs text-[#19253B]/80 mt-0.5">
              Your order has <strong>not yet been placed</strong>. Confirm below to authorize this previewed order.
            </p>
          </div>
        </div>
        {pendingAction.final_amount != null && (
          <div className="text-right">
            <span className="text-[11px] uppercase tracking-wider text-[#19253B]/65 font-semibold block">
              Order Total
            </span>
            <span className="font-mono-num text-xl font-bold text-[#19253B]">
              ₹{pendingAction.final_amount}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-white rounded-xl p-3 border border-[#D6A52A]/35">
        {pendingAction.restaurant_id && (
          <div className="flex items-center gap-2">
            <Store className="w-3.5 h-3.5 text-[#D6A52A]" />
            <span>Restaurant: <strong className="font-mono-num">{pendingAction.restaurant_id}</strong></span>
          </div>
        )}
        {pendingAction.cart_version != null && (
          <div className="flex items-center gap-2">
            <span>Cart Version: <strong className="font-mono-num">v{pendingAction.cart_version}</strong></span>
          </div>
        )}
        {pendingAction.eta_minutes != null && (
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-[#247A53]" />
            <span>Estimated ETA: <strong className="font-mono-num">{pendingAction.eta_minutes} mins</strong></span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="primary"
          disabled={sending}
          onClick={() => onSendApproval("confirm order")}
        >
          Confirm Order
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={sending}
          onClick={() => onSendApproval("cancel")}
        >
          Decline
        </Button>
      </div>
    </Card>
  );
}
