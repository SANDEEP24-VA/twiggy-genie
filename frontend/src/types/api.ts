/** Exact TypeScript contracts mirroring FastAPI M1-M5 schemas. */

export const DIET_OPTIONS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type DietType = (typeof DIET_OPTIONS)[number];

export const CITY_OPTIONS = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;
export type CityType = (typeof CITY_OPTIONS)[number];

export const KNOWN_ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
] as const;

export const CUISINE_OPTIONS = [
  "South Indian",
  "North Indian",
  "Chinese",
  "Biryani",
  "Street Food",
  "Healthy",
  "Desserts",
  "Seafood",
] as const;

export type VegType = "veg" | "egg" | "nonveg";

export interface RestaurantDiscovery {
  id: string;
  name: string;
  city: CityType;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  currently_available: boolean;
  estimated_travel_minutes: number | null;
  data_trust_note: string;
}

export interface DishDiscovery {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  estimated_travel_minutes: number | null;
  estimated_eta_minutes: number | null;
  is_compatible: boolean | null;
  compatibility_reasons: string[];
}

export interface RestaurantMenuResponse {
  restaurant: RestaurantDiscovery;
  dishes: DishDiscovery[];
  cross_contact_disclaimer: string;
}

export interface RestaurantFilters {
  city?: CityType | "";
  cuisine?: string;
  min_rating?: number;
  price_band?: number;
  available_only?: boolean;
  max_travel_eta?: number;
}

export interface MenuFilters {
  max_price?: number;
  diet?: DietType | "";
  jain_friendly?: boolean;
  max_spice?: number;
  exclude_allergen?: string[];
  max_eta?: number;
}

export interface CartRestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  is_open: boolean;
  open_hours: string;
}

export interface CartItem {
  id: string;
  dish_id: string;
  dish_name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface Cart {
  cart_id: string;
  version: number;
  restaurant: CartRestaurantSummary | null;
  items: CartItem[];
  subtotal: number;
  total: number;
  pricing_note: string;
}

export const ORDER_LIFECYCLE = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export type OrderStatus = (typeof ORDER_LIFECYCLE)[number] | "CANCELLED";

export const CANCELLABLE_ORDER_STATUSES = new Set<OrderStatus>([
  "PLACED",
  "ACCEPTED",
]);

export interface OrderPreviewRequest {
  delivery_address?: string | null;
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  max_budget?: number | null;
}

export interface OrderPreviewItem {
  dish_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface OrderPreviewResponse {
  confirmation_id: string;
  restaurant_id: string;
  cart_version: number;
  items: OrderPreviewItem[];
  final_amount: number;
  eta_minutes: number;
  delivery_address: string | null;
  requires_high_value_confirm: boolean;
  expires_at: string;
}

export interface PlaceOrderRequest {
  confirmation_id: string;
  recipient_name?: string | null;
  delivery_address?: string | null;
  max_budget?: number | null;
  high_value_confirmed: boolean;
}

export interface OrderItemRead {
  id: string;
  dish_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface OrderEventRead {
  id: string;
  status: string;
  note: string | null;
  created_at: string;
}

export interface OrderRead {
  id: string;
  restaurant_id: string;
  confirmation_id: string;
  status: OrderStatus;
  total_price: number;
  eta_minutes: number;
  delivery_address: string | null;
  recipient_name: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItemRead[];
  events: OrderEventRead[];
}

export interface UserProfile {
  user_id: string;
  email: string | null;
  is_eval: boolean;
  name: string;
  delivery_address: string | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  diet: DietType;
  allergens: string[];
  city: CityType;
  default_budget: number | null;
}

export interface ProfileUpdatePayload {
  name?: string;
  delivery_address?: string | null;
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  diet?: DietType;
  allergens?: string[];
  city?: CityType;
  default_budget?: number | null;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface SignupPayload {
  email: string;
  password: string;
  name: string;
  city: CityType;
  diet: DietType;
  allergens: string[];
  delivery_address?: string | null;
  default_budget?: number | null;
}

export interface EvalTokenPayload {
  diet: DietType;
  allergens: string[];
  city: CityType;
  budget: number;
}

export interface SessionStatusResponse {
  authenticated: boolean;
  is_eval?: boolean;
  expires_at?: string;
}

export const MCP_TOOL_NAMES = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export interface AgentChatRequest {
  message: string;
  conversation_id?: string | null;
}

export interface ToolTraceEntry {
  tool_name: string;
  status: "ok" | "error" | "blocked" | string;
  summary: string;
  data: Record<string, unknown>;
}

export interface PendingActionSummary {
  type: string;
  stage: "awaiting_confirm" | "awaiting_high_value_confirm" | string;
  restaurant_id?: string | null;
  cart_version?: number | null;
  final_amount?: number | null;
  eta_minutes?: number | null;
  requires_high_value_confirm: boolean;
}

export interface AgentChatResponse {
  conversation_id: string;
  reply: string;
  tool_trace: ToolTraceEntry[];
  pending_action: PendingActionSummary | null;
}
