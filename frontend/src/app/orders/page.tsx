"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, type OrderRecord, type UserProfile } from "@/lib/api";
import { NavHeader } from "@/components/nav-header";

export default function OrdersPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getProfile(), api.listOrders()])
      .then(([p, o]) => {
        setProfile(p.profile);
        setOrders(o.orders);
      })
      .catch((err) => {
        if ((err as { status?: number }).status === 401) {
          router.push("/login");
        } else {
          setError(err instanceof Error ? err.message : "Could not load orders.");
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  return (
    <div className="min-h-screen">
      <NavHeader userEmail={profile?.email} userCity={profile?.city} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-bold">Your Orders</h1>

        {loading ? (
          <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
            Loading orders...
          </p>
        ) : error ? (
          <p className="text-sm" style={{ color: "var(--chili)" }}>
            {error}
          </p>
        ) : orders.length === 0 ? (
          <div
            className="rounded-xl border p-8 text-center"
            style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
          >
            <p className="text-sm font-medium">No orders yet.</p>
            <Link
              href="/chat"
              className="mt-3 inline-block rounded-lg px-4 py-2 text-sm font-bold text-white"
              style={{ backgroundColor: "var(--leaf)" }}
            >
              Order with Genie
            </Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {orders.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/orders/${order.id}`}
                  className="block rounded-xl border p-4 transition-colors hover:opacity-90"
                  style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold">{order.restaurant_name}</p>
                      <p className="mt-0.5 text-xs" style={{ color: "var(--ink-muted)" }}>
                        {order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold tabular-nums">₹{order.total}</p>
                      <span
                        className="mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor:
                            order.status === "CANCELLED" ? "var(--chili-bg)" : "var(--surface-muted)",
                          color: order.status === "CANCELLED" ? "var(--chili)" : "var(--leaf)",
                        }}
                      >
                        {order.status.replace(/_/g, " ")}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
