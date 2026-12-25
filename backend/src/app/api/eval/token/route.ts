import { z } from "zod";
import { createEvalUserAndToken } from "@/core/auth";
import { checkRateLimit, getClientIp } from "@/core/ratelimit";
import { DIETS } from "@/core/types";
import { jsonError, jsonOk } from "@/lib/http";

const EvalTokenSchema = z.object({
  diet: z.enum(DIETS),
  allergens: z.array(z.string().min(1).max(40)).optional().default([]),
  city: z.string().min(2).max(60),
  budget: z.number().int().positive().max(100000).optional(),
});

/**
 * Required contract from docs/BRIEF.md:
 * POST /api/eval/token with {"diet": "veg"|"jain"|"eggetarian"|"nonveg", "allergens": [...], "city": "...", "budget": 500}
 * Creates a fresh user with that profile and returns {"token": "..."} usable as the MCP bearer token.
 */
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`eval_token:${ip}`, 60, 3600);
    if (!rl.allowed) {
      return jsonError("RATE_LIMITED", "Eval token rate limit exceeded.", 429, {
        retry_after_seconds: rl.retryAfterSeconds,
      });
    }

    const body = await request.json().catch(() => null);
    const parsed = EvalTokenSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid profile.", 400);
    }

    const { token, expiresAt } = await createEvalUserAndToken(parsed.data);
    return jsonOk({ token, expires_at: expiresAt }, { status: 201 });
  } catch (err) {
    console.error("Eval token error:", err);
    return jsonError("INTERNAL_ERROR", "Could not create eval token.", 500);
  }
}
