"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Copy, Check, KeyRound } from "lucide-react";
import { ALLERGENS, api, CITIES, type Diet, type UserProfile } from "@/lib/api";
import { NavHeader } from "@/components/nav-header";

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api
      .getProfile()
      .then((res) => {
        setProfile(res.profile);
        setCity(res.profile.city);
        setAddress(res.profile.address ?? "");
        setDiet(res.profile.diet);
        setAllergens(res.profile.allergens ?? []);
        setBudget(res.profile.budget != null ? String(res.profile.budget) : "");
      })
      .catch((err) => {
        if ((err as { status?: number }).status === 401) {
          router.push("/login");
        } else {
          setError(err instanceof Error ? err.message : "Failed to load profile.");
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  function toggleAllergen(a: string) {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setError(null);
    try {
      const res = await api.updateProfile({
        city,
        address: address.trim() || null,
        diet,
        allergens,
        budget: budget ? Math.floor(Number(budget)) : null,
      });
      setProfile(res.profile);
      setMsg("Profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  async function generateToken() {
    setError(null);
    try {
      const res = await api.createToken();
      setNewToken(res.token);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate token.");
    }
  }

  const mcpUrl = typeof window !== "undefined" ? `${window.location.origin}/mcp` : "/mcp";

  return (
    <div className="min-h-screen">
      <NavHeader userEmail={profile?.email} userCity={profile?.city} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <h1 className="text-2xl font-bold">Profile & Safety Preferences</h1>

        {loading ? (
          <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
            Loading profile...
          </p>
        ) : (
          <>
            <form
              onSubmit={save}
              className="space-y-4 rounded-xl border p-5"
              style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="city" className="mb-1 block text-sm font-medium">
                    City
                  </label>
                  <select
                    id="city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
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
                  <label htmlFor="diet" className="mb-1 block text-sm font-medium">
                    Diet
                  </label>
                  <select
                    id="diet"
                    value={diet}
                    onChange={(e) => setDiet(e.target.value as Diet)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                  >
                    <option value="veg">Vegetarian</option>
                    <option value="jain">Jain</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-vegetarian</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="address" className="mb-1 block text-sm font-medium">
                    Delivery address
                  </label>
                  <input
                    id="address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                  />
                </div>
                <div>
                  <label htmlFor="budget" className="mb-1 block text-sm font-medium">
                    Default budget (₹)
                  </label>
                  <input
                    id="budget"
                    type="number"
                    min={50}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm tabular-nums"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                  />
                </div>
              </div>

              <fieldset>
                <legend className="mb-1.5 text-sm font-medium">Blocked allergens</legend>
                <div className="flex flex-wrap gap-2">
                  {ALLERGENS.map((a) => {
                    const active = allergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleAllergen(a)}
                        className="rounded-full border px-3 py-1 text-xs font-medium"
                        style={{
                          backgroundColor: active ? "var(--chili-bg)" : "var(--surface)",
                          borderColor: active ? "var(--chili)" : "var(--border)",
                          color: active ? "var(--chili)" : "var(--ink)",
                        }}
                      >
                        {a.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {msg && <p className="text-sm font-medium" style={{ color: "var(--leaf)" }}>{msg}</p>}
              {error && <p className="text-sm font-medium" style={{ color: "var(--chili)" }}>{error}</p>}

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: "var(--leaf)" }}
              >
                {saving ? "Saving..." : "Save changes"}
              </button>
            </form>

            <section
              className="space-y-3 rounded-xl border p-5"
              style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5" style={{ color: "var(--leaf)" }} aria-hidden="true" />
                <h2 className="text-lg font-bold">Connect an AI assistant (MCP)</h2>
              </div>
              <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
                Use this URL in Claude Desktop, Cursor, or MCP Inspector with a personal Bearer token.
              </p>
              <div
                className="rounded-lg border px-3 py-2 font-mono text-xs"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
              >
                {mcpUrl}
              </div>

              <button
                type="button"
                onClick={generateToken}
                className="rounded-lg border px-4 py-2 text-sm font-bold"
                style={{ borderColor: "var(--leaf)", color: "var(--leaf)" }}
              >
                Generate personal token
              </button>

              {newToken && (
                <div
                  className="space-y-2 rounded-lg border p-3"
                  style={{ borderColor: "var(--turmeric)", backgroundColor: "var(--turmeric-bg)" }}
                >
                  <p className="text-xs font-bold" style={{ color: "var(--turmeric-ink)" }}>
                    Copy this token now — it will not be shown again.
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 overflow-x-auto rounded bg-black/5 px-2 py-1 text-xs">
                      {newToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(newToken);
                        setCopied(true);
                      }}
                      className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-bold text-white"
                      style={{ backgroundColor: "var(--leaf)" }}
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
