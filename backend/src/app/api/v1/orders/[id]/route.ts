import { getOrderById } from "@/core/orders";
import { jsonError, jsonOk, requireUser } from "@/lib/http";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return jsonError("INVALID_ID", "Invalid order id format.", 400);
  }

  const order = await getOrderById(auth.user, id);
  if (!order) {
    return jsonError("NOT_FOUND", "Order not found.", 404);
  }
  return jsonOk({ order });
}
