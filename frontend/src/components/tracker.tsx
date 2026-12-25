"use client";

import type { OrderStatus } from "@/lib/api";
import { CheckCircle2, Clock, PackageCheck, Truck, XCircle } from "lucide-react";

const STEPS: { key: OrderStatus; label: string; icon: typeof Clock }[] = [
  { key: "PLACED", label: "Placed", icon: Clock },
  { key: "ACCEPTED", label: "Accepted", icon: CheckCircle2 },
  { key: "PREPARING", label: "Preparing", icon: PackageCheck },
  { key: "OUT_FOR_DELIVERY", label: "On the way", icon: Truck },
  { key: "DELIVERED", label: "Delivered", icon: CheckCircle2 },
];

export function OrderTracker({ status }: { status: OrderStatus }) {
  if (status === "CANCELLED") {
    return (
      <div
        className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium"
        style={{
          borderColor: "var(--chili)",
          backgroundColor: "var(--chili-bg)",
          color: "var(--chili)",
        }}
      >
        <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Order cancelled</span>
      </div>
    );
  }

  const activeIdx = STEPS.findIndex((s) => s.key === status);

  return (
    <ol className="space-y-2.5" aria-label="Order progress">
      {STEPS.map((step, idx) => {
        const done = idx <= activeIdx;
        const current = idx === activeIdx;
        const Icon = step.icon;
        return (
          <li key={step.key} className="flex items-center gap-3">
            <span
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs"
              style={{
                backgroundColor: done ? "var(--leaf)" : "transparent",
                borderColor: done ? "var(--leaf)" : "var(--border)",
                color: done ? "#FFFFFF" : "var(--ink-muted)",
              }}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span
              className={`text-sm ${current ? "font-bold" : "font-medium"}`}
              style={{ color: done ? "var(--ink)" : "var(--ink-muted)" }}
            >
              {step.label}
              {current && (
                <span
                  className="ml-2 rounded-full px-2 py-0.5 text-[11px] font-medium"
                  style={{ backgroundColor: "var(--surface-muted)", color: "var(--leaf)" }}
                >
                  Now
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
