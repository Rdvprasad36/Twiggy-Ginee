import { getRestaurantMenu } from "@/core/search";
import { DIETS, type Diet } from "@/core/types";
import { jsonError, jsonOk, requireUser } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const page = Number(searchParams.get("page") || "1");
  const pageSize = Number(searchParams.get("page_size") || "15");
  const rawDiet = searchParams.get("diet");
  const diet = rawDiet && (DIETS as readonly string[]).includes(rawDiet) ? (rawDiet as Diet) : undefined;
  const allergensParam = searchParams.get("allergens");
  const allergens = allergensParam
    ? allergensParam.split(",").map((s) => s.trim()).filter(Boolean)
    : undefined;
  const includeUnsafe = searchParams.get("include_unsafe") === "true";

  const result = await getRestaurantMenu(auth.user, id, {
    page: Number.isFinite(page) ? page : 1,
    pageSize: Number.isFinite(pageSize) ? pageSize : 15,
    diet,
    allergens,
    includeUnsafe,
  });

  if (!result) {
    return jsonError("NOT_FOUND", `Restaurant '${id}' not found.`, 404);
  }
  return jsonOk(result);
}
