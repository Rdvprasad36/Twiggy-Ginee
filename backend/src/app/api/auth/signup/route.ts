import { z } from "zod";
import { buildSessionCookie, signupUser } from "@/core/auth";
import { checkRateLimit, getClientIp } from "@/core/ratelimit";
import { DIETS } from "@/core/types";
import { jsonError, jsonOk } from "@/lib/http";

const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  city: z.string().min(2).max(60),
  address: z.string().max(240).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  diet: z.enum(DIETS).optional().default("nonveg"),
  allergens: z.array(z.string().min(1).max(40)).optional().default([]),
  budget: z.number().int().positive().max(100000).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`signup:${ip}`, 10, 3600);
    if (!rl.allowed) {
      return jsonError("RATE_LIMITED", "Too many signup attempts. Try again later.", 429, {
        retry_after_seconds: rl.retryAfterSeconds,
      });
    }

    const body = await request.json().catch(() => null);
    const parsed = SignupSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid input.", 400);
    }

    const { user, token } = await signupUser(parsed.data);
    return jsonOk(
      { user },
      {
        status: 201,
        headers: { "Set-Cookie": buildSessionCookie(token) },
      }
    );
  } catch (err: unknown) {
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      return jsonError("EMAIL_EXISTS", "An account with this email already exists.", 409);
    }
    console.error("Signup error:", err);
    return jsonError("INTERNAL_ERROR", "Could not create account.", 500);
  }
}
