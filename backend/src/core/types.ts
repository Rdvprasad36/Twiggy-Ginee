export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const ALLERGENS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const VEG_TYPES = ["veg", "egg", "nonveg"] as const;
export type VegType = (typeof VEG_TYPES)[number];

export const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;
export type City = (typeof CITIES)[number];

export const HIGH_VALUE_THRESHOLD_INR = 2000;
export const MAX_ITEM_QUANTITY = 20;

export interface UserProfile {
  id: string;
  email: string | null;
  city: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  diet: Diet;
  allergens: string[];
  budget: number | null;
  isEval: boolean;
}

export interface RestaurantPublic {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  lat: number;
  lng: number;
  rating: number | null;
  open_hours: string;
  is_open: boolean;
  open_now: boolean;
  next_open?: string | null;
  price_band: number | null;
  eta_minutes?: number | null;
}

export interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number | null;
}

export interface CartRestrictions {
  diet_override: Exclude<Diet, "nonveg"> | null;
  extra_allergens: string[];
  budget_limit: number | null;
}

export interface GuardrailFailure {
  code:
    | "DIET_VIOLATION"
    | "ALLERGEN_VIOLATION"
    | "RESTAURANT_CLOSED"
    | "BUDGET_EXCEEDED"
    | "HIGH_VALUE_CONFIRM_REQUIRED"
    | "DIFFERENT_RESTAURANT"
    | "INVALID_QUANTITY";
  message: string;
  dish_id?: string;
  dish_name?: string;
  conflicts?: string[];
}
