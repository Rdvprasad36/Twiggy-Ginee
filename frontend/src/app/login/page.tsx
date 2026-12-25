"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.login({ email, password });
      const params = new URLSearchParams(window.location.search);
      const next = params.get("next");
      if (next && (next.startsWith("/") || next.startsWith(window.location.origin))) {
        window.location.href = next;
      } else {
        router.push("/chat");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div
        className="rounded-2xl border p-6 shadow-sm"
        style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
      >
        <div className="mb-6">
          <h1 className="text-2xl font-bold">Welcome back</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
            Log in to Twiggy Genie.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border px-3 py-2 text-sm"
              style={{ borderColor: "var(--chili)", backgroundColor: "var(--chili-bg)", color: "var(--chili)" }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: "var(--leaf)" }}
          >
            {busy ? "Logging in..." : "Log in"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
          New to Twiggy Genie?{" "}
          <Link href="/signup" className="font-bold underline" style={{ color: "var(--leaf)" }}>
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
