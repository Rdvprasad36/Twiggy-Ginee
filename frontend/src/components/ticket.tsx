"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { api, type Cart, type OrderRecord } from "@/lib/api";
import { DietMark } from "./diet-mark";

interface TicketProps {
  cart: Cart | null;
  loading?: boolean;
  onCartChange: (cart: Cart) => void;
  onOrderPlaced?: (order: OrderRecord) => void;
}

export function OrderTicket({ cart, loading, onCartChange, onOrderPlaced }: TicketProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationId, setConfirmationId] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [requiresHighValue, setRequiresHighValue] = useState(false);
  const [highValueStep, setHighValueStep] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  // Reset confirmation whenever cart changes
  useEffect(() => {
    setConfirmationId(null);
    setExpiresAt(null);
    setRequiresHighValue(false);
    setHighValueStep(false);
  }, [cart?.cart_hash]);

  // Countdown timer for confirmation id
  useEffect(() => {
    if (!expiresAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(left);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  async function updateQty(dishId: string, qty: number) {
    setBusy(true);
    setError(null);
    try {
      const res = await api.setCartItem({ dish_id: dishId, quantity: Math.max(0, qty) });
      onCartChange(res.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update item.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePreview() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.previewOrder();
      setConfirmationId(res.confirmation_id);
      setExpiresAt(res.expires_at);
      setRequiresHighValue(res.requires_high_value_ack);
      setHighValueStep(false);
      onCartChange(res.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not preview order.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePlace() {
    if (!confirmationId) return;
    if (requiresHighValue && !highValueStep) {
      setHighValueStep(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.placeOrder({
        confirmation_id: confirmationId,
        high_value_confirmed: requiresHighValue ? highValueStep : false,
      });
      setConfirmationId(null);
      setExpiresAt(null);
      setHighValueStep(false);
      const freshCart = await api.getCart();
      onCartChange(freshCart.cart);
      onOrderPlaced?.(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not place order.");
    } finally {
      setBusy(false);
    }
  }

  const isExpired = Boolean(confirmationId && expiresAt && secondsLeft === 0);
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <aside
      aria-label="Order ticket"
      className="flex h-full flex-col rounded-xl border p-4 shadow-sm"
      style={{
        backgroundColor: "var(--surface-elevated)",
        borderColor: confirmationId && !isExpired ? "var(--turmeric)" : "var(--border)",
      }}
    >
      <div className="mb-3 flex items-center justify-between border-b border-dashed pb-3" style={{ borderColor: "var(--border)" }}>
        <div>
          <h2 className="text-base font-bold tracking-tight">Kitchen Ticket</h2>
          <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
            {cart?.restaurant_name ? `${cart.restaurant_name}` : "No restaurant selected"}
          </p>
        </div>
        {confirmationId && !isExpired && (
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums"
            style={{ backgroundColor: "var(--turmeric-bg)", color: "var(--turmeric-ink)" }}
          >
            <Clock className="h-3 w-3" aria-hidden="true" />
            {mm}:{ss}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex-1 py-8 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
          Loading cart...
        </div>
      ) : !cart || cart.items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <ShoppingBag className="mb-2 h-8 w-8 opacity-30" aria-hidden="true" />
          <p className="text-sm font-medium">Your ticket is empty</p>
          <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
            Ask Genie for something tasty and safe.
          </p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3">
          {cart.restaurant_open_now === false && (
            <div
              className="rounded-lg border px-2.5 py-2 text-xs"
              style={{ borderColor: "var(--chili)", backgroundColor: "var(--chili-bg)", color: "var(--chili)" }}
            >
              Restaurant is closed right now{cart.restaurant_next_open ? ` — opens at ${cart.restaurant_next_open}` : ""}.
            </div>
          )}

          <ul className="flex-1 space-y-2.5 overflow-y-auto">
            {cart.items.map((item) => (
              <li
                key={item.dish_id}
                className="flex items-start justify-between gap-2 border-b pb-2.5 last:border-b-0"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <DietMark type={item.veg_type} jainFriendly={item.jain_friendly} />
                    <span className="truncate text-sm font-medium">{item.name}</span>
                  </div>
                  <div className="mt-0.5 text-xs tabular-nums" style={{ color: "var(--ink-muted)" }}>
                    ₹{item.unit_price} each · {item.dish_id}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-sm font-bold tabular-nums">₹{item.line_total}</span>
                  <div
                    className="inline-flex items-center rounded-md border"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                      aria-label={`Decrease quantity of ${item.name}`}
                      className="px-1.5 py-0.5 hover:opacity-75 disabled:opacity-40"
                    >
                      {item.quantity === 1 ? (
                        <Trash2 className="h-3 w-3" style={{ color: "var(--chili)" }} />
                      ) : (
                        <Minus className="h-3 w-3" />
                      )}
                    </button>
                    <span className="min-w-[20px] text-center text-xs font-bold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={busy || item.quantity >= 20}
                      onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                      aria-label={`Increase quantity of ${item.name}`}
                      className="px-1.5 py-0.5 hover:opacity-75 disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {cart.warnings.length > 0 && (
            <div
              className="space-y-1 rounded-lg border px-2.5 py-2 text-xs"
              style={{
                borderColor: "var(--turmeric)",
                backgroundColor: "var(--turmeric-bg)",
                color: "var(--turmeric-ink)",
              }}
            >
              {cart.warnings.map((w, i) => (
                <p key={i} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border px-2.5 py-2 text-xs"
              style={{ borderColor: "var(--chili)", backgroundColor: "var(--chili-bg)", color: "var(--chili)" }}
            >
              {error}
            </div>
          )}

          <div className="border-t border-dashed pt-3" style={{ borderColor: "var(--border)" }}>
            <div className="mb-3 flex items-baseline justify-between">
              <span className="text-sm font-medium" style={{ color: "var(--ink-muted)" }}>
                Total ({cart.item_count} {cart.item_count === 1 ? "item" : "items"})
              </span>
              <span className="text-xl font-bold tabular-nums">₹{cart.total}</span>
            </div>

            {isExpired ? (
              <button
                type="button"
                disabled={busy}
                onClick={handlePreview}
                className="w-full rounded-lg px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: "var(--leaf)" }}
              >
                Preview expired — Review again
              </button>
            ) : !confirmationId ? (
              <button
                type="button"
                disabled={busy || cart.restaurant_open_now === false}
                onClick={handlePreview}
                className="w-full rounded-lg px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: "var(--leaf)" }}
              >
                {busy ? "Checking guardrails..." : "Review & Preview Order"}
              </button>
            ) : (
              <div className="space-y-2">
                {highValueStep && (
                  <p
                    className="rounded-md px-2.5 py-1.5 text-xs font-bold"
                    style={{ backgroundColor: "var(--turmeric-bg)", color: "var(--turmeric-ink)" }}
                  >
                    Order is above ₹2,000. Click once more to confirm final placement.
                  </p>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePlace}
                  className="w-full rounded-lg px-4 py-2.5 text-sm font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--turmeric)",
                    color: "#15241C",
                  }}
                >
                  {busy
                    ? "Placing order..."
                    : highValueStep
                      ? `Confirm ₹${cart.total} (Final Yes)`
                      : requiresHighValue
                        ? `Yes, continue (above ₹2,000)`
                        : `Confirm & Place Order (₹${cart.total})`}
                </button>
              </div>
            )}

            <p className="mt-2 text-center text-[11px]" style={{ color: "var(--ink-muted)" }}>
              Diet: <strong>{cart.restrictions.diet}</strong>
              {cart.restrictions.allergens.length > 0 && ` · No ${cart.restrictions.allergens.join(", ")}`}
            </p>
          </div>
        </div>
      )}

      <div className="mt-3 border-t pt-2 text-center text-[11px]" style={{ borderColor: "var(--border)" }}>
        <Link href="/orders" className="underline underline-offset-2" style={{ color: "var(--leaf)" }}>
          View order history & tracking
        </Link>
      </div>
    </aside>
  );
}
