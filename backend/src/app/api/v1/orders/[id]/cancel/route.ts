import { cancelOrder } from "@/core/orders";
import { jsonError, jsonOk, requireUser } from "@/lib/http";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return jsonError("INVALID_ID", "Invalid order id format.", 400);
  }

  const res = await cancelOrder(auth.user, id);
  if (!res.ok) {
    const status = res.error?.code === "NOT_FOUND" ? 404 : 409;
    return jsonError(res.error?.code ?? "CANCEL_ERROR", res.error?.message ?? "Could not cancel order.", status);
  }
  return jsonOk({ order: res.order });
}
