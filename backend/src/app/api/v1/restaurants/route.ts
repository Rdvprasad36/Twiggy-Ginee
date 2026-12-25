import { searchRestaurants } from "@/core/search";
import { DIETS, type Diet } from "@/core/types";
import { jsonError, jsonOk, requireUser } from "@/lib/http";

function parseOptionalInt(val: string | null): number | undefined {
  if (!val) return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? Math.floor(n) : undefined;
}

function parseOptionalFloat(val: string | null): number | undefined {
  if (!val) return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawDiet = searchParams.get("diet");
  let diet: Diet | undefined;
  if (rawDiet) {
    if (!(DIETS as readonly string[]).includes(rawDiet)) {
      return jsonError("VALIDATION_ERROR", `Invalid diet '${rawDiet}'.`, 400);
    }
    diet = rawDiet as Diet;
  }

  const allergensParam = searchParams.get("allergens");
  const allergens = allergensParam
    ? allergensParam.split(",").map((s) => s.trim()).filter(Boolean)
    : undefined;

  const result = await searchRestaurants(auth.user, {
    query: searchParams.get("q") ?? searchParams.get("query") ?? undefined,
    city: searchParams.get("city") ?? undefined,
    cuisine: searchParams.get("cuisine") ?? undefined,
    diet,
    allergens,
    max_price: parseOptionalInt(searchParams.get("max_price")),
    min_rating: parseOptionalFloat(searchParams.get("min_rating")),
    max_eta_minutes: parseOptionalInt(searchParams.get("max_eta_minutes")),
    min_spice: parseOptionalInt(searchParams.get("min_spice")),
    max_spice: parseOptionalInt(searchParams.get("max_spice")),
    open_only: searchParams.get("open_only") === "true",
    limit: parseOptionalInt(searchParams.get("limit")),
  });

  return jsonOk(result);
}
