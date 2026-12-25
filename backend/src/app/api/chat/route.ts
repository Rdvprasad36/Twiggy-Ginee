import { google } from "@ai-sdk/google";
import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { getCart } from "@/core/cart";
import { getUserPreferences } from "@/core/preferences";
import { checkRateLimit } from "@/core/ratelimit";
import { getSql } from "@/lib/db";
import { getGeminiModel } from "@/lib/crypto";
import { jsonError, requireUser } from "@/lib/http";
import { isClearAffirmative, type GateState } from "@/agent/gate";
import { buildGenieSystemPrompt } from "@/agent/prompt";
import { buildGenieTools } from "@/agent/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GLOBAL_DAILY_CHAT_CAP = 500;
const USER_MINUTE_CHAT_CAP = 10;
const USER_DAILY_CHAT_CAP = 30;
const MAX_TURNS_KEPT = 6;

interface ChatSessionRow {
  id: string;
  user_id: string;
  turn: number;
  pending_confirmation_id: string | null;
  pending_turn: number | null;
  high_value_acked: boolean;
}

function extractTextFromMessage(msg: UIMessage | undefined): string {
  if (!msg) return "";
  if (Array.isArray(msg.parts)) {
    return msg.parts
      .filter((p): p is { type: "text"; text: string } => p.type === "text" && typeof p.text === "string")
      .map((p) => p.text)
      .join(" ")
      .trim();
  }
  return "";
}

async function getOrCreateSession(userId: string, sessionId?: string): Promise<ChatSessionRow> {
  const sql = getSql();
  if (sessionId) {
    const existing = (await sql`
      SELECT id, user_id, turn, pending_confirmation_id, pending_turn, high_value_acked
      FROM chat_sessions
      WHERE id = ${sessionId}::uuid AND user_id = ${userId}::uuid
      LIMIT 1
    `) as ChatSessionRow[];
    if (existing[0]) return existing[0];
  }
  const created = (await sql`
    INSERT INTO chat_sessions (user_id, turn, pending_confirmation_id, pending_turn, high_value_acked)
    VALUES (${userId}::uuid, 0, null, null, false)
    RETURNING id, user_id, turn, pending_confirmation_id, pending_turn, high_value_acked
  `) as ChatSessionRow[];
  return created[0];
}

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  // Rate limits (Postgres counters)
  const [perMin, perDay, globalDay] = await Promise.all([
    checkRateLimit(`chat_min:${user.id}`, USER_MINUTE_CHAT_CAP, 60),
    checkRateLimit(`chat_day:${user.id}`, USER_DAILY_CHAT_CAP, 86400),
    checkRateLimit("chat_global_day", GLOBAL_DAILY_CHAT_CAP, 86400),
  ]);
  if (!perMin.allowed) {
    return jsonError("RATE_LIMITED", "Too many messages this minute. Please wait a moment.", 429, {
      retry_after_seconds: perMin.retryAfterSeconds,
    });
  }
  if (!perDay.allowed) {
    return jsonError("QUOTA_USER_DAILY", "Daily chat limit reached for your account. The cart ticket and checkout buttons still work directly.", 429);
  }
  if (!globalDay.allowed) {
    return jsonError("QUOTA_GLOBAL_DAILY", "Genie is out of daily quota today. Search, cart ticket, and checkout buttons still work without the model.", 429);
  }

  const body = (await request.json().catch(() => null)) as {
    messages?: UIMessage[];
    session_id?: string;
    explicit_confirm?: boolean;
  } | null;

  const incomingMessages = Array.isArray(body?.messages) ? body.messages : [];
  if (incomingMessages.length === 0) {
    return jsonError("VALIDATION_ERROR", "messages array is required.", 400);
  }

  const trimmedMessages = incomingMessages.slice(-MAX_TURNS_KEPT * 2);
  const lastUserMsg = [...trimmedMessages].reverse().find((m) => m.role === "user");
  const newestUserText = extractTextFromMessage(lastUserMsg);
  const explicitConfirmAction = Boolean(body?.explicit_confirm);

  const sql = getSql();
  const session = await getOrCreateSession(user.id, body?.session_id);
  const currentTurn = session.turn + 1;
  const [cart, prefs] = await Promise.all([getCart(user), getUserPreferences(user.id)]);

  // If previous preview exists & total > 2000 & user just said yes once already, mark high_value_acked on second yes
  let highValueAcked = session.high_value_acked;
  if (
    session.pending_confirmation_id &&
    session.pending_turn != null &&
    session.pending_turn < currentTurn &&
    cart.total > 2000 &&
    !highValueAcked &&
    (isClearAffirmative(newestUserText) || explicitConfirmAction)
  ) {
    // Track that the user gave a first affirmative after the preview;
    // the gate requires highValueAcked === true before placing, so a second turn unlocks it.
    if (currentTurn - session.pending_turn >= 2) {
      highValueAcked = true;
    }
  }

  const gateState: GateState = {
    currentTurn,
    pendingConfirmationId: session.pending_confirmation_id,
    pendingTurn: session.pending_turn,
    pendingTotal: session.pending_confirmation_id ? cart.total : null,
    highValueAcked,
  };

  let nextPendingConfirm = session.pending_confirmation_id;
  let nextPendingTurn = session.pending_turn;
  let nextHighValueAcked = highValueAcked;

  const tools = buildGenieTools({
    user,
    gateState,
    newestUserText,
    explicitConfirmAction,
    onPreviewCreated: (confirmationId, _total, requiresHighValueAck) => {
      nextPendingConfirm = confirmationId;
      nextPendingTurn = currentTurn;
      nextHighValueAcked = !requiresHighValueAck;
      gateState.pendingConfirmationId = confirmationId;
      gateState.pendingTurn = currentTurn;
      gateState.highValueAcked = !requiresHighValueAck;
    },
    onOrderPlaced: () => {
      nextPendingConfirm = null;
      nextPendingTurn = null;
      nextHighValueAcked = false;
    },
  });

  await sql`
    UPDATE chat_sessions
    SET turn = ${currentTurn}
    WHERE id = ${session.id}::uuid
  `;

  const modelId = getGeminiModel();
  const startedAt = Date.now();
  const modelMessages = await convertToModelMessages(trimmedMessages);

  try {
    const result = streamText({
      model: google(modelId),
      system: buildGenieSystemPrompt(user, cart.items.length > 0, prefs.usuals),
      messages: modelMessages,
      tools,
      stopWhen: stepCountIs(6),
      onFinish: async ({ usage }) => {
        const ms = Date.now() - startedAt;
        await Promise.all([
          sql`
            UPDATE chat_sessions
            SET pending_confirmation_id = ${nextPendingConfirm},
                pending_turn = ${nextPendingTurn},
                high_value_acked = ${nextHighValueAcked}
            WHERE id = ${session.id}::uuid
          `,
          sql`
            INSERT INTO llm_usage (user_id, model, input_tokens, output_tokens, ms)
            VALUES (
              ${user.id}::uuid,
              ${modelId},
              ${usage.inputTokens ?? null},
              ${usage.outputTokens ?? null},
              ${ms}
            )
          `,
        ]).catch((err) => console.error("Post-chat persist error:", err));
      },
    });

    const response = result.toUIMessageStreamResponse();
    response.headers.set("X-Session-Id", session.id);
    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const is429 = message.includes("429") || message.toLowerCase().includes("quota") || message.toLowerCase().includes("rate");
    if (is429) {
      return jsonError(
        "GEMINI_QUOTA_EXCEEDED",
        "Genie is temporarily out of Gemini quota. You can still search, edit your cart ticket, and place orders directly.",
        429
      );
    }
    console.error("Chat error:", err);
    return jsonError("CHAT_ERROR", "Genie could not complete that request.", 500);
  }
}
