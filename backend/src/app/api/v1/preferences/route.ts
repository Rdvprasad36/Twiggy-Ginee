import { getUserPreferences } from "@/core/preferences";
import { jsonOk, requireUser } from "@/lib/http";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const prefs = await getUserPreferences(auth.user.id);
  return jsonOk(prefs);
}
