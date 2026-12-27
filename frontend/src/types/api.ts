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
