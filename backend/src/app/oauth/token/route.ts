import { getSql } from "@/lib/db";
import { issueToken, revokeToken } from "@/core/auth";
import { sha256Hex, verifyPkceS256 } from "@/lib/crypto";
import { jsonError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  let params: Record<string, string> = {};
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData();
    form.forEach((v, k) => {
      params[k] = String(v);
    });
  } else {
    params = (await request.json().catch(() => ({}))) as Record<string, string>;
  }

  const grantType = params.grant_type;
  const sql = getSql();

  if (grantType === "authorization_code") {
    const code = params.code ?? "";
    const clientId = params.client_id ?? "";
    const redirectUri = params.redirect_uri ?? "";
    const codeVerifier = params.code_verifier ?? "";
    if (!code || !clientId || !redirectUri || !codeVerifier) {
      return jsonError("invalid_request", "Missing code, client_id, redirect_uri, or code_verifier.", 400);
    }

    const codeHash = sha256Hex(code);
    const rows = (await sql`
      SELECT code_hash, client_id, user_id, redirect_uri, code_challenge, expires_at, used_at
      FROM oauth_codes
      WHERE code_hash = ${codeHash}
      LIMIT 1
    `) as {
      code_hash: string;
      client_id: string;
      user_id: string;
      redirect_uri: string;
      code_challenge: string;
      expires_at: string;
      used_at: string | null;
    }[];

    const row = rows[0];
    if (!row || row.used_at || row.client_id !== clientId || row.redirect_uri !== redirectUri) {
      return jsonError("invalid_grant", "Invalid or already used authorization code.", 400);
    }
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      return jsonError("invalid_grant", "Authorization code expired.", 400);
    }
    if (!verifyPkceS256(codeVerifier, row.code_challenge)) {
      return jsonError("invalid_grant", "PKCE code_verifier mismatch.", 400);
    }

    const consumed = (await sql`
      UPDATE oauth_codes SET used_at = now()
      WHERE code_hash = ${codeHash} AND used_at IS NULL
      RETURNING code_hash
    `) as { code_hash: string }[];
    if (consumed.length !== 1) {
      return jsonError("invalid_grant", "Authorization code already consumed.", 400);
    }

    const access = await issueToken(row.user_id, "oauth", 3600);
    const refresh = await issueToken(row.user_id, "refresh", 30 * 86400);

    return jsonOk({
      access_token: access.token,
      token_type: "Bearer",
      expires_in: 3600,
      refresh_token: refresh.token,
      scope: "mcp:tools",
    });
  }

  if (grantType === "refresh_token") {
    const refreshToken = params.refresh_token ?? "";
    if (!refreshToken) {
      return jsonError("invalid_request", "Missing refresh_token.", 400);
    }
    const tokenHash = sha256Hex(refreshToken);
    const rows = (await sql`
      SELECT user_id FROM api_tokens
      WHERE token_hash = ${tokenHash} AND kind = 'refresh' AND revoked_at IS NULL AND expires_at > now()
      LIMIT 1
    `) as { user_id: string }[];
    if (!rows[0]) {
      return jsonError("invalid_grant", "Invalid or expired refresh_token.", 400);
    }
    await revokeToken(refreshToken);
    const access = await issueToken(rows[0].user_id, "oauth", 3600);
    const nextRefresh = await issueToken(rows[0].user_id, "refresh", 30 * 86400);
    return jsonOk({
      access_token: access.token,
      token_type: "Bearer",
      expires_in: 3600,
      refresh_token: nextRefresh.token,
      scope: "mcp:tools",
    });
  }

  return jsonError("unsupported_grant_type", `Unsupported grant_type '${grantType}'.`, 400);
}
