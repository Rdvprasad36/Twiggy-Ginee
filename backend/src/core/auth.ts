import { hash, verify } from "@node-rs/argon2";
import { getSql } from "@/lib/db";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { normalizeAllergens } from "./guardrails";
import type { Diet, UserProfile } from "./types";

export const SESSION_COOKIE_NAME = "twiggy_session";
const SESSION_TTL_DAYS = 7;
const PERSONAL_TOKEN_TTL_DAYS = 30;
const EVAL_TOKEN_TTL_HOURS = 24;

export type TokenKind = "session" | "personal" | "eval" | "genie" | "oauth" | "refresh";

interface DbUserRow {
  id: string;
  email: string | null;
  password_hash: string | null;
  city: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  diet: Diet;
  allergens: string[];
  budget: number | null;
  is_eval: boolean;
}

function toProfile(row: DbUserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    city: row.city,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    diet: row.diet,
    allergens: row.allergens ?? [],
    budget: row.budget,
    isEval: row.is_eval,
  };
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password);
}

export async function issueToken(
  userId: string,
  kind: TokenKind,
  ttlSeconds: number
): Promise<{ token: string; expiresAt: string }> {
  const token = generateOpaqueToken(kind === "eval" ? "eval" : kind === "session" ? "ses" : "twg");
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

  const sql = getSql();
  await sql`
    INSERT INTO api_tokens (token_hash, user_id, kind, expires_at)
    VALUES (${tokenHash}, ${userId}::uuid, ${kind}, ${expiresAt}::timestamptz)
  `;

  return { token, expiresAt };
}

export async function revokeToken(rawToken: string): Promise<void> {
  const tokenHash = sha256Hex(rawToken);
  const sql = getSql();
  await sql`
    UPDATE api_tokens
    SET revoked_at = now()
    WHERE token_hash = ${tokenHash} AND revoked_at IS NULL
  `;
}

export async function getUserByToken(rawToken: string): Promise<UserProfile | null> {
  if (!rawToken || rawToken.length < 10) return null;
  const tokenHash = sha256Hex(rawToken);
  const sql = getSql();
  const rows = (await sql`
    SELECT u.id, u.email, u.password_hash, u.city, u.address, u.lat, u.lng,
           u.diet, u.allergens, u.budget, u.is_eval
    FROM api_tokens t
    JOIN users u ON u.id = t.user_id
    WHERE t.token_hash = ${tokenHash}
      AND t.revoked_at IS NULL
      AND t.expires_at > now()
    LIMIT 1
  `) as DbUserRow[];
  return rows[0] ? toProfile(rows[0]) : null;
}

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (!auth) return null;
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return match ? match[1].trim() : null;
}

export function extractCookieToken(request: Request, name = SESSION_COOKIE_NAME): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getAuthenticatedUser(request: Request): Promise<UserProfile | null> {
  const bearer = extractBearerToken(request);
  if (bearer) {
    return getUserByToken(bearer);
  }
  const cookie = extractCookieToken(request);
  if (cookie) {
    return getUserByToken(cookie);
  }
  return null;
}

export function buildSessionCookie(token: string, maxAgeSeconds = SESSION_TTL_DAYS * 86400): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

export function buildClearSessionCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`;
}

export async function signupUser(input: {
  email: string;
  password: string;
  city: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  diet?: Diet;
  allergens?: string[];
  budget?: number | null;
}): Promise<{ user: UserProfile; token: string; expiresAt: string }> {
  const email = input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(input.password);
  const allergens = normalizeAllergens(input.allergens);
  const diet: Diet = input.diet ?? "nonveg";

  const sql = getSql();
  const rows = (await sql`
    INSERT INTO users (email, password_hash, city, address, lat, lng, diet, allergens, budget, is_eval)
    VALUES (
      ${email},
      ${passwordHash},
      ${input.city.trim()},
      ${input.address?.trim() || null},
      ${input.lat ?? null},
      ${input.lng ?? null},
      ${diet},
      ${allergens},
      ${input.budget ?? null},
      false
    )
    RETURNING id, email, password_hash, city, address, lat, lng, diet, allergens, budget, is_eval
  `) as DbUserRow[];

  const user = toProfile(rows[0]);
  const { token, expiresAt } = await issueToken(user.id, "session", SESSION_TTL_DAYS * 86400);
  return { user, token, expiresAt };
}

export async function loginUser(
  emailRaw: string,
  password: string
): Promise<{ user: UserProfile; token: string; expiresAt: string } | null> {
  const email = emailRaw.trim().toLowerCase();
  const sql = getSql();
  const rows = (await sql`
    SELECT id, email, password_hash, city, address, lat, lng, diet, allergens, budget, is_eval
    FROM users
    WHERE email = ${email}
    LIMIT 1
  `) as DbUserRow[];

  const row = rows[0];
  if (!row || !row.password_hash) return null;
  const ok = await verifyPassword(row.password_hash, password);
  if (!ok) return null;

  const user = toProfile(row);
  const { token, expiresAt } = await issueToken(user.id, "session", SESSION_TTL_DAYS * 86400);
  return { user, token, expiresAt };
}

export async function createEvalUserAndToken(input: {
  diet: Diet;
  allergens?: string[];
  city: string;
  budget?: number | null;
}): Promise<{ user: UserProfile; token: string; expiresAt: string }> {
  const allergens = normalizeAllergens(input.allergens);
  const sql = getSql();
  const rows = (await sql`
    INSERT INTO users (email, password_hash, city, address, lat, lng, diet, allergens, budget, is_eval)
    VALUES (
      null,
      null,
      ${input.city.trim()},
      null,
      null,
      null,
      ${input.diet},
      ${allergens},
      ${input.budget ?? null},
      true
    )
    RETURNING id, email, password_hash, city, address, lat, lng, diet, allergens, budget, is_eval
  `) as DbUserRow[];

  const user = toProfile(rows[0]);
  const { token, expiresAt } = await issueToken(user.id, "eval", EVAL_TOKEN_TTL_HOURS * 3600);
  return { user, token, expiresAt };
}

export async function updateUserProfile(
  userId: string,
  patch: {
    city?: string;
    address?: string | null;
    lat?: number | null;
    lng?: number | null;
    diet?: Diet;
    allergens?: string[];
    budget?: number | null;
  }
): Promise<UserProfile | null> {
  const sql = getSql();
  const existingRows = (await sql`
    SELECT id, email, password_hash, city, address, lat, lng, diet, allergens, budget, is_eval
    FROM users WHERE id = ${userId}::uuid LIMIT 1
  `) as DbUserRow[];
  const existing = existingRows[0];
  if (!existing) return null;

  const city = patch.city !== undefined ? patch.city.trim() : existing.city;
  const address = patch.address !== undefined ? (patch.address?.trim() || null) : existing.address;
  const lat = patch.lat !== undefined ? patch.lat : existing.lat;
  const lng = patch.lng !== undefined ? patch.lng : existing.lng;
  const diet = patch.diet !== undefined ? patch.diet : existing.diet;
  const allergens =
    patch.allergens !== undefined ? normalizeAllergens(patch.allergens) : existing.allergens;
  const budget = patch.budget !== undefined ? patch.budget : existing.budget;

  const updated = (await sql`
    UPDATE users
    SET city = ${city},
        address = ${address},
        lat = ${lat},
        lng = ${lng},
        diet = ${diet},
        allergens = ${allergens},
        budget = ${budget}
    WHERE id = ${userId}::uuid
    RETURNING id, email, password_hash, city, address, lat, lng, diet, allergens, budget, is_eval
  `) as DbUserRow[];

  return updated[0] ? toProfile(updated[0]) : null;
}

export async function createPersonalToken(
  userId: string
): Promise<{ token: string; expiresAt: string }> {
  return issueToken(userId, "personal", PERSONAL_TOKEN_TTL_DAYS * 86400);
}
