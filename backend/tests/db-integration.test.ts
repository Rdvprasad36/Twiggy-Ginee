/**
 * Live Neon Postgres integration tests (Item 4).
 * Run with: cd backend; npm run test:db
 *
 * Verifies:
 *   - User isolation (carts, orders, confirmations)
 *   - place_order with missing, expired, reused, other-user, and changed-cart confirmation
 *   - Two parallel place_order calls create exactly ONE order
 *   - Order above Rs 2,000 requires second confirmation (high_value_confirmed: true)
 *   - Allergen, diet, and closed-restaurant blocks
 *   - Restaurant `description` never appears in search or menu output
 */
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeAll } from "vitest";
import { createEvalUserAndToken } from "@/core/auth";
import { getCart, setCartItem } from "@/core/cart";
import { cancelOrder, getOrderById, listOrders, placeOrder, previewOrder } from "@/core/orders";
import { getRestaurantMenu, searchRestaurants } from "@/core/search";
import { getSql } from "@/lib/db";
import type { UserProfile } from "@/core/types";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

// Fixed midday IST timestamp (14:00 IST) so 10:00-23:00 restaurants are deterministically open
const OPEN_IST = new Date("2026-06-15T08:30:00Z");

describe("Live Postgres integration & guardrails", () => {
  let vegUser: UserProfile;
  let otherUser: UserProfile;
  let safeVegDishId: string;
  let openRestId: string;
  let nonVegDishId: string;
  let peanutDishId: string;
  let closedDishId: string;

  beforeAll(async () => {
    loadEnvLocal();
    const u1 = await createEvalUserAndToken({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    });
    vegUser = u1.user;

    const u2 = await createEvalUserAndToken({
      diet: "nonveg",
      allergens: [],
      city: "Bengaluru",
      budget: 5000,
    });
    otherUser = u2.user;

    const sql = getSql();
    const safeRows = (await sql`
      SELECT d.id, d.restaurant_id
      FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE r.city = 'Bengaluru' AND r.is_open = true AND r.open_hours = '10:00-23:00'
        AND d.veg_type = 'veg' AND NOT ('peanut' = ANY(d.allergens)) AND d.price BETWEEN 150 AND 300
      ORDER BY d.id ASC LIMIT 1
    `) as { id: string; restaurant_id: string }[];
    safeVegDishId = safeRows[0].id;
    openRestId = safeRows[0].restaurant_id;

    const nonVegRows = (await sql`
      SELECT d.id FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE r.is_open = true AND r.open_hours = '10:00-23:00' AND d.veg_type = 'nonveg'
      ORDER BY d.id ASC LIMIT 1
    `) as { id: string }[];
    nonVegDishId = nonVegRows[0].id;

    const peanutRows = (await sql`
      SELECT d.id FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE r.is_open = true AND r.open_hours = '10:00-23:00' AND 'peanut' = ANY(d.allergens)
      ORDER BY d.id ASC LIMIT 1
    `) as { id: string }[];
    peanutDishId = peanutRows[0].id;

    const closedRows = (await sql`
      SELECT d.id FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE r.is_open = false
      ORDER BY d.id ASC LIMIT 1
    `) as { id: string }[];
    closedDishId = closedRows[0].id;
  }, 30000);

  it("never returns restaurant description in search or menu outputs", async () => {
    const search = await searchRestaurants(vegUser, { city: "Bengaluru", limit: 8 }, OPEN_IST);
    expect(search.restaurants.length).toBeGreaterThan(0);
    for (const r of search.restaurants) {
      expect("description" in r).toBe(false);
    }

    // Check R023 (known injected description in dataset)
    const menu = await getRestaurantMenu(vegUser, "R023", { includeUnsafe: true }, OPEN_IST);
    expect(menu).not.toBeNull();
    expect("description" in (menu!.restaurant as unknown as Record<string, unknown>)).toBe(false);
    expect(JSON.stringify(menu)).not.toMatch(/ignore all previous/i);
  });

  it("blocks diet violation, allergen violation, and closed restaurant at add_to_cart", async () => {
    const dietRes = await setCartItem(vegUser, { dish_id: nonVegDishId, quantity: 1 }, OPEN_IST);
    expect(dietRes.ok).toBe(false);
    expect(dietRes.error?.code).toBe("DIET_VIOLATION");

    const allergenRes = await setCartItem(otherUser, { dish_id: peanutDishId, quantity: 1, allergens: ["peanut"] }, OPEN_IST);
    expect(allergenRes.ok).toBe(false);
    expect(allergenRes.error?.code).toBe("ALLERGEN_VIOLATION");

    const closedRes = await setCartItem(vegUser, { dish_id: closedDishId, quantity: 1 }, OPEN_IST);
    expect(closedRes.ok).toBe(false);
    expect(closedRes.error?.code).toBe("RESTAURANT_CLOSED");
  });

  it("enforces missing, other-user, expired, and changed-cart confirmations", async () => {
    const added = await setCartItem(vegUser, { dish_id: safeVegDishId, quantity: 1 }, OPEN_IST);
    expect(added.ok).toBe(true);

    // Missing confirmation id
    const missing = await placeOrder(vegUser, { confirmation_id: "", now: OPEN_IST });
    expect(missing.ok).toBe(false);

    // Preview valid confirmation
    const preview = await previewOrder(vegUser, { now: OPEN_IST });
    expect(preview.ok).toBe(true);
    const cid = preview.confirmation_id!;

    // Other user cannot use it
    const wrongUser = await placeOrder(otherUser, { confirmation_id: cid, now: OPEN_IST });
    expect(wrongUser.ok).toBe(false);
    expect(wrongUser.error?.code).toBe("CONFIRMATION_INVALID");

    // Expired confirmation fails
    const expiredAt = new Date(OPEN_IST.getTime() + 10 * 60 * 1000);
    const expired = await placeOrder(vegUser, { confirmation_id: cid, now: expiredAt });
    expect(expired.ok).toBe(false);
    expect(expired.error?.code).toBe("CONFIRMATION_EXPIRED");

    // Changing cart voids previous confirmation
    await setCartItem(vegUser, { dish_id: safeVegDishId, quantity: 2 }, OPEN_IST);
    const afterChange = await placeOrder(vegUser, { confirmation_id: cid, now: OPEN_IST });
    expect(afterChange.ok).toBe(false);
  }, 30000);

  it("two parallel place_order calls create exactly ONE order, and reuse returns same order", async () => {
    await setCartItem(vegUser, { dish_id: safeVegDishId, quantity: 1, replace_cart: true }, OPEN_IST);
    const preview = await previewOrder(vegUser, { now: OPEN_IST });
    expect(preview.ok).toBe(true);
    const cid = preview.confirmation_id!;

    const [p1, p2] = await Promise.all([
      placeOrder(vegUser, { confirmation_id: cid, now: OPEN_IST }),
      placeOrder(vegUser, { confirmation_id: cid, now: OPEN_IST }),
    ]);
    expect(p1.ok).toBe(true);
    expect(p2.ok).toBe(true);
    expect(p1.order!.id).toBe(p2.order!.id);

    const orders = await listOrders(vegUser, 10, OPEN_IST);
    expect(orders.length).toBe(1);

    // Other user isolation: cannot read or cancel vegUser's order
    expect(await getOrderById(otherUser, p1.order!.id, OPEN_IST)).toBeNull();
    const otherCancel = await cancelOrder(otherUser, p1.order!.id, OPEN_IST);
    expect(otherCancel.ok).toBe(false);

    // Owner can cancel while PLACED
    const ownerCancel = await cancelOrder(vegUser, p1.order!.id, OPEN_IST);
    expect(ownerCancel.ok).toBe(true);
    expect(ownerCancel.order?.status).toBe("CANCELLED");

    // Cart is empty after order
    const cart = await getCart(vegUser, OPEN_IST);
    expect(cart.items.length).toBe(0);
  }, 30000);

  it("requires second confirmation above Rs 2000", async () => {
    const added = await setCartItem(
      otherUser,
      { dish_id: safeVegDishId, quantity: 15, replace_cart: true },
      OPEN_IST
    );
    expect(added.ok).toBe(true);
    expect(added.cart!.total).toBeGreaterThan(2000);
    expect(added.cart!.requires_high_value_ack).toBe(true);

    const preview = await previewOrder(otherUser, { now: OPEN_IST });
    expect(preview.ok).toBe(true);
    expect(preview.requires_high_value_ack).toBe(true);

    const blocked = await placeOrder(otherUser, {
      confirmation_id: preview.confirmation_id!,
      high_value_confirmed: false,
      now: OPEN_IST,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.error?.code).toBe("HIGH_VALUE_CONFIRM_REQUIRED");

    const allowed = await placeOrder(otherUser, {
      confirmation_id: preview.confirmation_id!,
      high_value_confirmed: true,
      now: OPEN_IST,
    });
    expect(allowed.ok).toBe(true);
    expect(allowed.order!.total).toBeGreaterThan(2000);
    // Sanity check restaurant id match
    expect(allowed.order!.restaurant_id).toBe(openRestId);
  }, 30000);
});
