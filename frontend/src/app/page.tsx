import Link from "next/link";
import { ShieldCheck, Sparkles, UtensilsCrossed } from "lucide-react";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-6 py-16 text-center">
      <div
        className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl text-xl font-bold text-white shadow-sm"
        style={{ backgroundColor: "var(--leaf)" }}
      >
        TG
      </div>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        Order food safely with Twiggy Genie
      </h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed" style={{ color: "var(--ink-muted)" }}>
        Chat naturally with Genie or connect Claude, ChatGPT, or Cursor over MCP. Diet rules, allergen checks, open hours, and order confirmation are enforced in code—never left to chance.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/chat"
          className="rounded-xl px-6 py-3 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
          style={{ backgroundColor: "var(--leaf)" }}
        >
          Open Genie Chat
        </Link>
        <Link
          href="/signup"
          className="rounded-xl border px-6 py-3 text-sm font-bold transition-opacity hover:opacity-80"
          style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-elevated)" }}
        >
          Create Account
        </Link>
        <Link
          href="/login"
          className="rounded-xl px-4 py-3 text-sm font-medium underline underline-offset-4"
          style={{ color: "var(--ink-muted)" }}
        >
          Log in
        </Link>
      </div>

      <div className="mt-14 grid w-full gap-4 text-left sm:grid-cols-3">
        {[
          {
            icon: ShieldCheck,
            title: "Code-level guardrails",
            desc: "Diet, allergens, budget, and open hours are verified on add, preview, and place.",
          },
          {
            icon: Sparkles,
            title: "MCP-native",
            desc: "8 typed tools at /mcp with per-user bearer auth and OAuth 2.1 for AI assistants.",
          },
          {
            icon: UtensilsCrossed,
            title: "Explicit confirmation",
            desc: "Every order requires a single-use preview confirmation id and a clear yes.",
          },
        ].map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-xl border p-4"
            style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
          >
            <Icon className="mb-2 h-5 w-5" style={{ color: "var(--leaf)" }} aria-hidden="true" />
            <h2 className="text-sm font-bold">{title}</h2>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--ink-muted)" }}>
              {desc}
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
