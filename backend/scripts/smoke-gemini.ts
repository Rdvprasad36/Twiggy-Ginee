import fs from "node:fs";
import path from "node:path";
import { google } from "@ai-sdk/google";
import { generateText } from "ai";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

async function main() {
  loadEnvLocal();
  const modelId = (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    console.error("ERROR: GOOGLE_GENERATIVE_AI_API_KEY is missing in backend/.env.local");
    process.exit(1);
  }
  const started = Date.now();
  const res = await generateText({
    model: google(modelId),
    prompt: "Reply with the single word OK.",
  });
  console.log(
    JSON.stringify(
      {
        model: modelId,
        text: res.text.trim(),
        ms: Date.now() - started,
        usage: res.usage,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("Gemini smoke check failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
