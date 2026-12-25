import crypto from "node:crypto";
import { getSql } from "@/lib/db";
import { getAuthenticatedUser } from "@/core/auth";
import { getAppUrl, sha256Hex } from "@/lib/crypto";
import { jsonError } from "@/lib/http";
import { NextResponse } from "next/server";

/**
 * OAuth 2.1 authorization endpoint with PKCE (S256).
 * If user is not logged in, redirects to frontend /login.
 * If user clicks approve via POST, issues a short-lived authorization code and redirects back.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const clientId = searchParams.get("client_id") ?? "";
  const redirectUri = searchParams.get("redirect_uri") ?? "";
  const state = searchParams.get("state") ?? "";
  const codeChallenge = searchParams.get("code_challenge") ?? "";
  const codeChallengeMethod = searchParams.get("code_challenge_method") ?? "S256";
  const responseType = searchParams.get("response_type") ?? "";

  if (responseType !== "code" || !clientId || !redirectUri || !codeChallenge || codeChallengeMethod !== "S256") {
    return jsonError("invalid_request", "Missing required OAuth 2.1 PKCE parameters.", 400);
  }

  const sql = getSql();
  const clients = (await sql`
    SELECT client_id, redirect_uris FROM oauth_clients WHERE client_id = ${clientId} LIMIT 1
  `) as { client_id: string; redirect_uris: string[] }[];
  if (!clients[0] || !clients[0].redirect_uris.includes(redirectUri)) {
    return jsonError("invalid_client", "Unknown client_id or unregistered redirect_uri.", 400);
  }

  const appUrl = getAppUrl();
  const user = await getAuthenticatedUser(request);
  if (!user) {
    const loginUrl = new URL(`${appUrl}/login`);
    loginUrl.searchParams.set("next", request.url);
    return NextResponse.redirect(loginUrl);
  }

  const consentUrl = new URL(`${appUrl}/consent`);
  consentUrl.searchParams.set("client_id", clientId);
  consentUrl.searchParams.set("redirect_uri", redirectUri);
  consentUrl.searchParams.set("state", state);
  consentUrl.searchParams.set("code_challenge", codeChallenge);
  return NextResponse.redirect(consentUrl);
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return jsonError("UNAUTHORIZED", "Please log in first.", 401);
  }

  const body = (await request.json().catch(() => null)) as {
    client_id?: string;
    redirect_uri?: string;
    state?: string;
    code_challenge?: string;
    approve?: boolean;
  } | null;

  if (!body?.client_id || !body.redirect_uri || !body.code_challenge) {
    return jsonError("invalid_request", "Missing required fields.", 400);
  }

  const sql = getSql();
  const clients = (await sql`
    SELECT client_id, redirect_uris FROM oauth_clients WHERE client_id = ${body.client_id} LIMIT 1
  `) as { client_id: string; redirect_uris: string[] }[];
  if (!clients[0] || !clients[0].redirect_uris.includes(body.redirect_uri)) {
    return jsonError("invalid_client", "Unknown client_id or redirect_uri.", 400);
  }

  const target = new URL(body.redirect_uri);
  if (!body.approve) {
    target.searchParams.set("error", "access_denied");
    if (body.state) target.searchParams.set("state", body.state);
    return NextResponse.json({ redirect_to: target.toString() });
  }

  const code = `ac_${crypto.randomBytes(24).toString("base64url")}`;
  const codeHash = sha256Hex(code);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  await sql`
    INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, expires_at)
    VALUES (${codeHash}, ${body.client_id}, ${user.id}::uuid, ${body.redirect_uri}, ${body.code_challenge}, ${expiresAt}::timestamptz)
  `;

  target.searchParams.set("code", code);
  if (body.state) target.searchParams.set("state", body.state);
  return NextResponse.json({ redirect_to: target.toString() });
}
