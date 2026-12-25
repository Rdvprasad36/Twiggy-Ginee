import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/core/auth";
import type { UserProfile } from "@/core/types";

export function jsonOk(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, { status: init?.status ?? 200, headers: init?.headers });
}

export function jsonError(code: string, message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json(
    { error: { code, message, ...(extra ?? {}) } },
    { status }
  );
}

export async function requireUser(
  request: Request
): Promise<{ user: UserProfile } | { response: NextResponse }> {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return {
      response: jsonError(
        "UNAUTHORIZED",
        "Authentication required. Provide a valid session cookie or Bearer token.",
        401
      ),
    };
  }
  return { user };
}
