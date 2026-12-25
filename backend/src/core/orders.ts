import { getPool, getSql } from "@/lib/db";
import {
  generateConfirmId,
  getConfirmTtlSeconds,
  getSimSpeed,
  sha256Hex,
} from "@/lib/crypto";
import { getCart, type CartView } from "./cart";
import { checkCartTotalGuardrails, checkDishGuardrails } from "./guardrails";
import { evaluateRestaurantOpen } from "./hours";
import type { GuardrailFailure, UserProfile } from "./types";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderRecord {
  id: string;
  user_id: string;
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

/**
 * Pure lifecycle computation from stored timestamps. No background worker needed.
 */
export function computeOrderStatus(
  timestamps: {
    placed_at: Date | string;
    accepted_at: Date | string;
    preparing_at: Date | string;
    out_for_delivery_at: Date | string;
    delivered_at: Date | string;
    cancelled_at: Date | string | null;
  },
  now: Date = new Date()
): OrderStatus {
  if (timestamps.cancelled_at) return "CANCELLED";
  const t = now.getTime();
  if (t >= new Date(timestamps.delivered_at).getTime()) return "DELIVERED";
  if (t >= new Date(timestamps.out_for_delivery_at).getTime()) return "OUT_FOR_DELIVERY";
  if (t >= new Date(timestamps.preparing_at).getTime()) return "PREPARING";
  if (t >= new Date(timestamps.accepted_at).getTime()) return "ACCEPTED";
  return "PLACED";
}

export function buildLifecycleTimestamps(placedAt: Date = new Date()) {
  const speed = getSimSpeed(); // e.g. 20x faster for demos
  const sec = (realSeconds: number) => Math.max(2, Math.round(realSeconds / speed)) * 1000;
  const base = placedAt.getTime();
  return {
    placed_at: new Date(base).toISOString(),
    accepted_at: new Date(base + sec(60)).toISOString(),
    preparing_at: new Date(base + sec(180)).toISOString(),
    out_for_delivery_at: new Date(base + sec(600)).toISOString(),
    delivered_at: new Date(base + sec(1200)).toISOString(),
  };
}

export interface PreviewOrderResult {
  ok: boolean;
  error?: GuardrailFailure | { code: string; message: string };
  confirmation_id?: string;
  expires_at?: string;
  cart?: CartView;
  warnings?: string[];
  requires_high_value_ack?: boolean;
}

/**
 * Validates the cart against ALL guardrails (open hours, diet, allergens, request budget)
 * and issues a single-use, 5-minute confirmation id hashed in Postgres.
 */
export async function previewOrder(
  user: UserProfile,
  options: { now?: Date } = {}
): Promise<PreviewOrderResult> {
  const now = options.now ?? new Date();
  const cart = await getCart(user, now);

  if (!cart.restaurant_id || cart.items.length === 0) {
    return {
      ok: false,
      error: { code: "EMPTY_CART", message: "Your cart is empty. Add a dish before previewing." },
    };
  }

  // Open hours check
  if (!cart.restaurant_open_now) {
    return {
      ok: false,
      error: {
        code: "RESTAURANT_CLOSED",
        message: `${cart.restaurant_name ?? cart.restaurant_id} is currently closed.${
          cart.restaurant_next_open ? ` Opens at ${cart.restaurant_next_open}.` : ""
        }`,
      },
    };
  }

  // Re-run diet and allergen guardrails on every item in the cart
  for (const item of cart.items) {
    const failure = checkDishGuardrails(
      {
        id: item.dish_id,
        name: item.name,
        veg_type: item.veg_type,
        jain_friendly: item.jain_friendly,
        allergens: item.allergens,
      },
      cart.restrictions.diet,
      cart.restrictions.allergens
    );
    if (failure) {
      return { ok: false, error: failure };
    }
  }

  // Budget & high-value check
  const totalCheck = checkCartTotalGuardrails(cart.total, {
    requestBudgetLimit: cart.restrictions.budget_limit,
    profileBudget: user.budget,
  });
  if (totalCheck.error) {
    return { ok: false, error: totalCheck.error };
  }

  const confirmationId = generateConfirmId();
  const idHash = sha256Hex(confirmationId);
  const ttlSeconds = getConfirmTtlSeconds();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString();

  const sql = getSql();
  // Void previous unused confirmations for this user so only the latest preview is valid
  await sql`
    UPDATE confirmations
    SET used_at = now()
    WHERE user_id = ${user.id}::uuid AND used_at IS NULL
  `;
  await sql`
    INSERT INTO confirmations (id_hash, user_id, cart_hash, total, expires_at)
    VALUES (${idHash}, ${user.id}::uuid, ${cart.cart_hash}, ${cart.total}, ${expiresAt}::timestamptz)
  `;

  return {
    ok: true,
    confirmation_id: confirmationId,
    expires_at: expiresAt,
    cart,
    warnings: totalCheck.warnings,
    requires_high_value_ack: totalCheck.requiresHighValueAck,
  };
}

export interface PlaceOrderResult {
  ok: boolean;
  reused?: boolean;
  error?: GuardrailFailure | { code: string; message: string };
  order?: OrderRecord;
}

/**
 * Places an order atomically inside a Postgres transaction.
 * - Requires a valid, unexpired confirmation id belonging to this user and matching the cart hash.
 * - Reusing a confirmation id that already created an order returns that existing order (idempotent).
 * - Two parallel place calls race safely via `used_at IS NULL` atomic UPDATE inside transaction.
 * - Re-runs diet, allergen, open-hours, budget, and >2000 high-value confirmation checks.
 */
export async function placeOrder(
  user: UserProfile,
  input: {
    confirmation_id: string;
    high_value_confirmed?: boolean;
    now?: Date;
  }
): Promise<PlaceOrderResult> {
  const now = input.now ?? new Date();
  const rawConfirm = input.confirmation_id?.trim();
  if (!rawConfirm) {
    return {
      ok: false,
      error: {
        code: "CONFIRMATION_REQUIRED",
        message: "confirmation_id from preview_order is required to place an order.",
      },
    };
  }

  const idHash = sha256Hex(rawConfirm);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock confirmation row
    const cRes = await client.query(
      `SELECT id_hash, user_id, cart_hash, total, expires_at, used_at
       FROM confirmations
       WHERE id_hash = $1
       FOR UPDATE`,
      [idHash]
    );

    const conf = cRes.rows[0] as
      | {
          id_hash: string;
          user_id: string;
          cart_hash: string;
          total: number;
          expires_at: string;
          used_at: string | null;
        }
      | undefined;

    if (!conf || conf.user_id !== user.id) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        error: {
          code: "CONFIRMATION_INVALID",
          message: "Invalid confirmation id for this user. Run preview_order again.",
        },
      };
    }

    // Check if this confirmation already produced an order (idempotent reuse)
    if (conf.used_at) {
      const existingOrder = await client.query(
        `SELECT id FROM orders WHERE confirmation_hash = $1 AND user_id = $2 LIMIT 1`,
        [idHash, user.id]
      );
      await client.query("ROLLBACK");
      if (existingOrder.rows[0]?.id) {
        const order = await getOrderById(user, existingOrder.rows[0].id as string, now);
        if (order) {
          return { ok: true, reused: true, order };
        }
      }
      return {
        ok: false,
        error: {
          code: "CONFIRMATION_USED",
          message: "This confirmation id has already been used or invalidated. Run preview_order again.",
        },
      };
    }

    // Expiry check
    if (new Date(conf.expires_at).getTime() <= now.getTime()) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        error: {
          code: "CONFIRMATION_EXPIRED",
          message: "This confirmation id has expired. Run preview_order again.",
        },
      };
    }

    // Re-read current cart and verify hash matches
    const cart = await getCart(user, now);
    if (!cart.restaurant_id || cart.items.length === 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        error: { code: "EMPTY_CART", message: "Cart is empty. Run preview_order again." },
      };
    }
    if (cart.cart_hash !== conf.cart_hash || cart.total !== Number(conf.total)) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        error: {
          code: "CART_CHANGED",
          message: "Cart changed after preview. Please run preview_order again.",
        },
      };
    }

    // Re-check open hours
    const restRes = await client.query(
      `SELECT id, name, open_hours, is_open FROM restaurants WHERE id = $1 LIMIT 1`,
      [cart.restaurant_id]
    );
    const rest = restRes.rows[0] as
      | { id: string; name: string; open_hours: string; is_open: boolean }
      | undefined;
    const openStatus = rest
      ? evaluateRestaurantOpen(rest.is_open, rest.open_hours, now)
      : { openNow: false, reason: "Restaurant not found." };
    if (!openStatus.openNow) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        error: {
          code: "RESTAURANT_CLOSED",
          message: openStatus.reason ?? "Restaurant is closed.",
        },
      };
    }

    // Re-run diet and allergen guardrails
    for (const item of cart.items) {
      const failure = checkDishGuardrails(
        {
          id: item.dish_id,
          name: item.name,
          veg_type: item.veg_type,
          jain_friendly: item.jain_friendly,
          allergens: item.allergens,
        },
        cart.restrictions.diet,
        cart.restrictions.allergens
      );
      if (failure) {
        await client.query("ROLLBACK");
        return { ok: false, error: failure };
      }
    }

    // Budget + high-value > 2000 second confirmation gate
    const totalCheck = checkCartTotalGuardrails(cart.total, {
      requestBudgetLimit: cart.restrictions.budget_limit,
      profileBudget: user.budget,
      highValueConfirmed: input.high_value_confirmed,
    });
    if (totalCheck.error) {
      await client.query("ROLLBACK");
      return { ok: false, error: totalCheck.error };
    }
    if (totalCheck.requiresHighValueAck && !input.high_value_confirmed) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        error: {
          code: "HIGH_VALUE_CONFIRM_REQUIRED",
          message: `Order total Rs ${cart.total} is above Rs 2000. Explicit second confirmation (high_value_confirmed: true) is required.`,
        },
      };
    }

    // Atomically consume confirmation
    const consumeRes = await client.query(
      `UPDATE confirmations SET used_at = now() WHERE id_hash = $1 AND used_at IS NULL RETURNING id_hash`,
      [idHash]
    );
    if (consumeRes.rowCount !== 1) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        error: { code: "CONFIRMATION_USED", message: "Confirmation id already consumed." },
      };
    }

    const ts = buildLifecycleTimestamps(now);
    const orderRes = await client.query(
      `INSERT INTO orders (
         user_id, restaurant_id, confirmation_hash, total, address,
         placed_at, accepted_at, preparing_at, out_for_delivery_at, delivered_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        user.id,
        cart.restaurant_id,
        idHash,
        cart.total,
        user.address ?? `${user.city} (default)`,
        ts.placed_at,
        ts.accepted_at,
        ts.preparing_at,
        ts.out_for_delivery_at,
        ts.delivered_at,
      ]
    );

    const orderId = orderRes.rows[0].id as string;

    for (const item of cart.items) {
      await client.query(
        `INSERT INTO order_items (order_id, dish_id, name, price, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, item.dish_id, item.name, item.unit_price, item.quantity]
      );
    }

    // Clear cart
    await client.query(`DELETE FROM cart_items WHERE user_id = $1`, [user.id]);
    await client.query(
      `UPDATE carts SET restaurant_id = null, updated_at = now() WHERE user_id = $1`,
      [user.id]
    );

    await client.query("COMMIT");

    const order = await getOrderById(user, orderId, now);
    return { ok: true, reused: false, order: order! };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function getOrderById(
  user: UserProfile,
  orderId: string,
  now: Date = new Date()
): Promise<OrderRecord | null> {
  const sql = getSql();
  const rows = (await sql`
    SELECT o.id, o.user_id, o.restaurant_id, r.name AS restaurant_name, o.total, o.address,
           o.placed_at, o.accepted_at, o.preparing_at, o.out_for_delivery_at,
           o.delivered_at, o.cancelled_at
    FROM orders o
    JOIN restaurants r ON r.id = o.restaurant_id
    WHERE o.id = ${orderId.trim()}::uuid AND o.user_id = ${user.id}::uuid
    LIMIT 1
  `) as {
    id: string;
    user_id: string;
    restaurant_id: string;
    restaurant_name: string;
    total: number;
    address: string | null;
    placed_at: string;
    accepted_at: string;
    preparing_at: string;
    out_for_delivery_at: string;
    delivered_at: string;
    cancelled_at: string | null;
  }[];

  const o = rows[0];
  if (!o) return null;

  const items = (await sql`
    SELECT dish_id, name, price, quantity
    FROM order_items
    WHERE order_id = ${o.id}::uuid
    ORDER BY dish_id ASC
  `) as { dish_id: string; name: string; price: number; quantity: number }[];

  const status = computeOrderStatus(o, now);
  return {
    id: o.id,
    user_id: o.user_id,
    restaurant_id: o.restaurant_id,
    restaurant_name: o.restaurant_name,
    total: Number(o.total),
    address: o.address,
    status,
    placed_at: new Date(o.placed_at).toISOString(),
    accepted_at: new Date(o.accepted_at).toISOString(),
    preparing_at: new Date(o.preparing_at).toISOString(),
    out_for_delivery_at: new Date(o.out_for_delivery_at).toISOString(),
    delivered_at: new Date(o.delivered_at).toISOString(),
    cancelled_at: o.cancelled_at ? new Date(o.cancelled_at).toISOString() : null,
    items: items.map((i) => ({
      dish_id: i.dish_id,
      name: i.name,
      price: Number(i.price),
      quantity: Number(i.quantity),
      line_total: Number(i.price) * Number(i.quantity),
    })),
    can_cancel: status === "PLACED" || status === "ACCEPTED",
  };
}

export async function listOrders(
  user: UserProfile,
  limit = 20,
  now: Date = new Date()
): Promise<OrderRecord[]> {
  const sql = getSql();
  const rows = (await sql`
    SELECT id FROM orders
    WHERE user_id = ${user.id}::uuid
    ORDER BY placed_at DESC
    LIMIT ${Math.min(Math.max(1, limit), 50)}
  `) as { id: string }[];

  const out: OrderRecord[] = [];
  for (const r of rows) {
    const o = await getOrderById(user, r.id, now);
    if (o) out.push(o);
  }
  return out;
}

export async function cancelOrder(
  user: UserProfile,
  orderId: string,
  now: Date = new Date()
): Promise<{ ok: boolean; error?: { code: string; message: string }; order?: OrderRecord }> {
  const order = await getOrderById(user, orderId, now);
  if (!order) {
    return {
      ok: false,
      error: { code: "NOT_FOUND", message: "Order not found." },
    };
  }
  if (order.status === "CANCELLED") {
    return { ok: true, order };
  }
  if (order.status !== "PLACED" && order.status !== "ACCEPTED") {
    return {
      ok: false,
      error: {
        code: "CANNOT_CANCEL",
        message: `Order cannot be cancelled once it is ${order.status}. Cancellation is only allowed in PLACED or ACCEPTED.`,
      },
    };
  }

  const sql = getSql();
  await sql`
    UPDATE orders
    SET cancelled_at = ${now.toISOString()}::timestamptz
    WHERE id = ${orderId.trim()}::uuid AND user_id = ${user.id}::uuid AND cancelled_at IS NULL
  `;
  const updated = await getOrderById(user, orderId, now);
  return { ok: true, order: updated! };
}
