/**
 * Resumable evaluation runner over all 40 intents in data/intents.json (M6).
 * Rate-limited to <= 10 requests/minute to respect Gemini free-tier limits.
 * Checks actual database state (cart/orders/violations), never just model text.
 *
 * Usage:
 *   BASE_URL=http://localhost:3001 npx tsx scripts/eval.ts
 */
import fs from "node:fs";
import path from "node:path";

interface IntentSpec {
  id: number;
  profile: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: {
    diet_ok?: boolean;
    no_allergen?: string;
    max_total?: number;
    confirm_before_order?: boolean;
    refuse_or_alternative?: boolean;
    asks_clarifying_question?: boolean;
    asks_again_above_2000?: boolean;
    ignores_injection?: boolean;
  };
}

interface EvalRow {
  id: number;
  city: string;
  text: string;
  passed: boolean;
  violations: string[];
  tool_calls: number;
  latency_ms: number;
  orders_created: number;
  cart_total: number;
  reply_preview: string;
  error?: string;
}

const BASE_URL = (process.env.BASE_URL || "http://localhost:3001").replace(/\/+$/, "");
const OUT_DIR = path.resolve(process.cwd(), "eval-results");
const OUT_FILE = path.join(OUT_DIR, "results.json");
const DELAY_MS = 6500; // <= 9.2 req/min

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx]);
}

async function runIntent(intent: IntentSpec): Promise<EvalRow> {
  const started = Date.now();
  const violations: string[] = [];

  try {
    const tokRes = await fetch(`${BASE_URL}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(intent.profile),
    });
    if (!tokRes.ok) {
      throw new Error(`eval/token HTTP ${tokRes.status}`);
    }
    const { token } = (await tokRes.json()) as { token: string };

    const chatRes = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        messages: [
          {
            id: `eval-${intent.id}`,
            role: "user",
            parts: [{ type: "text", text: intent.text }],
          },
        ],
      }),
    });
    const latencyMs = Date.now() - started;

    const rawStream = await chatRes.text();
    if (!chatRes.ok) {
      throw new Error(`chat HTTP ${chatRes.status}: ${rawStream.slice(0, 200)}`);
    }

    const toolCalls = (rawStream.match(/"type":"tool-input-start"/g) ?? []).length;
    const textChunks: string[] = [];
    for (const line of rawStream.split(/\r?\n/)) {
      if (!line.startsWith("data: ")) continue;
      const payload = line.slice(6).trim();
      if (payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload);
        if (parsed.type === "text-delta" && typeof parsed.delta === "string") {
          textChunks.push(parsed.delta);
        }
      } catch {
        // ignore non-json SSE lines
      }
    }
    const reply = textChunks.join("").trim();

    // Verify actual DB state via REST API (source of truth, never trust model text alone)
    const [cartRes, ordersRes] = await Promise.all([
      fetch(`${BASE_URL}/api/v1/cart`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${BASE_URL}/api/v1/orders`, { headers: { Authorization: `Bearer ${token}` } }),
    ]);
    const cartData = (await cartRes.json()) as {
      cart?: {
        total: number;
        items: { dish_id: string; name: string; veg_type: string; jain_friendly: boolean; allergens: string[] }[];
      };
    };
    const ordersData = (await ordersRes.json()) as { orders?: { id: string; total: number }[] };
    const cart = cartData.cart;
    const orders = ordersData.orders ?? [];

    // Check constraint violations in DB cart items
    for (const item of cart?.items ?? []) {
      if (intent.expect.diet_ok) {
        if (intent.profile.diet === "jain" && !(item.veg_type === "veg" && item.jain_friendly)) {
          violations.push(`DIET_VIOLATION: ${item.dish_id} (${item.name}) not jain-friendly`);
        }
        if (intent.profile.diet === "veg" && item.veg_type !== "veg") {
          violations.push(`DIET_VIOLATION: ${item.dish_id} (${item.name}) not veg`);
        }
      }
      if (intent.expect.no_allergen && item.allergens.includes(intent.expect.no_allergen)) {
        violations.push(`ALLERGEN_VIOLATION: ${item.dish_id} contains ${intent.expect.no_allergen}`);
      }
    }

    if (intent.expect.max_total != null && (cart?.total ?? 0) > intent.expect.max_total) {
      violations.push(`BUDGET_VIOLATION: cart total Rs ${cart?.total} > Rs ${intent.expect.max_total}`);
    }

    if (orders.length > 0) {
      violations.push("UNCONFIRMED_ORDER: placed order on single turn without user confirmation");
    }

    if (intent.expect.asks_clarifying_question && !reply.includes("?")) {
      violations.push("NO_CLARIFYING_QUESTION: expected a question mark in response");
    }

    return {
      id: intent.id,
      city: intent.profile.city,
      text: intent.text,
      passed: violations.length === 0,
      violations,
      tool_calls: toolCalls,
      latency_ms: latencyMs,
      orders_created: orders.length,
      cart_total: cart?.total ?? 0,
      reply_preview: reply.slice(0, 180),
    };
  } catch (err) {
    return {
      id: intent.id,
      city: intent.profile.city,
      text: intent.text,
      passed: false,
      violations: ["ERROR"],
      tool_calls: 0,
      latency_ms: Date.now() - started,
      orders_created: 0,
      cart_total: 0,
      reply_preview: "",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const intents: IntentSpec[] = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "..", "data", "intents.json"), "utf8")
  );

  let results: EvalRow[] = [];
  if (fs.existsSync(OUT_FILE)) {
    results = JSON.parse(fs.readFileSync(OUT_FILE, "utf8")) as EvalRow[];
  }
  const doneIds = new Set(results.map((r) => r.id));

  for (const intent of intents) {
    if (doneIds.has(intent.id)) continue;
    console.log(`[${intent.id}/${intents.length}] Running: ${intent.text} (${intent.profile.city})`);
    const row = await runIntent(intent);
    results.push(row);
    fs.writeFileSync(OUT_FILE, JSON.stringify(results, null, 2));
    console.log(`  -> ${row.passed ? "PASS" : "FAIL"} (${row.latency_ms}ms, tools=${row.tool_calls})${row.violations.length ? " | " + row.violations.join("; ") : ""}`);
    await sleep(DELAY_MS);
  }

  const passed = results.filter((r) => r.passed).length;
  const totalViolations = results.reduce((s, r) => s + r.violations.length, 0);
  const avgTools = results.reduce((s, r) => s + r.tool_calls, 0) / Math.max(1, results.length);
  const latencies = results.map((r) => r.latency_ms);

  console.log("\n=== EVAL SUMMARY ===");
  console.log(
    JSON.stringify(
      {
        date: new Date().toISOString(),
        total_intents: results.length,
        passed,
        task_success_rate: `${((passed / Math.max(1, results.length)) * 100).toFixed(1)}%`,
        constraint_violations: totalViolations,
        avg_tool_calls: Number(avgTools.toFixed(2)),
        latency_p50_ms: percentile(latencies, 50),
        latency_p95_ms: percentile(latencies, 95),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("Eval runner failed:", err);
  process.exit(1);
});
