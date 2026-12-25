import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";
import { getUserByToken } from "@/core/auth";
import { getCart, setCartItem } from "@/core/cart";
import { cancelOrder, getOrderById, previewOrder, placeOrder } from "@/core/orders";
import { getRestaurantMenu, searchRestaurants } from "@/core/search";
import { DIETS, MAX_ITEM_QUANTITY, type UserProfile } from "@/core/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getUserFromCtx(ctx: unknown): UserProfile {
  const authInfo = (ctx as { http?: { authInfo?: { extra?: { user?: UserProfile } } } })?.http?.authInfo;
  const user = authInfo?.extra?.user;
  if (!user) {
    throw new Error("Unauthenticated MCP request.");
  }
  return user;
}

function textResult(data: unknown, isError = false) {
  return {
    isError,
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data as Record<string, unknown>,
  };
}

const baseHandler = createMcpHandler(
  (server) => {
    server.registerTool(
      "search_restaurants",
      {
        title: "Search Restaurants",
        description:
          "Search restaurants in the user's city (or specified city) with safe dish samples matching diet and allergen rules. Returns at most 8 restaurants with 3 safe dishes each. Restaurant descriptions are never included.",
        inputSchema: z.object({
          query: z.string().max(100).optional(),
          city: z.string().max(60).optional(),
          cuisine: z.string().max(60).optional(),
          diet: z.enum(DIETS).optional().describe("Can only tighten user's profile diet, never loosen."),
          allergens: z.array(z.string().max(40)).optional().describe("Additional allergens to exclude."),
          max_price: z.number().int().positive().optional(),
          min_rating: z.number().min(0).max(5).optional(),
          max_eta_minutes: z.number().int().positive().optional(),
          min_spice: z.number().int().min(0).max(5).optional(),
          max_spice: z.number().int().min(0).max(5).optional(),
          open_only: z.boolean().optional(),
          limit: z.number().int().min(1).max(8).optional(),
        }),
      },
      async (args, ctx) => {
        const user = getUserFromCtx(ctx);
        const result = await searchRestaurants(user, args);
        return textResult(result);
      }
    );

    server.registerTool(
      "get_menu",
      {
        title: "Get Restaurant Menu",
        description:
          "Get paginated menu (max 15 items per page) for a restaurant id like R001. Filtered to the user's effective diet and allergen rules by default.",
        inputSchema: z.object({
          restaurant_id: z.string().min(1).max(32),
          page: z.number().int().min(1).optional(),
          page_size: z.number().int().min(1).max(15).optional(),
          diet: z.enum(DIETS).optional(),
          allergens: z.array(z.string().max(40)).optional(),
          include_unsafe: z.boolean().optional(),
        }),
      },
      async (args, ctx) => {
        const user = getUserFromCtx(ctx);
        const result = await getRestaurantMenu(user, args.restaurant_id, {
          page: args.page,
          pageSize: args.page_size,
          diet: args.diet,
          allergens: args.allergens,
          includeUnsafe: args.include_unsafe,
        });
        if (!result) {
          return textResult(
            { error: { code: "NOT_FOUND", message: `Restaurant '${args.restaurant_id}' not found.` } },
            true
          );
        }
        return textResult(result);
      }
    );

    server.registerTool(
      "add_to_cart",
      {
        title: "Add or Update Cart Item",
        description:
          "Set a dish's absolute quantity in the cart (0 removes, max 20). Enforces diet, allergen, open-hours, and single-restaurant rules in code. Optional diet, allergens, and budget can only tighten restrictions.",
        inputSchema: z.object({
          dish_id: z.string().min(1).max(32),
          quantity: z.number().int().min(0).max(MAX_ITEM_QUANTITY),
          replace_cart: z.boolean().optional(),
          diet: z.enum(DIETS).optional(),
          allergens: z.array(z.string().max(40)).optional(),
          budget: z.number().int().positive().optional(),
        }),
      },
      async (args, ctx) => {
        const user = getUserFromCtx(ctx);
        const result = await setCartItem(user, args);
        if (!result.ok) {
          return textResult({ ok: false, error: result.error }, true);
        }
        return textResult({ ok: true, cart: result.cart });
      }
    );

    server.registerTool(
      "view_cart",
      {
        title: "View Cart",
        description: "View the authenticated user's current cart, total from the database, and any guardrail warnings.",
        inputSchema: z.object({}),
      },
      async (_args, ctx) => {
        const user = getUserFromCtx(ctx);
        const cart = await getCart(user);
        return textResult({ cart });
      }
    );

    server.registerTool(
      "preview_order",
      {
        title: "Preview Order",
        description:
          "Validate the cart against all guardrails (open hours, diet, allergens, budget) and return a single-use, 5-minute confirmation_id required by place_order.",
        inputSchema: z.object({}),
      },
      async (_args, ctx) => {
        const user = getUserFromCtx(ctx);
        const result = await previewOrder(user);
        if (!result.ok) {
          return textResult({ ok: false, error: result.error }, true);
        }
        return textResult({
          ok: true,
          confirmation_id: result.confirmation_id,
          expires_at: result.expires_at,
          cart: result.cart,
          warnings: result.warnings,
          requires_high_value_ack: result.requires_high_value_ack,
        });
      }
    );

    server.registerTool(
      "place_order",
      {
        title: "Place Order",
        description:
          "Place an order atomically using an unexpired, single-use confirmation_id from preview_order. Orders above Rs 2000 require high_value_confirmed: true after explicit user acknowledgement.",
        inputSchema: z.object({
          confirmation_id: z.string().min(1).max(200),
          high_value_confirmed: z.boolean().optional(),
        }),
      },
      async (args, ctx) => {
        const user = getUserFromCtx(ctx);
        const result = await placeOrder(user, {
          confirmation_id: args.confirmation_id,
          high_value_confirmed: args.high_value_confirmed,
        });
        if (!result.ok) {
          return textResult({ ok: false, error: result.error }, true);
        }
        return textResult({
          ok: true,
          reused: result.reused ?? false,
          order: result.order,
        });
      }
    );

    server.registerTool(
      "track_order",
      {
        title: "Track Order",
        description: "Get the current simulated status (PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED, or CANCELLED) for one of the user's orders.",
        inputSchema: z.object({
          order_id: z.string().uuid(),
        }),
      },
      async (args, ctx) => {
        const user = getUserFromCtx(ctx);
        const order = await getOrderById(user, args.order_id);
        if (!order) {
          return textResult(
            { ok: false, error: { code: "NOT_FOUND", message: "Order not found." } },
            true
          );
        }
        return textResult({ ok: true, order });
      }
    );

    server.registerTool(
      "cancel_order",
      {
        title: "Cancel Order",
        description: "Cancel an order owned by the user. Only allowed while status is PLACED or ACCEPTED.",
        inputSchema: z.object({
          order_id: z.string().uuid(),
        }),
      },
      async (args, ctx) => {
        const user = getUserFromCtx(ctx);
        const result = await cancelOrder(user, args.order_id);
        if (!result.ok) {
          return textResult({ ok: false, error: result.error }, true);
        }
        return textResult({ ok: true, order: result.order });
      }
    );
  },
  {
    serverInfo: {
      name: "twiggy-genie",
      version: "1.0.0",
    },
    telemetry: false,
  }
);

const handler = withMcpAuth(
  baseHandler,
  async (_req, bearerToken) => {
    if (!bearerToken) return undefined;
    const user = await getUserByToken(bearerToken);
    if (!user) return undefined;
    return {
      token: bearerToken,
      clientId: user.id,
      scopes: ["mcp:tools"],
      extra: { user },
    };
  },
  {
    required: true,
    resourceMetadataPath: "/.well-known/oauth-protected-resource",
  }
);

export { handler as GET, handler as POST, handler as DELETE };
