import type {
  AgentChatRequest,
  AgentChatResponse,
  Cart,
  DishDiscovery,
  EvalTokenPayload,
  LoginPayload,
  MenuFilters,
  OrderPreviewRequest,
  OrderPreviewResponse,
  OrderRead,
  PlaceOrderRequest,
  ProfileUpdatePayload,
  RestaurantDiscovery,
  RestaurantFilters,
  RestaurantMenuResponse,
  SessionStatusResponse,
  SignupPayload,
  UserProfile,
} from "@/types/api";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function parseErrorPayload(res: Response): Promise<{ message: string; code?: string }> {
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (typeof body.detail === "string") {
      return { message: body.detail };
    }
    if (Array.isArray(body.detail) && body.detail.length > 0) {
      const first = body.detail[0] as { msg?: string };
      return { message: first.msg ?? "Validation error." };
    }
    if (body.detail && typeof body.detail === "object") {
      const d = body.detail as { code?: string; reason?: string; reasons?: string[] };
      if (Array.isArray(d.reasons) && d.reasons.length > 0) {
        return { message: d.reasons.join(" "), code: d.code };
      }
      if (typeof d.reason === "string") {
        return { message: d.reason, code: d.code };
      }
      return { message: JSON.stringify(body.detail), code: d.code };
    }
  } catch {
    // ignore parse failure
  }
  return { message: `Request failed with status ${res.status}.` };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const parsed = await parseErrorPayload(res);
    throw new ApiError(res.status, parsed.message, parsed.code);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

function toQueryString(params: Record<string, unknown>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (entry !== undefined && entry !== null && String(entry).trim() !== "") {
          qs.append(key, String(entry));
        }
      }
    } else {
      qs.set(key, String(value));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export const apiClient = {
  login: (payload: LoginPayload) =>
    requestJson<SessionStatusResponse>("/api/session/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  signup: (payload: SignupPayload) =>
    requestJson<SessionStatusResponse>("/api/session/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createEvalSession: (payload: EvalTokenPayload) =>
    requestJson<SessionStatusResponse>("/api/session/eval", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  logout: () =>
    requestJson<SessionStatusResponse>("/api/session/logout", {
      method: "POST",
    }),

  getProfile: () => requestJson<UserProfile>("/api/proxy/me"),

  updateProfile: (payload: ProfileUpdatePayload) =>
    requestJson<UserProfile>("/api/proxy/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  listRestaurants: (filters: RestaurantFilters = {}) =>
    requestJson<RestaurantDiscovery[]>(
      `/api/proxy/restaurants${toQueryString(filters as Record<string, unknown>)}`
    ),

  getRestaurant: (restaurantId: string) =>
    requestJson<RestaurantDiscovery>(`/api/proxy/restaurants/${encodeURIComponent(restaurantId)}`),

  getRestaurantMenu: (restaurantId: string, filters: MenuFilters = {}) =>
    requestJson<RestaurantMenuResponse>(
      `/api/proxy/restaurants/${encodeURIComponent(restaurantId)}/menu${toQueryString(
        filters as Record<string, unknown>
      )}`
    ),

  getDish: (dishId: string) =>
    requestJson<DishDiscovery>(`/api/proxy/dishes/${encodeURIComponent(dishId)}`),

  getCart: () => requestJson<Cart>("/api/proxy/cart"),

  addCartItem: (dishId: string, quantity = 1) =>
    requestJson<Cart>("/api/proxy/cart/items", {
      method: "POST",
      body: JSON.stringify({ dish_id: dishId, quantity }),
    }),

  updateCartItem: (itemId: string, quantity: number) =>
    requestJson<Cart>(`/api/proxy/cart/items/${encodeURIComponent(itemId)}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    }),

  removeCartItem: (itemId: string) =>
    requestJson<Cart>(`/api/proxy/cart/items/${encodeURIComponent(itemId)}`, {
      method: "DELETE",
    }),

  previewOrder: (payload: OrderPreviewRequest) =>
    requestJson<OrderPreviewResponse>("/api/proxy/orders/preview", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  placeOrder: (payload: PlaceOrderRequest) =>
    requestJson<OrderRead>("/api/proxy/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listOrders: () => requestJson<OrderRead[]>("/api/proxy/orders"),

  getOrder: (orderId: string) =>
    requestJson<OrderRead>(`/api/proxy/orders/${encodeURIComponent(orderId)}`),

  cancelOrder: (orderId: string, reason?: string | null) =>
    requestJson<OrderRead>(`/api/proxy/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason: reason ?? null }),
    }),

  chatWithAgent: (payload: AgentChatRequest) =>
    requestJson<AgentChatResponse>("/api/proxy/agent/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
