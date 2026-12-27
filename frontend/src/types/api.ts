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
