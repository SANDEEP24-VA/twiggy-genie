import type { PendingActionSummary, ToolTraceEntry } from "@/types/api";

export interface GenieChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolTrace?: ToolTraceEntry[];
}

export interface PersistedGenieState {
  userId: string;
  conversationId: string | null;
  messages: GenieChatMessage[];
  pendingAction: PendingActionSummary | null;
}

const STORAGE_PREFIX = "tg_genie_chat_v1:";

const SENSITIVE_KEYS = new Set([
  "confirmation_id",
  "token",
  "access_token",
  "authorization",
  "api_key",
  "groq_api_key",
  "secret",
  "password",
]);

/**
 * Defense-in-depth redaction for UI rendering & sessionStorage persistence.
 * Never store or render raw bearer tokens, confirmation IDs, or credentials.
 */
export function sanitizeTracePayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeTracePayload(item));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = sanitizeTracePayload(val);
      }
    }
    return out;
  }
  return value;
}

export function sanitizeToolTraces(traces: ToolTraceEntry[] | undefined): ToolTraceEntry[] {
  if (!traces || !Array.isArray(traces)) return [];
  return traces.map((entry) => ({
    tool_name: String(entry.tool_name),
    status: String(entry.status),
    summary: String(entry.summary),
    data: (sanitizeTracePayload(entry.data ?? {}) as Record<string, unknown>) ?? {},
  }));
}

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export function loadGenieState(userId: string): PersistedGenieState | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.sessionStorage.getItem(getStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedGenieState;
    if (parsed.userId !== userId || !Array.isArray(parsed.messages)) {
      return null;
    }
    return {
      userId,
      conversationId: parsed.conversationId ?? null,
      messages: parsed.messages.map((m) => ({
        ...m,
        toolTrace: sanitizeToolTraces(m.toolTrace),
      })),
      pendingAction: parsed.pendingAction ?? null,
    };
  } catch {
    return null;
  }
}

export function saveGenieState(state: PersistedGenieState): void {
  if (typeof window === "undefined" || !state.userId) return;
  try {
    const sanitized: PersistedGenieState = {
      userId: state.userId,
      conversationId: state.conversationId,
      messages: state.messages.map((m) => ({
        ...m,
        toolTrace: sanitizeToolTraces(m.toolTrace),
      })),
      pendingAction: state.pendingAction,
    };
    window.sessionStorage.setItem(getStorageKey(state.userId), JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearGenieState(userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    if (userId) {
      window.sessionStorage.removeItem(getStorageKey(userId));
      return;
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}
