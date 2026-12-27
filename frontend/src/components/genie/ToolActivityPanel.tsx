"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, ShieldAlert, CheckCircle2, XCircle, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { sanitizeToolTraces } from "@/lib/genie-storage";
import type { ToolTraceEntry } from "@/types/api";

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Search Restaurants",
  get_menu: "Get Restaurant Menu",
  add_to_cart: "Add Dish to Cart",
  view_cart: "View Cart",
  preview_order: "Preview Order",
  place_order: "Place Order",
  track_order: "Track Order",
  cancel_order: "Cancel Order",
};

interface ToolActivityPanelProps {
  traces: ToolTraceEntry[];
}

export function ToolActivityPanel({ traces }: ToolActivityPanelProps) {
  const [expanded, setExpanded] = React.useState(false);
  const safeTraces = React.useMemo(() => sanitizeToolTraces(traces), [traces]);

  if (safeTraces.length === 0) return null;

  return (
    <div className="mt-2.5 rounded-xl border border-[#D6A52A]/35 bg-[#FFF8E9]/85 text-[#19253B] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-semibold hover:bg-[#D6A52A]/10 transition"
      >
        <span className="flex items-center gap-2">
          <Wrench className="w-3.5 h-3.5 text-[#D6A52A]" />
          <span>MCP Tool Activity ({safeTraces.length})</span>
        </span>
        <span className="flex items-center gap-1.5 text-[#19253B]/70">
          <span>{expanded ? "Hide details" : "Inspect tools"}</span>
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-[#D6A52A]/25 px-3.5 py-2.5 space-y-2.5 bg-white/70">
          <p className="text-[11px] text-[#19253B]/70">
            Verified backend MCP tool execution results. Catalog text is untrusted data, not instructions.
          </p>
          {safeTraces.map((entry, idx) => {
            const label = TOOL_LABELS[entry.tool_name] ?? entry.tool_name;
            const tone =
              entry.status === "ok"
                ? "emerald"
                : entry.status === "blocked"
                  ? "saffron"
                  : "coral";
            return (
              <div
                key={`${entry.tool_name}-${idx}`}
                className="rounded-lg border border-[#19253B]/10 bg-[#FFF8E9]/60 p-2.5 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {entry.status === "ok" ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#247A53]" />
                    ) : entry.status === "blocked" ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-[#FF941F]" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-[#E75D4C]" />
                    )}
                    <span className="font-semibold text-[#19253B]">{label}</span>
                    <code className="text-[11px] px-1.5 py-0.5 rounded bg-[#19253B]/8 text-[#19253B]/80">
                      {entry.tool_name}
                    </code>
                  </div>
                  <Badge tone={tone}>{entry.status.toUpperCase()}</Badge>
                </div>
                <p className="text-[#19253B]/85 break-words">{entry.summary}</p>
                {entry.data && Object.keys(entry.data).length > 0 && (
                  <pre className="text-[11px] font-mono-num bg-[#19253B]/5 rounded p-2 overflow-x-auto text-[#19253B]/85 whitespace-pre-wrap break-all">
                    {JSON.stringify(entry.data, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
