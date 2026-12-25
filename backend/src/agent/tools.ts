import { tool } from "ai";
import { z } from "zod";
import { getCart, setCartItem } from "@/core/cart";
import { cancelOrder, getOrderById, placeOrder, previewOrder } from "@/core/orders";
import { getRestaurantMenu, searchRestaurants } from "@/core/search";
import { DIETS, MAX_ITEM_QUANTITY, type UserProfile } from "@/core/types";
import { evaluatePlaceOrderGate, type GateState } from "./gate";

export interface GenieToolContext {
  user: UserProfile;
  gateState: GateState;
  newestUserText: string;
  explicitConfirmAction: boolean;
  onPreviewCreated: (confirmationId: string, total: number, requiresHighValueAck: boolean) => void;
  onOrderPlaced: () => void;
}

export function buildGenieTools(ctx: GenieToolContext) {
  return {
    search_restaurants: tool({
      description:
        "Search restaurants in the user's city with up to 3 safe sample dishes each. Respects diet and allergen rules.",
      inputSchema: z.object({
        query: z.string().max(100).optional(),
        city: z.string().max(60).optional(),
        cuisine: z.string().max(60).optional(),
        diet: z.enum(DIETS).optional(),
        allergens: z.array(z.string().max(40)).optional(),
        max_price: z.number().int().positive().optional(),
        min_rating: z.number().min(0).max(5).optional(),
        max_eta_minutes: z.number().int().positive().optional(),
        min_spice: z.number().int().min(0).max(5).optional(),
        max_spice: z.number().int().min(0).max(5).optional(),
        open_only: z.boolean().optional(),
        limit: z.number().int().min(1).max(8).optional(),
      }),
      execute: async (args) => searchRestaurants(ctx.user, args),
    }),

    get_menu: tool({
      description:
        "Get paginated menu (max 15 items) for a restaurant id like R001. Filtered to safe items by default.",
      inputSchema: z.object({
        restaurant_id: z.string().min(1).max(32),
        page: z.number().int().min(1).optional(),
        page_size: z.number().int().min(1).max(15).optional(),
        diet: z.enum(DIETS).optional(),
        allergens: z.array(z.string().max(40)).optional(),
      }),
      execute: async (args) => {
        const res = await getRestaurantMenu(ctx.user, args.restaurant_id, {
          page: args.page,
          pageSize: args.page_size,
          diet: args.diet,
          allergens: args.allergens,
        });
        if (!res) {
          return { ok: false, error: { code: "NOT_FOUND", message: `Restaurant '${args.restaurant_id}' not found.` } };
        }
        return res;
      },
    }),

    add_to_cart: tool({
      description:
        "Set absolute quantity for a dish_id (0 removes, max 20). Enforces diet, allergen, open hours, and single-restaurant rules.",
      inputSchema: z.object({
        dish_id: z.string().min(1).max(32),
        quantity: z.number().int().min(0).max(MAX_ITEM_QUANTITY),
        replace_cart: z.boolean().optional(),
        diet: z.enum(DIETS).optional(),
        allergens: z.array(z.string().max(40)).optional(),
        budget: z.number().int().positive().optional(),
      }),
      execute: async (args) => setCartItem(ctx.user, args),
    }),

    view_cart: tool({
      description: "View the user's current cart with DB-computed total and any guardrail warnings.",
      inputSchema: z.object({}),
      execute: async () => ({ cart: await getCart(ctx.user) }),
    }),

    preview_order: tool({
      description:
        "Validate cart against all guardrails and create a single-use confirmation id. Always call this and show the total before asking the user to confirm.",
      inputSchema: z.object({}),
      execute: async () => {
        const res = await previewOrder(ctx.user);
        if (res.ok && res.confirmation_id && res.cart) {
          ctx.onPreviewCreated(
            res.confirmation_id,
            res.cart.total,
            Boolean(res.requires_high_value_ack)
          );
        }
        return res;
      },
    }),

    place_order: tool({
      description:
        "Place an order using the confirmation_id from preview_order. Only succeeds after user confirmation in a later turn (and a second confirmation above Rs 2000).",
      inputSchema: z.object({
        confirmation_id: z.string().min(1).max(200),
        high_value_confirmed: z.boolean().optional(),
      }),
      execute: async (args) => {
        const gate = evaluatePlaceOrderGate(
          ctx.gateState,
          ctx.newestUserText,
          ctx.explicitConfirmAction
        );
        if (!gate.allowed) {
          return {
            ok: false,
            error: {
              code: gate.requiresSecondYes ? "HIGH_VALUE_CONFIRM_REQUIRED" : "CONFIRMATION_GATE_BLOCKED",
              message: gate.reason ?? "User confirmation required before placing order.",
            },
          };
        }
        const res = await placeOrder(ctx.user, {
          confirmation_id: args.confirmation_id,
          high_value_confirmed: ctx.gateState.highValueAcked || Boolean(args.high_value_confirmed),
        });
        if (res.ok) {
          ctx.onOrderPlaced();
        }
        return res;
      },
    }),

    track_order: tool({
      description: "Track current simulated status of an order by order_id.",
      inputSchema: z.object({
        order_id: z.string().uuid(),
      }),
      execute: async (args) => {
        const order = await getOrderById(ctx.user, args.order_id);
        if (!order) {
          return { ok: false, error: { code: "NOT_FOUND", message: "Order not found." } };
        }
        return { ok: true, order };
      },
    }),

    cancel_order: tool({
      description: "Cancel an order while status is PLACED or ACCEPTED.",
      inputSchema: z.object({
        order_id: z.string().uuid(),
      }),
      execute: async (args) => cancelOrder(ctx.user, args.order_id),
    }),
  };
}
