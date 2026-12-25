import { z } from "zod";
import { listOrders, placeOrder } from "@/core/orders";
import { jsonError, jsonOk, requireUser } from "@/lib/http";

const PlaceOrderSchema = z.object({
  confirmation_id: z.string().min(1).max(200),
  high_value_confirmed: z.boolean().optional().default(false),
});

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const orders = await listOrders(auth.user);
  return jsonOk({ orders });
}

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = PlaceOrderSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "confirmation_id is required.", 400);
  }

  const res = await placeOrder(auth.user, parsed.data);
  if (!res.ok) {
    const status =
      res.error?.code === "HIGH_VALUE_CONFIRM_REQUIRED"
        ? 409
        : res.error?.code === "CONFIRMATION_EXPIRED" || res.error?.code === "CONFIRMATION_INVALID"
          ? 400
          : 422;
    return jsonError(res.error?.code ?? "ORDER_ERROR", res.error?.message ?? "Could not place order.", status);
  }

  return jsonOk({ order: res.order, reused: res.reused ?? false }, { status: res.reused ? 200 : 201 });
}
