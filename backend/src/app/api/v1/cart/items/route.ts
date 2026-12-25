import { z } from "zod";
import { setCartItem } from "@/core/cart";
import { DIETS, MAX_ITEM_QUANTITY } from "@/core/types";
import { jsonError, jsonOk, requireUser } from "@/lib/http";

const PutCartItemSchema = z.object({
  dish_id: z.string().min(1).max(32),
  quantity: z.number().int().min(0).max(MAX_ITEM_QUANTITY),
  replace_cart: z.boolean().optional(),
  diet: z.enum(DIETS).optional(),
  allergens: z.array(z.string().min(1).max(40)).optional(),
  budget: z.number().int().positive().max(100000).optional(),
});

export async function PUT(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = PutCartItemSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid cart item.", 400);
  }

  const res = await setCartItem(auth.user, parsed.data);
  if (!res.ok) {
    const status = res.error?.code === "DIFFERENT_RESTAURANT" ? 409 : 422;
    return jsonError(res.error?.code ?? "CART_ERROR", res.error?.message ?? "Could not update cart.", status, {
      dish_id: res.error?.dish_id,
      dish_name: res.error?.dish_name,
      conflicts: res.error?.conflicts,
    });
  }
  return jsonOk({ cart: res.cart });
}
