"use client";

import * as React from "react";
import Link from "next/link";
import {
  Sparkles,
  Send,
  RotateCcw,
  ShieldCheck,
  AlertCircle,
  Lock,
  Loader2,
  MessageSquarePlus,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ToolActivityPanel } from "@/components/genie/ToolActivityPanel";
import { PendingApprovalCard } from "@/components/genie/PendingApprovalCard";
import { apiClient, ApiError } from "@/lib/api-client";
import {
  clearGenieState,
  loadGenieState,
  saveGenieState,
  sanitizeToolTraces,
  type GenieChatMessage,
} from "@/lib/genie-storage";
import { useSession } from "@/hooks/useSession";
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/components/ui/Toast";
import type { PendingActionSummary } from "@/types/api";

const MAX_MESSAGE_LENGTH = 2000;

const STARTER_PROMPTS = [
  "Find vegetarian food near me",
  "Show Jain-friendly restaurants",
  "Recommend dishes within my budget",
  "Find food without my listed allergens",
  "Show my current cart",
  "Track my latest order",
] as const;

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function GenieWorkspacePage() {
  const { profile, loading: sessionLoading, refresh: refreshSession } = useSession();

  if (sessionLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <Card className="p-8 space-y-4 animate-pulse">
          <div className="h-7 w-56 rounded bg-[#19253B]/10" />
          <div className="h-4 w-80 rounded bg-[#19253B]/10" />
          <div className="h-64 rounded-2xl bg-[#19253B]/5" />
        </Card>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <Card className="p-8 text-center space-y-5 border-2 border-[#D6A52A]/40">
          <div className="w-12 h-12 rounded-2xl saffron-gradient text-[#19253B] flex items-center justify-center mx-auto shadow">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#19253B]">
              Sign in to talk with Twiggy Genie
            </h1>
            <p className="text-sm text-[#19253B]/75 max-w-md mx-auto">
              Twiggy Genie uses your authenticated dietary profile, allergen exclusions, city, and
              budget to safely discover dishes and preview orders via MCP.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/login">
              <Button variant="primary">Sign In</Button>
            </Link>
            <Link href="/eval">
              <Button variant="outline">Judge / Eval Access</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return <GenieChatSession key={profile.user_id} profile={profile} refreshSession={refreshSession} />;
}

function GenieChatSession({
  profile,
  refreshSession,
}: {
  profile: NonNullable<ReturnType<typeof useSession>["profile"]>;
  refreshSession: () => Promise<void>;
}) {
  const { refreshCart } = useCart();
  const { notify } = useToast();

  const initial = React.useMemo(() => loadGenieState(profile.user_id), [profile.user_id]);
  const [conversationId, setConversationId] = React.useState<string | null>(
    () => initial?.conversationId ?? null
  );
  const [messages, setMessages] = React.useState<GenieChatMessage[]>(
    () => initial?.messages ?? []
  );
  const [pendingAction, setPendingAction] = React.useState<PendingActionSummary | null>(
    () => initial?.pendingAction ?? null
  );

  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null);

  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = React.useRef(true);

  React.useEffect(() => {
    saveGenieState({
      userId: profile.user_id,
      conversationId,
      messages,
      pendingAction,
    });
  }, [profile.user_id, conversationId, messages, pendingAction]);

  React.useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !shouldAutoScrollRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, sending, pendingAction]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 80;
  };

  const handleNewConversation = () => {
    if (sending || !profile) return;
    clearGenieState(profile.user_id);
    setConversationId(null);
    setMessages([]);
    setPendingAction(null);
    setErrorBanner(null);
    shouldAutoScrollRef.current = true;
    notify("Started a fresh Genie conversation.", "success");
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending || !profile) return;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setErrorBanner(`Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    setErrorBanner(null);
    setSending(true);
    shouldAutoScrollRef.current = true;

    const userMsg: GenieChatMessage = {
      id: makeId(),
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (rawText === input) {
      setInput("");
    }

    try {
      const res = await apiClient.chatWithAgent({
        message: trimmed,
        conversation_id: conversationId ?? undefined,
      });

      const assistantMsg: GenieChatMessage = {
        id: makeId(),
        role: "assistant",
        content: res.reply,
        timestamp: new Date().toISOString(),
        toolTrace: sanitizeToolTraces(res.tool_trace),
      };

      setConversationId(res.conversation_id);
      setMessages((prev) => [...prev, assistantMsg]);
      setPendingAction(res.pending_action ?? null);

      // Refresh cart if any cart/order tool executed
      if (
        res.tool_trace.some((t) =>
          ["add_to_cart", "place_order", "preview_order"].includes(t.tool_name)
        )
      ) {
        void refreshCart();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          const msg = "Your session has expired. Please sign in again to continue.";
          setErrorBanner(msg);
          notify(msg, "error");
          await refreshSession();
        } else if (err.status === 503) {
          setErrorBanner(
            "Genie AI service is not configured on the backend (missing GROQ_API_KEY)."
          );
        } else {
          setErrorBanner(err.message || "Could not reach Twiggy Genie. Please try again.");
        }
      } else {
        setErrorBanner(
          "Network error or timeout while contacting Twiggy Genie. Please verify and retry."
        );
      }
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-4">
      {/* Brand & Guardrail Header */}
      <section className="royal-gradient text-[#FFF8E9] rounded-3xl p-5 sm:p-6 gold-border shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl saffron-gradient text-[#19253B] flex items-center justify-center shadow">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[#FFF8E9]">
                Twiggy Genie AI Workspace
              </h1>
              <p className="text-xs text-[#FFF8E9]/75">
                Powered by Groq & authenticated Streamable HTTP MCP tools
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Badge tone="gold" className="bg-[#D6A52A]/20 text-[#FFF8E9] border-[#D6A52A]/45">
              City: {profile.city}
            </Badge>
            <Badge tone="emerald" className="bg-[#247A53]/25 text-[#FFF8E9] border-[#247A53]/60">
              <ShieldCheck className="w-3 h-3" />
              Diet: {profile.diet}
            </Badge>
            <Badge tone="saffron" className="bg-[#FF941F]/20 text-[#FFF8E9] border-[#FF941F]/50">
              Allergens: {profile.allergens.length > 0 ? profile.allergens.join(", ") : "none"}
            </Badge>
            {profile.default_budget != null && (
              <Badge tone="gold" className="bg-white/10 text-[#FFF8E9] border-white/25 font-mono-num">
                Budget: ₹{profile.default_budget}
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-center">
          {conversationId && (
            <span className="text-[11px] font-mono-num px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-[#FFF8E9]/85">
              Conv: {conversationId.slice(0, 8)}
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={sending}
            onClick={handleNewConversation}
            className="bg-white/10 text-[#FFF8E9] border-[#D6A52A]/50 hover:bg-white/20"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Conversation
          </Button>
        </div>
      </section>

      {/* Main Chat Container */}
      <Card className="p-0 overflow-hidden border border-[#D6A52A]/35 flex flex-col">
        <div className="px-4 sm:px-5 py-2.5 bg-[#FFF8E9] border-b border-[#D6A52A]/25 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#19253B]/75">
          <span>
            Transcript is retained locally for this tab; backend conversation state remains authoritative.
          </span>
          <span className="font-semibold text-[#247A53] flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Genie Shield Active
          </span>
        </div>

        {/* Message Transcript */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          role="log"
          aria-live="polite"
          aria-label="Conversation with Twiggy Genie"
          className="h-[420px] sm:h-[480px] overflow-y-auto px-4 sm:px-6 py-5 space-y-4 bg-gradient-to-b from-[#FFFDF7] to-[#FFF8E9]/60"
        >
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-5 py-6">
              <div className="w-14 h-14 rounded-2xl bg-[#19253B] text-[#D6A52A] flex items-center justify-center shadow-md">
                <MessageSquarePlus className="w-7 h-7" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h2 className="font-editorial text-xl font-bold text-[#19253B]">
                  Ask Genie to discover, filter, or order
                </h2>
                <p className="text-xs sm:text-sm text-[#19253B]/75">
                  Every search, menu lookup, cart update, and order preview runs through your
                  authenticated MCP session with server-side safety guardrails.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-2xl">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(prompt)}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium bg-white border border-[#D6A52A]/45 text-[#19253B] hover:bg-[#D6A52A]/15 hover:border-[#D6A52A] transition shadow-xs"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 shadow-xs ${
                      isUser
                        ? "bg-[#19253B] text-[#FFF8E9] rounded-br-sm"
                        : "bg-white border border-[#D6A52A]/35 text-[#19253B] rounded-bl-sm"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-1 text-[11px] opacity-75">
                      <span className="font-semibold">
                        {isUser ? profile.name : "Twiggy Genie"}
                      </span>
                      <span className="font-mono-num">{formatTime(msg.timestamp)}</span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                      {msg.content}
                    </p>
                    {!isUser && msg.toolTrace && msg.toolTrace.length > 0 && (
                      <ToolActivityPanel traces={msg.toolTrace} />
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-start" aria-label="Twiggy Genie is thinking">
              <div className="rounded-2xl rounded-bl-sm bg-white border border-[#D6A52A]/40 px-4 py-3 text-xs text-[#19253B] flex items-center gap-2.5 shadow-xs">
                <Loader2 className="w-4 h-4 animate-spin text-[#FF941F]" />
                <span>Twiggy Genie is thinking and checking MCP tools…</span>
              </div>
            </div>
          )}
        </div>

        {/* Pending Order Approval Card (driven strictly by backend pending_action) */}
        {pendingAction && (
          <div className="px-4 sm:px-6 py-3 bg-[#FFF8E9] border-t border-[#D6A52A]/30">
            <PendingApprovalCard
              pendingAction={pendingAction}
              sending={sending}
              onSendApproval={(phrase) => void sendMessage(phrase)}
            />
          </div>
        )}

        {/* Error Banner */}
        {errorBanner && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 mt-3 rounded-xl bg-[#FDECE9] border border-[#E75D4C]/45 px-4 py-2.5 text-xs text-[#9E2A1C] flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorBanner}</span>
            </span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Quick Suggestions Strip when conversation already started */}
        {messages.length > 0 && !pendingAction && (
          <div className="px-4 sm:px-6 pt-3 flex items-center gap-2 overflow-x-auto">
            {STARTER_PROMPTS.slice(0, 4).map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(prompt)}
                className="shrink-0 px-2.5 py-1 rounded-full text-[11px] bg-[#FFF8E9] border border-[#D6A52A]/35 text-[#19253B]/80 hover:bg-[#D6A52A]/15 transition"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-4 sm:p-5 bg-white border-t border-[#D6A52A]/25 mt-2 space-y-2"
        >
          <div className="flex items-end gap-2.5">
            <div className="flex-1">
              <label htmlFor="genie-message-input" className="sr-only">
                Message Twiggy Genie
              </label>
              <textarea
                id="genie-message-input"
                rows={2}
                maxLength={MAX_MESSAGE_LENGTH}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={sending}
                placeholder="Ask Twiggy Genie for restaurants, menus, cart updates, or order tracking…"
                className="w-full resize-none rounded-xl border border-[#19253B]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#19253B] placeholder:text-[#19253B]/45 focus:outline-none focus:ring-2 focus:ring-[#D6A52A]"
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              disabled={sending || input.trim().length === 0}
              aria-label="Send message"
              className="h-11 px-4"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#19253B]/75">
            <span>Press Enter to send · Shift+Enter for new line</span>
            {input.length > 1500 && (
              <span className="font-mono-num">
                {input.length}/{MAX_MESSAGE_LENGTH}
              </span>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
