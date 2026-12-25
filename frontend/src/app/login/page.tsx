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
    <main className="mx-auto flex min-h-screen max-w-4xl items-center justify-center px-4 py-10">
      <div
        className="grid w-full overflow-hidden rounded-3xl border shadow-[0_14px_40px_rgba(252,128,25,0.12)] md:grid-cols-2"
        style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
      >
        <div className="relative hidden md:block">
          <img
            src="/images/auth-food.jpg"
            alt="Warm bowl of paneer butter masala and fresh butter naan"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent" />
          <div className="absolute bottom-6 left-6 right-6 text-white">
            <p className="text-xl font-bold" style={{ fontFamily: "var(--font-display)" }}>
              Good food, zero guesswork.
            </p>
            <p className="mt-1 text-xs text-white/85">
              Your diet, allergens, and budget stay enforced on every single order.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <Link href="/" className="mb-6 inline-flex items-center gap-2.5">
            <img
              src="/images/logo.svg"
              alt="Twiggy Genie logo"
              className="h-9 w-9 rounded-xl object-cover shadow-sm"
            />
            <span className="text-lg font-bold" style={{ fontFamily: "var(--font-display)" }}>
              Twiggy <span style={{ color: "var(--brand)" }}>Genie</span>
            </span>
          </Link>

          <div className="mb-6">
            <h1 className="text-2xl font-bold">Welcome back</h1>
            <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
              Log in to start ordering with Genie.
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1 block text-sm font-semibold">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-1 block text-sm font-semibold">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: "var(--chili)", backgroundColor: "var(--chili-bg)", color: "var(--chili)" }}
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full px-4 py-3 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: "var(--brand)" }}
            >
              {busy ? "Logging in..." : "Log in"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
            New to Twiggy Genie?{" "}
            <Link href="/signup" className="font-bold underline" style={{ color: "var(--brand)" }}>
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
