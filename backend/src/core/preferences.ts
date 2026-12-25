import { getSql } from "@/lib/db";

export interface UsualOrderSuggestion {
  restaurant_id: string;
  restaurant_name: string;
  dish_id: string;
  dish_name: string;
  times_ordered: number;
  last_price: number;
}

/**
 * G2: Preference memory from past non-cancelled orders.
 * Returns the user's top ordered dishes and restaurants (never includes descriptions).
 */
export async function getUserPreferences(
  userId: string,
  limit = 3
): Promise<{
  total_orders: number;
  usuals: UsualOrderSuggestion[];
}> {
  const sql = getSql();
  const countRows = (await sql`
    SELECT count(*)::int AS count
    FROM orders
    WHERE user_id = ${userId}::uuid AND cancelled_at IS NULL
  `) as { count: number }[];
  const totalOrders = countRows[0]?.count ?? 0;
  if (totalOrders === 0) {
    return { total_orders: 0, usuals: [] };
  }

  const rows = (await sql`
    SELECT
      o.restaurant_id,
      r.name AS restaurant_name,
      oi.dish_id,
      oi.name AS dish_name,
      count(*)::int AS times_ordered,
      max(oi.price)::int AS last_price
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    JOIN restaurants r ON r.id = o.restaurant_id
    WHERE o.user_id = ${userId}::uuid AND o.cancelled_at IS NULL
    GROUP BY o.restaurant_id, r.name, oi.dish_id, oi.name
    ORDER BY count(*) DESC, max(o.placed_at) DESC
    LIMIT ${Math.min(Math.max(1, limit), 5)}
  `) as UsualOrderSuggestion[];

  return { total_orders: totalOrders, usuals: rows };
}
