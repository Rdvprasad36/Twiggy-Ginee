"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api, type OrderRecord, type UserProfile } from "@/lib/api";
import { NavHeader } from "@/components/nav-header";
import { OrderTracker } from "@/components/tracker";

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orderId = params.id;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    Promise.all([api.getProfile(), api.getOrder(orderId)])
      .then(([p, o]) => {
        setProfile(p.profile);
        setOrder(o.order);
      })
      .catch((err) => {
        if ((err as { status?: number }).status === 401) {
          router.push("/login");
        } else {
          setError(err instanceof Error ? err.message : "Could not load order.");
        }
      })
      .finally(() => setLoading(false));
  }, [orderId, router]);

  // Live status updates via SSE
  useEffect(() => {
    if (!orderId) return;
    const es = new EventSource(`/api/v1/orders/${orderId}/stream`, { withCredentials: true });
    es.addEventListener("status", (e) => {
      try {
        const next = JSON.parse((e as MessageEvent).data) as OrderRecord;
        setOrder(next);
      } catch {
        // ignore malformed event
      }
    });
    es.addEventListener("done", () => {
      es.close();
    });
    es.onerror = () => {
      es.close();
    };
    return () => es.close();
  }, [orderId]);

  async function handleCancel() {
    if (!order) return;
    setCancelling(true);
    setError(null);
    try {
      const res = await api.cancelOrder(order.id);
      setOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel order.");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="min-h-screen">
      <NavHeader userEmail={profile?.email} userCity={profile?.city} />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <Link
          href="/orders"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium"
          style={{ color: "var(--ink-muted)" }}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to orders
        </Link>

        {loading ? (
          <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
            Loading order...
          </p>
        ) : !order ? (
          <p className="text-sm" style={{ color: "var(--chili)" }}>
            {error ?? "Order not found."}
          </p>
        ) : (
          <div className="space-y-5">
            <div
              className="rounded-xl border p-5"
              style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
            >
              <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold">{order.restaurant_name}</h1>
                  <p className="mt-0.5 text-xs font-mono" style={{ color: "var(--ink-muted)" }}>
                    #{order.id.slice(0, 8)}
                  </p>
                </div>
                <span className="text-xl font-bold tabular-nums">₹{order.total}</span>
              </div>

              <OrderTracker status={order.status} />

              {order.can_cancel && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancel}
                  className="mt-5 rounded-lg border px-4 py-2 text-sm font-bold disabled:opacity-50"
                  style={{ borderColor: "var(--chili)", color: "var(--chili)" }}
                >
                  {cancelling ? "Cancelling..." : "Cancel order"}
                </button>
              )}

              {error && (
                <p className="mt-3 text-xs font-medium" style={{ color: "var(--chili)" }}>
                  {error}
                </p>
              )}
            </div>

            <div
              className="rounded-xl border p-5"
              style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
            >
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
                Items
              </h2>
              <ul className="space-y-2">
                {order.items.map((item) => (
                  <li key={item.dish_id} className="flex items-center justify-between text-sm">
                    <span>
                      {item.quantity}× {item.name}
                    </span>
                    <span className="font-medium tabular-nums">₹{item.line_total}</span>
                  </li>
                ))}
              </ul>
              <div
                className="mt-3 flex items-center justify-between border-t pt-3 font-bold"
                style={{ borderColor: "var(--border)" }}
              >
                <span>Total</span>
                <span className="tabular-nums">₹{order.total}</span>
              </div>
              {order.address && (
                <p className="mt-3 text-xs" style={{ color: "var(--ink-muted)" }}>
                  Delivering to: {order.address}
                </p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
