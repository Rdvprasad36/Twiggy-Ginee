import { getSql } from "@/lib/db";
import { sha256Hex } from "@/lib/crypto";
import {
  checkCartTotalGuardrails,
  checkDishGuardrails,
  mergeEffectiveRestrictions,
  normalizeAllergens,
  tightenBudget,
  tightenDiet,
} from "./guardrails";
import { evaluateRestaurantOpen } from "./hours";
import {
  MAX_ITEM_QUANTITY,
  type CartRestrictions,
  type Diet,
  type DishRow,
  type GuardrailFailure,
  type UserProfile,
} from "./types";

export interface CartItemView {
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

export interface CartView {
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_city: string | null;
  restaurant_open_now: boolean | null;
  restaurant_open_hours: string | null;
  restaurant_next_open: string | null;
  items: CartItemView[];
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

interface DbCartRow {
  user_id: string;
  restaurant_id: string | null;
  diet_override: Exclude<Diet, "nonveg"> | null;
  extra_allergens: string[];
  budget_limit: number | null;
}

interface DbCartItemJoin {
  dish_id: string;
  quantity: number;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  restaurant_id: string;
}

export function computeCartHash(
  restaurantId: string | null,
  items: { dish_id: string; quantity: number; unit_price: number }[]
): string {
  const sorted = [...items]
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id))
    .map((i) => `${i.dish_id}:${i.quantity}@${i.unit_price}`);
  return sha256Hex(`${restaurantId ?? "NONE"}|${sorted.join(",")}`);
}

export async function getCart(user: UserProfile, now: Date = new Date()): Promise<CartView> {
  const sql = getSql();
  const cartRows = (await sql`
    SELECT user_id, restaurant_id, diet_override, extra_allergens, budget_limit
    FROM carts
    WHERE user_id = ${user.id}::uuid
    LIMIT 1
  `) as DbCartRow[];

  const cartRow = cartRows[0];
  const restrictions: CartRestrictions = {
    diet_override: cartRow?.diet_override ?? null,
    extra_allergens: cartRow?.extra_allergens ?? [],
    budget_limit: cartRow?.budget_limit ?? null,
  };
  const effective = mergeEffectiveRestrictions(user.diet, user.allergens, restrictions);

  if (!cartRow || !cartRow.restaurant_id) {
    return {
      restaurant_id: null,
      restaurant_name: null,
      restaurant_city: null,
      restaurant_open_now: null,
      restaurant_open_hours: null,
      restaurant_next_open: null,
      items: [],
      item_count: 0,
      total: 0,
      restrictions: {
        diet: effective.diet,
        allergens: effective.allergens,
        budget_limit: effective.budgetLimit,
      },
      warnings: [],
      requires_high_value_ack: false,
      cart_hash: computeCartHash(null, []),
    };
  }

  const restRows = (await sql`
    SELECT id, name, city, open_hours, is_open
    FROM restaurants
    WHERE id = ${cartRow.restaurant_id}
    LIMIT 1
  `) as { id: string; name: string; city: string; open_hours: string; is_open: boolean }[];

  const rest = restRows[0];
  const openStatus = rest ? evaluateRestaurantOpen(rest.is_open, rest.open_hours, now) : null;

  const itemRows = (await sql`
    SELECT ci.dish_id, ci.quantity, d.name, d.veg_type, d.jain_friendly, d.spice_level,
           d.allergens, d.price, d.prep_minutes, d.restaurant_id
    FROM cart_items ci
    JOIN dishes d ON d.id = ci.dish_id
    WHERE ci.user_id = ${user.id}::uuid
    ORDER BY d.id ASC
  `) as DbCartItemJoin[];

  const items: CartItemView[] = itemRows.map((row) => ({
    dish_id: row.dish_id,
    name: row.name,
    veg_type: row.veg_type,
    jain_friendly: row.jain_friendly,
    spice_level: Number(row.spice_level),
    allergens: row.allergens ?? [],
    unit_price: Number(row.price),
    quantity: Number(row.quantity),
    line_total: Number(row.price) * Number(row.quantity),
    prep_minutes: Number(row.prep_minutes),
  }));

  const total = items.reduce((sum, i) => sum + i.line_total, 0);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const totalChecks = checkCartTotalGuardrails(total, {
    requestBudgetLimit: effective.budgetLimit,
    profileBudget: user.budget,
  });
  const warnings = [...totalChecks.warnings];
  if (totalChecks.error) warnings.unshift(totalChecks.error.message);

  return {
    restaurant_id: rest?.id ?? cartRow.restaurant_id,
    restaurant_name: rest?.name ?? null,
    restaurant_city: rest?.city ?? null,
    restaurant_open_now: openStatus?.openNow ?? null,
    restaurant_open_hours: rest?.open_hours ?? null,
    restaurant_next_open: openStatus?.nextOpen ?? null,
    items,
    item_count: itemCount,
    total,
    restrictions: {
      diet: effective.diet,
      allergens: effective.allergens,
      budget_limit: effective.budgetLimit,
    },
    warnings,
    requires_high_value_ack: totalChecks.requiresHighValueAck,
    cart_hash: computeCartHash(cartRow.restaurant_id, items),
  };
}

export interface AddToCartResult {
  ok: boolean;
  error?: GuardrailFailure;
  cart?: CartView;
}

/**
 * Sets a dish's absolute quantity in the user's cart (0 removes, max 20).
 * Enforces:
 * - Diet and allergen guardrails BEFORE mutating
 * - Closed restaurant check
 * - One restaurant per cart (unless replace_cart: true)
 * - Tightening-only chat overrides (diet, allergens, budget)
 * - Invalidates any existing unused confirmations for the user
 */
export async function setCartItem(
  user: UserProfile,
  input: {
    dish_id: string;
    quantity: number;
    replace_cart?: boolean;
    diet?: Diet;
    allergens?: string[];
    budget?: number;
  },
  now: Date = new Date()
): Promise<AddToCartResult> {
  const qty = Math.floor(input.quantity);
  if (!Number.isFinite(qty) || qty < 0 || qty > MAX_ITEM_QUANTITY) {
    return {
      ok: false,
      error: {
        code: "INVALID_QUANTITY",
        message: `Quantity must be an integer between 0 and ${MAX_ITEM_QUANTITY}.`,
      },
    };
  }

  const sql = getSql();
  const dishRows = (await sql`
    SELECT d.id, d.restaurant_id, d.name, d.veg_type, d.jain_friendly, d.spice_level,
           d.allergens, d.price, d.prep_minutes, d.rating,
           r.name AS restaurant_name, r.open_hours, r.is_open
    FROM dishes d
    JOIN restaurants r ON r.id = d.restaurant_id
    WHERE d.id = ${input.dish_id.trim()}
    LIMIT 1
  `) as (DishRow & { restaurant_name: string; open_hours: string; is_open: boolean })[];

  const dish = dishRows[0];
  if (!dish) {
    return {
      ok: false,
      error: {
        code: "INVALID_QUANTITY",
        message: `Dish ${input.dish_id} was not found.`,
      },
    };
  }

  // Load or initialize cart row
  const cartRows = (await sql`
    SELECT user_id, restaurant_id, diet_override, extra_allergens, budget_limit
    FROM carts
    WHERE user_id = ${user.id}::uuid
    LIMIT 1
  `) as DbCartRow[];

  const currentCart = cartRows[0];
  const currentRestrictions: CartRestrictions = {
    diet_override: currentCart?.diet_override ?? null,
    extra_allergens: currentCart?.extra_allergens ?? [],
    budget_limit: currentCart?.budget_limit ?? null,
  };

  // Compute tightened restrictions
  const nextDiet = tightenDiet(
    tightenDiet(user.diet, currentRestrictions.diet_override),
    input.diet
  );
  const nextDietOverride: Exclude<Diet, "nonveg"> | null =
    nextDiet === "nonveg" ? null : nextDiet;
  const nextExtraAllergens = normalizeAllergens([
    ...currentRestrictions.extra_allergens,
    ...(input.allergens ?? []),
  ]);
  const nextBudgetLimit = tightenBudget(currentRestrictions.budget_limit, input.budget);
  const effectiveAllergens = normalizeAllergens([...user.allergens, ...nextExtraAllergens]);

  // Removal path (qty === 0)
  if (qty === 0) {
    await sql`DELETE FROM cart_items WHERE user_id = ${user.id}::uuid AND dish_id = ${dish.id}`;
    const remaining = (await sql`
      SELECT count(*)::int AS count FROM cart_items WHERE user_id = ${user.id}::uuid
    `) as { count: number }[];
    if ((remaining[0]?.count ?? 0) === 0) {
      await sql`
        UPDATE carts SET restaurant_id = null, updated_at = now()
        WHERE user_id = ${user.id}::uuid
      `;
    }
    // Any cart change voids confirmations
    await sql`
      UPDATE confirmations SET used_at = now()
      WHERE user_id = ${user.id}::uuid AND used_at IS NULL
    `;
    return { ok: true, cart: await getCart(user, now) };
  }

  // Open hours check
  const openStatus = evaluateRestaurantOpen(dish.is_open, dish.open_hours, now);
  if (!openStatus.openNow) {
    return {
      ok: false,
      error: {
        code: "RESTAURANT_CLOSED",
        dish_id: dish.id,
        dish_name: dish.name,
        message: `${dish.restaurant_name}: ${openStatus.reason ?? "Currently closed."}`,
      },
    };
  }

  // Guardrail check (diet + allergens) — runs BEFORE mutating cart
  const violation = checkDishGuardrails(dish, nextDiet, effectiveAllergens);
  if (violation) {
    return { ok: false, error: violation };
  }

  // Single restaurant per cart check
  if (
    currentCart?.restaurant_id &&
    currentCart.restaurant_id !== dish.restaurant_id &&
    !input.replace_cart
  ) {
    return {
      ok: false,
      error: {
        code: "DIFFERENT_RESTAURANT",
        dish_id: dish.id,
        dish_name: dish.name,
        message: `Your cart already has items from restaurant ${currentCart.restaurant_id}. Pass replace_cart: true to switch to ${dish.restaurant_name} (${dish.restaurant_id}).`,
      },
    };
  }

  // Upsert cart header with tightened restrictions
  await sql`
    INSERT INTO carts (user_id, restaurant_id, diet_override, extra_allergens, budget_limit, updated_at)
    VALUES (
      ${user.id}::uuid,
      ${dish.restaurant_id},
      ${nextDietOverride},
      ${nextExtraAllergens},
      ${nextBudgetLimit},
      now()
    )
    ON CONFLICT (user_id) DO UPDATE SET
      restaurant_id = ${dish.restaurant_id},
      diet_override = ${nextDietOverride},
      extra_allergens = ${nextExtraAllergens},
      budget_limit = ${nextBudgetLimit},
      updated_at = now()
  `;

  if (currentCart?.restaurant_id && currentCart.restaurant_id !== dish.restaurant_id && input.replace_cart) {
    await sql`DELETE FROM cart_items WHERE user_id = ${user.id}::uuid`;
  }

  await sql`
    INSERT INTO cart_items (user_id, dish_id, quantity)
    VALUES (${user.id}::uuid, ${dish.id}, ${qty})
    ON CONFLICT (user_id, dish_id) DO UPDATE SET quantity = ${qty}
  `;

  // Any cart change voids unused confirmations
  await sql`
    UPDATE confirmations SET used_at = now()
    WHERE user_id = ${user.id}::uuid AND used_at IS NULL
  `;

  return { ok: true, cart: await getCart(user, now) };
}
