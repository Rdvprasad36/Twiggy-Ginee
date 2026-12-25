import { getSql } from "@/lib/db";
import { computeEtaMinutes } from "./eta";
import { isDishSafe, normalizeAllergens, tightenDiet } from "./guardrails";
import { evaluateRestaurantOpen } from "./hours";
import type { Diet, DishRow, RestaurantPublic, UserProfile } from "./types";

interface DbRestaurantRow {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  lat: number;
  lng: number;
  rating: string | number | null;
  open_hours: string;
  is_open: boolean;
  price_band: number | null;
}

interface DbDishRow {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: string | number | null;
}

function mapDish(row: DbDishRow): DishRow {
  return {
    id: row.id,
    restaurant_id: row.restaurant_id,
    name: row.name,
    veg_type: row.veg_type,
    jain_friendly: row.jain_friendly,
    spice_level: Number(row.spice_level),
    allergens: row.allergens ?? [],
    price: Number(row.price),
    prep_minutes: Number(row.prep_minutes),
    rating: row.rating != null ? Number(row.rating) : null,
  };
}

/**
 * Resolve user coordinates. Eval users or users without address fall back to
 * the average restaurant location of their city.
 */
export async function resolveUserLocation(
  user: Pick<UserProfile, "city" | "lat" | "lng">,
  overrideCity?: string
): Promise<{ lat: number; lng: number; city: string; usedCityCenter: boolean }> {
  const city = (overrideCity || user.city).trim();
  if (!overrideCity && user.lat != null && user.lng != null) {
    return { lat: user.lat, lng: user.lng, city, usedCityCenter: false };
  }
  const sql = getSql();
  const rows = (await sql`
    SELECT avg(lat)::double precision AS lat, avg(lng)::double precision AS lng
    FROM restaurants
    WHERE lower(city) = lower(${city})
  `) as { lat: number | null; lng: number | null }[];

  if (rows[0]?.lat != null && rows[0]?.lng != null) {
    return { lat: rows[0].lat, lng: rows[0].lng, city, usedCityCenter: true };
  }
  return { lat: 12.9716, lng: 77.5946, city, usedCityCenter: true };
}

export interface SearchRestaurantsParams {
  query?: string;
  city?: string;
  cuisine?: string;
  diet?: Diet;
  allergens?: string[];
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  min_spice?: number;
  max_spice?: number;
  open_only?: boolean;
  limit?: number;
}

export interface SearchRestaurantResult extends RestaurantPublic {
  sample_dishes: (DishRow & { eta_minutes: number })[];
  matching_dish_count: number;
}

/**
 * Search restaurants and return at most 8 restaurants with up to 3 safe dishes each.
 * IMPORTANT: Never selects or returns `restaurants.description`.
 */
export async function searchRestaurants(
  user: UserProfile,
  params: SearchRestaurantsParams = {},
  now: Date = new Date()
): Promise<{
  city: string;
  effective_diet: Diet;
  blocked_allergens: string[];
  total_matches: number;
  restaurants: SearchRestaurantResult[];
}> {
  const loc = await resolveUserLocation(user, params.city);
  const effectiveDiet = tightenDiet(user.diet, params.diet);
  const blockedAllergens = normalizeAllergens([
    ...user.allergens,
    ...(params.allergens ?? []),
  ]);
  const maxResults = Math.min(Math.max(1, params.limit ?? 8), 8);

  const sql = getSql();
  // Explicitly enumerate columns — NEVER select `description`.
  const restRows = (await sql`
    SELECT id, name, city, cuisine, lat, lng, rating, open_hours, is_open, price_band
    FROM restaurants
    WHERE lower(city) = lower(${loc.city})
    ORDER BY rating DESC NULLS LAST, id ASC
  `) as DbRestaurantRow[];

  const q = params.query?.trim().toLowerCase() ?? "";
  const cuisineFilter = params.cuisine?.trim().toLowerCase() ?? "";

  const candidateRests = restRows.filter((r) => {
    if (cuisineFilter && !r.cuisine.toLowerCase().includes(cuisineFilter)) {
      return false;
    }
    if (params.min_rating != null && (r.rating == null || Number(r.rating) < params.min_rating)) {
      return false;
    }
    const status = evaluateRestaurantOpen(r.is_open, r.open_hours, now);
    if (params.open_only && !status.openNow) {
      return false;
    }
    return true;
  });

  if (candidateRests.length === 0) {
    return {
      city: loc.city,
      effective_diet: effectiveDiet,
      blocked_allergens: blockedAllergens,
      total_matches: 0,
      restaurants: [],
    };
  }

  const restIds = candidateRests.map((r) => r.id);
  const dishRows = (await sql`
    SELECT id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating
    FROM dishes
    WHERE restaurant_id = ANY(${restIds})
    ORDER BY rating DESC NULLS LAST, price ASC, id ASC
  `) as DbDishRow[];

  const dishesByRest = new Map<string, DishRow[]>();
  for (const row of dishRows) {
    const dish = mapDish(row);
    const list = dishesByRest.get(dish.restaurant_id);
    if (list) list.push(dish);
    else dishesByRest.set(dish.restaurant_id, [dish]);
  }

  const scored: SearchRestaurantResult[] = [];
  for (const r of candidateRests) {
    const status = evaluateRestaurantOpen(r.is_open, r.open_hours, now);
    const allDishes = dishesByRest.get(r.id) ?? [];

    const restTextMatch =
      !q ||
      r.name.toLowerCase().includes(q) ||
      r.cuisine.toLowerCase().includes(q);

    const safeDishes = allDishes
      .filter((d) => isDishSafe(d, effectiveDiet, blockedAllergens))
      .filter((d) => (params.max_price != null ? d.price <= params.max_price : true))
      .filter((d) => (params.min_spice != null ? d.spice_level >= params.min_spice : true))
      .filter((d) => (params.max_spice != null ? d.spice_level <= params.max_spice : true))
      .map((d) => ({
        ...d,
        eta_minutes: computeEtaMinutes(d.prep_minutes, loc.lat, loc.lng, r.lat, r.lng),
      }))
      .filter((d) =>
        params.max_eta_minutes != null ? d.eta_minutes <= params.max_eta_minutes : true
      );

    const matchingDishes = q
      ? restTextMatch
        ? safeDishes
        : safeDishes.filter((d) => d.name.toLowerCase().includes(q))
      : safeDishes;

    if (q && !restTextMatch && matchingDishes.length === 0) {
      continue;
    }
    if (
      (params.max_price != null ||
        params.max_eta_minutes != null ||
        params.min_spice != null ||
        params.max_spice != null) &&
      matchingDishes.length === 0
    ) {
      continue;
    }
    if (matchingDishes.length === 0 && !restTextMatch) {
      continue;
    }

    const bestEta =
      matchingDishes.length > 0
        ? Math.min(...matchingDishes.map((d) => d.eta_minutes))
        : computeEtaMinutes(20, loc.lat, loc.lng, r.lat, r.lng);

    scored.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating != null ? Number(r.rating) : null,
      open_hours: r.open_hours,
      is_open: r.is_open,
      open_now: status.openNow,
      next_open: status.nextOpen,
      price_band: r.price_band != null ? Number(r.price_band) : null,
      eta_minutes: bestEta,
      matching_dish_count: matchingDishes.length,
      sample_dishes: matchingDishes.slice(0, 3),
    });
  }

  // Prefer open restaurants, then higher rating, then faster ETA.
  scored.sort((a, b) => {
    if (a.open_now !== b.open_now) return a.open_now ? -1 : 1;
    const ra = a.rating ?? 0;
    const rb = b.rating ?? 0;
    if (rb !== ra) return rb - ra;
    return (a.eta_minutes ?? 999) - (b.eta_minutes ?? 999);
  });

  return {
    city: loc.city,
    effective_diet: effectiveDiet,
    blocked_allergens: blockedAllergens,
    total_matches: scored.length,
    restaurants: scored.slice(0, maxResults),
  };
}

/**
 * Paginated restaurant menu (15 per page max).
 * Never selects or returns `restaurants.description`.
 */
export async function getRestaurantMenu(
  user: UserProfile,
  restaurantId: string,
  options: {
    page?: number;
    pageSize?: number;
    diet?: Diet;
    allergens?: string[];
    includeUnsafe?: boolean;
  } = {},
  now: Date = new Date()
): Promise<{
  restaurant: RestaurantPublic;
  page: number;
  page_size: number;
  total_items: number;
  total_pages: number;
  items: (DishRow & { eta_minutes: number; safe: boolean; blocked_reason?: string })[];
} | null> {
  const sql = getSql();
  const restRows = (await sql`
    SELECT id, name, city, cuisine, lat, lng, rating, open_hours, is_open, price_band
    FROM restaurants
    WHERE id = ${restaurantId.trim()}
    LIMIT 1
  `) as DbRestaurantRow[];

  const r = restRows[0];
  if (!r) return null;

  const loc = await resolveUserLocation(user, user.city);
  const status = evaluateRestaurantOpen(r.is_open, r.open_hours, now);
  const effectiveDiet = tightenDiet(user.diet, options.diet);
  const blockedAllergens = normalizeAllergens([
    ...user.allergens,
    ...(options.allergens ?? []),
  ]);

  const dishRows = (await sql`
    SELECT id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating
    FROM dishes
    WHERE restaurant_id = ${r.id}
    ORDER BY id ASC
  `) as DbDishRow[];

  const mapped = dishRows.map((row) => {
    const d = mapDish(row);
    const safe = isDishSafe(d, effectiveDiet, blockedAllergens);
    return {
      ...d,
      eta_minutes: computeEtaMinutes(d.prep_minutes, loc.lat, loc.lng, r.lat, r.lng),
      safe,
    };
  });

  const filtered = options.includeUnsafe ? mapped : mapped.filter((d) => d.safe);
  const pageSize = Math.min(Math.max(1, options.pageSize ?? 15), 15);
  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const page = Math.min(Math.max(1, options.page ?? 1), totalPages);
  const start = (page - 1) * pageSize;

  return {
    restaurant: {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating != null ? Number(r.rating) : null,
      open_hours: r.open_hours,
      is_open: r.is_open,
      open_now: status.openNow,
      next_open: status.nextOpen,
      price_band: r.price_band != null ? Number(r.price_band) : null,
    },
    page,
    page_size: pageSize,
    total_items: totalItems,
    total_pages: totalPages,
    items: filtered.slice(start, start + pageSize),
  };
}
