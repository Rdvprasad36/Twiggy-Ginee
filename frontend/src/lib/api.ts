export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";

export const ALLERGENS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;

export const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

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
}

export interface CartItem {
  dish_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
  prep_minutes: number;
}

export interface Cart {
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_city: string | null;
  restaurant_open_now: boolean | null;
  restaurant_open_hours: string | null;
  restaurant_next_open: string | null;
  items: CartItem[];
  item_count: number;
  total: number;
  restrictions: {
    diet: Diet;
    allergens: string[];
    budget_limit: number | null;
  };
  warnings: string[];
  requires_high_value_ack: boolean;
  cart_hash: string;
}

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderRecord {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  total: number;
  address: string | null;
  status: OrderStatus;
  placed_at: string;
  accepted_at: string;
  preparing_at: string;
  out_for_delivery_at: string;
  delivered_at: string;
  cancelled_at: string | null;
  items: {
    dish_id: string;
    name: string;
    price: number;
    quantity: number;
    line_total: number;
  }[];
  can_cancel: boolean;
}

export interface ApiErrorShape {
  error?: { code?: string; message?: string };
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & ApiErrorShape;
  if (!res.ok) {
    const err = new Error(data.error?.message || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data.error?.code;
    throw err;
  }
  return data;
}

export const api = {
  signup: (body: {
    email: string;
    password: string;
    city: string;
    address?: string;
    diet: Diet;
    allergens: string[];
    budget?: number | null;
  }) => apiFetch<{ user: UserProfile }>("/api/auth/signup", { method: "POST", body: JSON.stringify(body) }),

  login: (body: { email: string; password: string }) =>
    apiFetch<{ user: UserProfile }>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),

  logout: () => apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  getProfile: () => apiFetch<{ profile: UserProfile }>("/api/v1/profile"),

  updateProfile: (body: Partial<Omit<UserProfile, "id" | "email">>) =>
    apiFetch<{ profile: UserProfile }>("/api/v1/profile", { method: "PUT", body: JSON.stringify(body) }),

  createToken: () =>
    apiFetch<{ token: string; expires_at: string; note: string }>("/api/v1/tokens", { method: "POST" }),

  getCart: () => apiFetch<{ cart: Cart }>("/api/v1/cart"),

  setCartItem: (body: { dish_id: string; quantity: number; replace_cart?: boolean }) =>
    apiFetch<{ cart: Cart }>("/api/v1/cart/items", { method: "PUT", body: JSON.stringify(body) }),

  previewOrder: () =>
    apiFetch<{
      confirmation_id: string;
      expires_at: string;
      cart: Cart;
      warnings: string[];
      requires_high_value_ack: boolean;
    }>("/api/v1/orders/preview", { method: "POST" }),

  placeOrder: (body: { confirmation_id: string; high_value_confirmed?: boolean }) =>
    apiFetch<{ order: OrderRecord; reused: boolean }>("/api/v1/orders", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  listOrders: () => apiFetch<{ orders: OrderRecord[] }>("/api/v1/orders"),

  getOrder: (id: string) => apiFetch<{ order: OrderRecord }>(`/api/v1/orders/${id}`),

  cancelOrder: (id: string) =>
    apiFetch<{ order: OrderRecord }>(`/api/v1/orders/${id}/cancel`, { method: "POST" }),

  getPreferences: () =>
    apiFetch<{
      total_orders: number;
      usuals: {
        restaurant_id: string;
        restaurant_name: string;
        dish_id: string;
        dish_name: string;
        times_ordered: number;
        last_price: number;
      }[];
    }>("/api/v1/preferences"),
};
