"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ShieldCheck } from "lucide-react";

function ConsentInner() {
  const search = useSearchParams();
  const clientId = search.get("client_id") ?? "";
  const redirectUri = search.get("redirect_uri") ?? "";
  const state = search.get("state") ?? "";
  const codeChallenge = search.get("code_challenge") ?? "";

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/oauth/authorize", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          state,
          code_challenge: codeChallenge,
          approve,
        }),
      });
      const data = (await res.json()) as { redirect_to?: string; error?: { message?: string } };
      if (!res.ok || !data.redirect_to) {
        throw new Error(data.error?.message || "Authorization failed.");
      }
      window.location.href = data.redirect_to;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authorization failed.");
      setBusy(false);
    }
  }

  return (
    <div
      className="w-full max-w-md rounded-2xl border p-6 shadow-sm"
      style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
    >
      <ShieldCheck className="mb-3 h-8 w-8" style={{ color: "var(--leaf)" }} aria-hidden="true" />
      <h1 className="text-xl font-bold">Authorize AI Assistant</h1>
      <p className="mt-2 text-sm" style={{ color: "var(--ink-muted)" }}>
        An MCP client wants to search restaurants, manage your cart, preview orders, and place confirmed orders on your behalf. Your diet and allergen rules will always apply.
      </p>
      <div
        className="mt-4 rounded-lg border px-3 py-2 text-xs font-mono break-all"
        style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
      >
        client_id: {clientId || "(missing)"}
      </div>

      {error && (
        <p className="mt-3 text-xs font-medium" style={{ color: "var(--chili)" }}>
          {error}
        </p>
      )}

      <div className="mt-6 flex gap-3">
        <button
          type="button"
          disabled={busy || !clientId}
          onClick={() => decide(true)}
          className="flex-1 rounded-lg px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: "var(--leaf)" }}
        >
          Allow access
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => decide(false)}
          className="flex-1 rounded-lg border px-4 py-2.5 text-sm font-bold disabled:opacity-50"
          style={{ borderColor: "var(--border)" }}
        >
          Deny
        </button>
      </div>
    </div>
  );
}

export default function ConsentPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <Suspense fallback={<p className="text-sm">Loading...</p>}>
        <ConsentInner />
      </Suspense>
    </main>
  );
}
