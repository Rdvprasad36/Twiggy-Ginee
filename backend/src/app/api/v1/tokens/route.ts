import { createPersonalToken } from "@/core/auth";
import { jsonOk, requireUser } from "@/lib/http";

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  const { token, expiresAt } = await createPersonalToken(auth.user.id);
  return jsonOk(
    {
      token,
      expires_at: expiresAt,
      note: "Save this token now. It will not be shown again.",
    },
    { status: 201 }
  );
}
