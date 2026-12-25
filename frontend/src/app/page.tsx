import Link from "next/link";
import { ArrowRight, Clock, ShieldCheck, Sparkles, UtensilsCrossed } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen">
      {/* Top bar */}
      <header
        className="border-b px-4 py-3"
        style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/images/logo.svg"
              alt="Twiggy Genie logo"
              className="h-9 w-9 rounded-xl object-cover shadow-sm"
            />
            <span className="text-xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
              Twiggy <span style={{ color: "var(--brand)" }}>Genie</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-full px-4 py-2 text-sm font-semibold transition-opacity hover:opacity-80"
              style={{ color: "var(--ink)" }}
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="rounded-full px-4 py-2 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--brand)" }}
            >
              Sign up
            </Link>
          </div>
        </div>
      </header>

      {/* Hero section */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 lg:grid-cols-2 lg:py-16">
        <div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide"
            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            AI food ordering over MCP
          </span>

          <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Crave it. Say it.{" "}
            <span style={{ color: "var(--brand)" }}>Delivered safely.</span>
          </h1>

          <p className="mt-4 max-w-lg text-base leading-relaxed" style={{ color: "var(--ink-muted)" }}>
            Order from 120 restaurants and 3,000 dishes across 6 Indian cities using Genie chat or Claude, ChatGPT, and Cursor over MCP. Diet, allergen, budget, and confirmation checks are enforced in code—every single time.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/chat"
              className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-md transition-transform hover:-translate-y-0.5 hover:opacity-95"
              style={{ backgroundColor: "var(--brand)" }}
            >
              Order with Genie
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/signup"
              className="rounded-full border px-6 py-3 text-sm font-bold transition-colors hover:opacity-85"
              style={{ borderColor: "var(--brand)", color: "var(--brand)", backgroundColor: "var(--surface-elevated)" }}
            >
              Create free account
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap gap-6 text-sm">
            <div>
              <p className="text-2xl font-bold tabular-nums" style={{ color: "var(--brand)" }}>120</p>
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>Restaurants</p>
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums" style={{ color: "var(--brand)" }}>3,000</p>
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>Dishes</p>
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums" style={{ color: "var(--leaf)" }}>40/40</p>
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>Evals passed</p>
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums" style={{ color: "var(--leaf)" }}>0</p>
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>Safety violations</p>
            </div>
          </div>
        </div>

        <div className="relative">
          <div
            className="overflow-hidden rounded-3xl border shadow-[0_18px_50px_rgba(252,128,25,0.18)]"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-elevated)" }}
          >
            <img
              src="/images/hero-food.jpg"
              alt="Fresh Indian food feast with masala dosa, vada, and chutneys"
              className="h-[340px] w-full object-cover sm:h-[420px]"
            />
          </div>
          <div
            className="absolute -bottom-4 left-4 right-4 flex items-center justify-between rounded-2xl border px-4 py-3 shadow-lg sm:left-6 sm:right-auto sm:min-w-[280px]"
            style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
          >
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl"
                style={{ backgroundColor: "var(--leaf-soft)", color: "var(--leaf)" }}
              >
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold">Guardrails active</p>
                <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  Veg · Jain · Allergen-safe
                </p>
              </div>
            </div>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold"
              style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              Live ETA
            </span>
          </div>
        </div>
      </section>

      {/* Feature cards */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              tint: "var(--leaf-soft)",
              color: "var(--leaf)",
              title: "Code-level guardrails",
              desc: "Diet, allergens, budget, and open hours are verified on add, preview, and place—never left to the prompt alone.",
            },
            {
              icon: Sparkles,
              tint: "var(--brand-soft)",
              color: "var(--brand)",
              title: "MCP & OAuth 2.1 native",
              desc: "8 typed tools at /mcp with per-user bearer auth, dynamic client registration, and PKCE for AI assistants.",
            },
            {
              icon: UtensilsCrossed,
              tint: "var(--turmeric-bg)",
              color: "var(--turmeric-ink)",
              title: "Explicit confirmation",
              desc: "Every order needs an unexpired, single-use confirmation ID from preview plus a clear yes (and a second yes above ₹2,000).",
            },
          ].map(({ icon: Icon, tint, color, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border p-5 shadow-sm transition-transform hover:-translate-y-0.5"
              style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
            >
              <span
                className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl"
                style={{ backgroundColor: tint, color }}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-bold">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                {desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
