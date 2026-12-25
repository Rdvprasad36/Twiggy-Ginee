import { z } from "zod";
import { buildSessionCookie, loginUser } from "@/core/auth";
import { checkRateLimit, getClientIp } from "@/core/ratelimit";
import { jsonError, jsonOk } from "@/lib/http";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`login:${ip}`, 20, 900);
    if (!rl.allowed) {
      return jsonError("RATE_LIMITED", "Too many login attempts. Try again later.", 429, {
        retry_after_seconds: rl.retryAfterSeconds,
      });
    }

    const body = await request.json().catch(() => null);
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("VALIDATION_ERROR", "Valid email and password are required.", 400);
    }

    const res = await loginUser(parsed.data.email, parsed.data.password);
    if (!res) {
      return jsonError("INVALID_CREDENTIALS", "Incorrect email or password.", 401);
    }

    return jsonOk(
      { user: res.user },
      { headers: { "Set-Cookie": buildSessionCookie(res.token) } }
    );
  } catch (err) {
    console.error("Login error:", err);
    return jsonError("INTERNAL_ERROR", "Could not log in.", 500);
  }
}
