"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, AlertTriangle, CheckCircle2 } from "lucide-react";

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Searched restaurants",
  get_menu: "Checked menu",
  add_to_cart: "Updated cart",
  view_cart: "Checked cart",
  preview_order: "Prepared order preview",
  place_order: "Placed order",
  track_order: "Checked order status",
  cancel_order: "Cancelled order",
};

export interface ToolTraceItem {
  toolName: string;
  state?: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
}

export function ToolTraceRow({ item }: { item: ToolTraceItem }) {
  const [open, setOpen] = useState(false);
  const label = TOOL_LABELS[item.toolName] ?? item.toolName.replace(/_/g, " ");

  const outputObj = item.output as
    | { ok?: boolean; error?: { code?: string; message?: string } }
    | undefined;
  const blocked = Boolean(item.errorText) || outputObj?.ok === false;
  const blockReason = item.errorText ?? outputObj?.error?.message;

  return (
    <div
      className="my-1.5 rounded-lg border text-xs"
      style={{
        borderColor: blocked ? "var(--chili)" : "var(--border)",
        backgroundColor: blocked ? "var(--chili-bg)" : "var(--surface-muted)",
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left font-medium"
        aria-expanded={open}
      >
        <span className="flex items-center gap-1.5" style={{ color: blocked ? "var(--chili)" : "var(--ink)" }}>
          {blocked ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--leaf)" }} aria-hidden="true" />
          )}
          <span>{label}</span>
          {blocked && blockReason && (
            <span className="truncate font-normal opacity-90">— {blockReason}</span>
          )}
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          className="space-y-2 border-t px-2.5 py-2 font-mono text-[11px]"
          style={{ borderColor: "var(--border)", color: "var(--ink-muted)" }}
        >
          {item.input !== undefined && (
            <div>
              <div className="mb-0.5 font-sans text-[10px] font-bold uppercase tracking-wide">Input</div>
              <pre className="overflow-x-auto whitespace-pre-wrap break-all">
                {JSON.stringify(item.input, null, 2)}
              </pre>
            </div>
          )}
          {item.output !== undefined && (
            <div>
              <div className="mb-0.5 font-sans text-[10px] font-bold uppercase tracking-wide">Output</div>
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all">
                {JSON.stringify(item.output, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
