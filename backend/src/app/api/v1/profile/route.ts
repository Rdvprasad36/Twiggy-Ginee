import { z } from "zod";
import { updateUserProfile } from "@/core/auth";
import { DIETS } from "@/core/types";
import { jsonError, jsonOk, requireUser } from "@/lib/http";

const UpdateProfileSchema = z.object({
  city: z.string().min(2).max(60).optional(),
  address: z.string().max(240).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  diet: z.enum(DIETS).optional(),
  allergens: z.array(z.string().min(1).max(40)).optional(),
  budget: z.number().int().positive().max(100000).nullable().optional(),
});

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;
  return jsonOk({ profile: auth.user });
}

export async function PUT(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = UpdateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid profile.", 400);
  }

  const updated = await updateUserProfile(auth.user.id, parsed.data);
  if (!updated) {
    return jsonError("NOT_FOUND", "User not found.", 404);
  }
  return jsonOk({ profile: updated });
}
