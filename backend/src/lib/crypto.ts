import crypto from "node:crypto";

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function generateOpaqueToken(prefix = "twg", bytes = 32): string {
  return `${prefix}_${crypto.randomBytes(bytes).toString("base64url")}`;
}

export function generateConfirmId(): string {
  return `cfm_${crypto.randomBytes(24).toString("base64url")}`;
}

export function verifyPkceS256(verifier: string, challenge: string): boolean {
  const computed = crypto
    .createHash("sha256")
    .update(verifier, "ascii")
    .digest("base64url");
  const a = Buffer.from(computed);
  const b = Buffer.from(challenge);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getSimSpeed(): number {
  const raw = Number(process.env.SIM_SPEED || "20");
  return Number.isFinite(raw) && raw > 0 ? raw : 20;
}

export function getConfirmTtlSeconds(): number {
  const raw = Number(process.env.CONFIRM_TTL_SECONDS || "300");
  return Number.isFinite(raw) && raw >= 30 ? Math.floor(raw) : 300;
}

export function getAppUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function getGeminiModel(): string {
  return (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();
}
