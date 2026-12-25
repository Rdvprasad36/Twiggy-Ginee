import { getOrderById } from "@/core/orders";
import { jsonError, requireUser } from "@/lib/http";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

  const initial = await getOrderById(auth.user, id);
  if (!initial) {
    return jsonError("NOT_FOUND", "Order not found.", 404);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let lastStatus = "";
      let ticks = 0;
      const maxTicks = 60; // ~2 minutes max per SSE connection

      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        while (ticks < maxTicks && !request.signal.aborted) {
          const order = await getOrderById(auth.user, id);
          if (!order) {
            send("error", { message: "Order not found" });
            break;
          }
          if (order.status !== lastStatus) {
            lastStatus = order.status;
            send("status", order);
          } else {
            controller.enqueue(encoder.encode(`: keepalive\n\n`));
          }

          if (order.status === "DELIVERED" || order.status === "CANCELLED") {
            send("done", { status: order.status });
            break;
          }
          ticks += 1;
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      } catch {
        // stream closed by client
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
