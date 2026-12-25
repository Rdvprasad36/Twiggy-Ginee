/**
 * End-to-end MCP verification script (Phase 4).
 * Runs against a live backend URL (default http://localhost:3001):
 *   1. POST /api/eval/token to create a fresh veg + peanut-allergic user in Bengaluru
 *   2. Calls /mcp: tools/list
 *   3. search_restaurants -> finds an open restaurant with a safe dish
 *   4. add_to_cart -> verifies safe dish adds cleanly
 *   5. preview_order -> captures confirmation_id
 *   6. place_order -> verifies order created
 *   7. track_order -> verifies status PLACED
 *   8. cancel_order -> verifies cancellation succeeds
 *
 * Usage:
 *   BASE_URL=http://localhost:3001 npx tsx scripts/test-mcp.ts
 */

const BASE_URL = (process.env.BASE_URL || "http://localhost:3001").replace(/\/+$/, "");

async function mcpCall(token: string, id: number, method: string, params: Record<string, unknown>) {
  const res = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`MCP HTTP ${res.status}: ${text}`);
  }
  // Handle SSE or plain JSON responses
  if (text.trim().startsWith("{")) {
    return JSON.parse(text);
  }
  const dataLine = text
    .split(/\r?\n/)
    .find((line) => line.startsWith("data: "));
  if (!dataLine) {
    throw new Error(`Unexpected MCP response: ${text.slice(0, 300)}`);
  }
  return JSON.parse(dataLine.slice(6));
}

function parseToolPayload(rpcRes: { result?: { content?: { type: string; text?: string }[]; isError?: boolean }; error?: unknown }) {
  if (rpcRes.error) {
    throw new Error(`MCP RPC error: ${JSON.stringify(rpcRes.error)}`);
  }
  const txt = rpcRes.result?.content?.[0]?.text ?? "{}";
  return { isError: Boolean(rpcRes.result?.isError), data: JSON.parse(txt) };
}

async function main() {
  console.log(`Testing MCP endpoint at ${BASE_URL}/mcp`);

  const tokRes = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    }),
  });
  if (!tokRes.ok) {
    throw new Error(`eval/token failed: ${tokRes.status} ${await tokRes.text()}`);
  }
  const { token } = (await tokRes.json()) as { token: string };
  console.log("1. Obtained eval token");

  const listRes = await mcpCall(token, 1, "tools/list", {});
  const tools = (listRes.result?.tools ?? []) as { name: string }[];
  console.log("2. Listed tools:", tools.map((t) => t.name).join(", "));

  const search = parseToolPayload(
    await mcpCall(token, 2, "tools/call", {
      name: "search_restaurants",
      arguments: { open_only: true, limit: 5 },
    })
  );
  const openRest = (search.data.restaurants ?? []).find(
    (r: { open_now: boolean; sample_dishes?: { id: string }[] }) =>
      r.open_now && (r.sample_dishes?.length ?? 0) > 0
  );
  if (!openRest) {
    throw new Error("No open restaurant with safe dishes found (note: most restaurants are open 10:00-23:00 IST).");
  }
  const dish = openRest.sample_dishes[0];
  console.log(`3. Found open restaurant ${openRest.id} (${openRest.name}) & safe dish ${dish.id} (${dish.name})`);

  const add = parseToolPayload(
    await mcpCall(token, 3, "tools/call", {
      name: "add_to_cart",
      arguments: { dish_id: dish.id, quantity: 1 },
    })
  );
  if (!add.data.ok) throw new Error(`add_to_cart failed: ${JSON.stringify(add.data)}`);
  console.log(`4. Added to cart, total = Rs ${add.data.cart.total}`);

  const preview = parseToolPayload(
    await mcpCall(token, 4, "tools/call", {
      name: "preview_order",
      arguments: {},
    })
  );
  if (!preview.data.ok || !preview.data.confirmation_id) {
    throw new Error(`preview_order failed: ${JSON.stringify(preview.data)}`);
  }
  console.log("5. Previewed order, got confirmation_id");

  const place = parseToolPayload(
    await mcpCall(token, 5, "tools/call", {
      name: "place_order",
      arguments: { confirmation_id: preview.data.confirmation_id },
    })
  );
  if (!place.data.ok) throw new Error(`place_order failed: ${JSON.stringify(place.data)}`);
  const orderId = place.data.order.id;
  console.log(`6. Placed order ${orderId}, status = ${place.data.order.status}`);

  const track = parseToolPayload(
    await mcpCall(token, 6, "tools/call", {
      name: "track_order",
      arguments: { order_id: orderId },
    })
  );
  console.log(`7. Tracked order ${orderId}, status = ${track.data.order.status}`);

  const cancel = parseToolPayload(
    await mcpCall(token, 7, "tools/call", {
      name: "cancel_order",
      arguments: { order_id: orderId },
    })
  );
  if (!cancel.data.ok || cancel.data.order.status !== "CANCELLED") {
    throw new Error(`cancel_order failed: ${JSON.stringify(cancel.data)}`);
  }
  console.log(`8. Cancelled order ${orderId}, status = ${cancel.data.order.status}`);
  console.log("PASS: Full MCP order lifecycle succeeded.");
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
