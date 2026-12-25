import crypto from "node:crypto";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

const RegisterSchema = z.object({
  client_name: z.string().max(120).optional(),
  redirect_uris: z.array(z.string().url()).min(1).max(10),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("invalid_client_metadata", parsed.error.issues[0]?.message ?? "Invalid redirect_uris.", 400);
  }

  const clientId = `cl_${crypto.randomBytes(16).toString("base64url")}`;
  const sql = getSql();
  await sql`
    INSERT INTO oauth_clients (client_id, redirect_uris)
    VALUES (${clientId}, ${parsed.data.redirect_uris})
  `;

  return jsonOk(
    {
      client_id: clientId,
      client_name: parsed.data.client_name ?? "MCP Client",
      redirect_uris: parsed.data.redirect_uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    { status: 201 }
  );
}
