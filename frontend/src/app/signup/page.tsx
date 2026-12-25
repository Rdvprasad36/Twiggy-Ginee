"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ALLERGENS, api, CITIES, type Diet } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState<string>("400");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function toggleAllergen(a: string) {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.signup({
        email,
        password,
        city,
        address: address.trim() || undefined,
        diet,
        allergens,
        budget: budget ? Math.floor(Number(budget)) : null,
      });
      router.push("/chat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-4 py-10">
      <div
        className="grid w-full overflow-hidden rounded-3xl border shadow-[0_14px_40px_rgba(252,128,25,0.12)] lg:grid-cols-5"
        style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
      >
        <div className="relative hidden lg:col-span-2 lg:block">
          <img
            src="/images/auth-food.jpg"
            alt="Freshly cooked paneer butter masala and butter naan"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
          <div className="absolute bottom-6 left-6 right-6 text-white">
            <p className="text-xl font-bold" style={{ fontFamily: "var(--font-display)" }}>
              Eat what you love, safely.
            </p>
            <p className="mt-1 text-xs text-white/85">
              Set your diet & allergens once—Genie and every MCP assistant obey them strictly.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 lg:col-span-3">
          <Link href="/" className="mb-5 inline-flex items-center gap-2.5">
            <img
              src="/images/logo.svg"
              alt="Twiggy Genie logo"
              className="h-9 w-9 rounded-xl object-cover shadow-sm"
            />
            <span className="text-lg font-bold" style={{ fontFamily: "var(--font-display)" }}>
              Twiggy <span style={{ color: "var(--brand)" }}>Genie</span>
            </span>
          </Link>

          <h1 className="text-2xl font-bold">Create your profile</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
            Your diet and allergens are enforced in code on every order.
          </p>

          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="email" className="mb-1 block text-sm font-semibold">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border px-3.5 py-2 text-sm"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                />
              </div>
              <div>
                <label htmlFor="password" className="mb-1 block text-sm font-semibold">
                  Password (min 8)
                </label>
                <input
                  id="password"
                  type="password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border px-3.5 py-2 text-sm"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="city" className="mb-1 block text-sm font-semibold">
                  City
                </label>
                <select
                  id="city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border px-3.5 py-2 text-sm"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="diet" className="mb-1 block text-sm font-semibold">
                  Diet
                </label>
                <select
                  id="diet"
                  value={diet}
                  onChange={(e) => setDiet(e.target.value as Diet)}
                  className="w-full rounded-xl border px-3.5 py-2 text-sm"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                >
                  <option value="veg">Vegetarian</option>
                  <option value="jain">Jain (veg + jain-friendly)</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="nonveg">Non-vegetarian</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="address" className="mb-1 block text-sm font-semibold">
                  Delivery address
                </label>
                <input
                  id="address"
                  type="text"
                  placeholder="e.g. Indiranagar 100ft Rd"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border px-3.5 py-2 text-sm"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                />
              </div>
              <div>
                <label htmlFor="budget" className="mb-1 block text-sm font-semibold">
                  Budget (₹)
                </label>
                <input
                  id="budget"
                  type="number"
                  min={50}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full rounded-xl border px-3.5 py-2 text-sm tabular-nums"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                />
              </div>
            </div>

            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold">Allergens to block</legend>
              <div className="flex flex-wrap gap-2">
                {ALLERGENS.map((a) => {
                  const selected = allergens.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleAllergen(a)}
                      className="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                      style={{
                        backgroundColor: selected ? "var(--chili-bg)" : "var(--surface)",
                        borderColor: selected ? "var(--chili)" : "var(--border)",
                        color: selected ? "var(--chili)" : "var(--ink)",
                      }}
                    >
                      {a.replace("_", " ")}
                    </button>
                  );
                })}
              </div>
            </fieldset>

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
              {busy ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
            Already have an account?{" "}
            <Link href="/login" className="font-bold underline" style={{ color: "var(--brand)" }}>
              Log in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
