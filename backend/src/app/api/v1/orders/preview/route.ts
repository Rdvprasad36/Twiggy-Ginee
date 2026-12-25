import { previewOrder } from "@/core/orders";
import { jsonError, jsonOk, requireUser } from "@/lib/http";

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const res = await previewOrder(auth.user);
  if (!res.ok) {
    return jsonError(res.error?.code ?? "PREVIEW_ERROR", res.error?.message ?? "Preview failed.", 422);
  }
  return jsonOk({
    confirmation_id: res.confirmation_id,
    expires_at: res.expires_at,
    cart: res.cart,
    warnings: res.warnings,
    requires_high_value_ack: res.requires_high_value_ack,
  });
}
