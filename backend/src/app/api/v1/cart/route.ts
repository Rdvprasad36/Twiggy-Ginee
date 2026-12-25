import { getCart } from "@/core/cart";
import { jsonOk, requireUser } from "@/lib/http";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const cart = await getCart(auth.user);
  return jsonOk({ cart });
}
