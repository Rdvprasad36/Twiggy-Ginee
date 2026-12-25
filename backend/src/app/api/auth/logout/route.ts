import { buildClearSessionCookie, extractCookieToken, revokeToken } from "@/core/auth";
import { jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  const token = extractCookieToken(request);
  if (token) {
    await revokeToken(token).catch(() => undefined);
  }
  return jsonOk(
    { ok: true },
    { headers: { "Set-Cookie": buildClearSessionCookie() } }
  );
}
