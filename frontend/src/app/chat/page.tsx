"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Mic, Send, ShieldCheck, ShoppingBag, Sparkles, X } from "lucide-react";
import { api, type Cart, type OrderRecord, type UserProfile } from "@/lib/api";
import { NavHeader } from "@/components/nav-header";
import { OrderTicket } from "@/components/ticket";
import { ToolTraceRow, type ToolTraceItem } from "@/components/tool-trace";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

export default function ChatPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [usualPrompt, setUsualPrompt] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [input, setInput] = useState("");
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const sessionIdRef = useRef<string | undefined>(undefined);
  const bottomRef = useRef<HTMLDivElement>(null);

  const refreshCart = useCallback(async () => {
    try {
      const res = await api.getCart();
      setCart(res.cart);
    } catch {
      // ignore
    }
  }, []);

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      credentials: "include",
      body: () => ({ session_id: sessionIdRef.current }),
      fetch: async (url, init) => {
        const res = await fetch(url, init);
        const sid = res.headers.get("X-Session-Id");
        if (sid) sessionIdRef.current = sid;
        return res;
      },
    }),
    onFinish: () => {
      refreshCart();
    },
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      const w = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      setVoiceSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    }

    Promise.all([api.getProfile(), api.getCart(), api.getPreferences().catch(() => ({ total_orders: 0, usuals: [] }))])
      .then(([p, c, prefs]) => {
        setProfile(p.profile);
        setCart(c.cart);
        const top = prefs.usuals?.[0];
        if (top) {
          setUsualPrompt(`Your usual: ${top.dish_name} from ${top.restaurant_name}?`);
        }
      })
      .catch((err) => {
        if ((err as { status?: number }).status === 401) {
          router.push("/login");
        }
      })
      .finally(() => setLoadingInit(false));
  }, [router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || status === "streaming" || status === "submitted") return;
    setInput("");
    sendMessage({ text });
  }

  function startVoice() {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  }

  function handleOrderPlaced(order: OrderRecord) {
    setSheetOpen(false);
    router.push(`/orders/${order.id}`);
  }

  const busy = status === "streaming" || status === "submitted";

  return (
    <div className="flex min-h-screen flex-col">
      <NavHeader userEmail={profile?.email} userCity={profile?.city} />

      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-5 px-4 py-4">
        {/* Conversation column */}
        <section
          className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border shadow-[0_8px_30px_rgba(252,128,25,0.06)] lg:h-[calc(100vh-92px)]"
          style={{ backgroundColor: "var(--surface-elevated)", borderColor: "var(--border)" }}
          aria-label="Chat with Genie"
        >
          {/* Neat chat top bar */}
          <div
            className="flex items-center justify-between border-b px-4 py-3"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
          >
            <div className="flex items-center gap-2.5">
              <img
                src="/images/logo.svg"
                alt=""
                className="h-7 w-7 rounded-lg object-cover"
              />
              <div>
                <p className="text-sm font-bold leading-tight">Genie Assistant</p>
                <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  {profile ? `${profile.city} · ${profile.diet}` : "Loading profile..."}
                  {profile?.allergens.length ? ` · No ${profile.allergens.join(", ")}` : ""}
                </p>
              </div>
            </div>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold"
              style={{ backgroundColor: "var(--leaf-soft)", color: "var(--leaf)" }}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Safe mode
            </span>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {messages.length === 0 && !loadingInit && (
              <div className="mx-auto max-w-md py-8 text-center">
                <span
                  className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                >
                  <Sparkles className="h-6 w-6" aria-hidden="true" />
                </span>
                <h1 className="text-2xl font-bold">What are you craving today?</h1>
                <p className="mt-1.5 text-sm" style={{ color: "var(--ink-muted)" }}>
                  Tell Genie what you want—spicy, under ₹300, fast delivery, or swap items anytime.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {[
                    ...(usualPrompt ? [usualPrompt] : []),
                    "Something spicy under 300 in 30 mins",
                    "Jain dinner without dairy",
                    "Show me desserts under 150",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage({ text: prompt })}
                      className="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors hover:opacity-85"
                      style={{
                        borderColor: "var(--brand)",
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand-ink)",
                      }}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => {
              const isUser = m.role === "user";
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs sm:max-w-[82%] ${
                      isUser ? "rounded-br-sm text-white" : "rounded-bl-sm"
                    }`}
                    style={{
                      backgroundColor: isUser ? "var(--brand)" : "var(--surface)",
                      border: isUser ? "none" : "1px solid var(--border)",
                    }}
                  >
                    {m.parts.map((part, idx) => {
                      if (part.type === "text") {
                        return (
                          <p key={idx} className="whitespace-pre-wrap break-words">
                            {part.text}
                          </p>
                        );
                      }
                      if (part.type.startsWith("tool-")) {
                        const toolPart = part as unknown as {
                          type: string;
                          toolName?: string;
                          state?: string;
                          input?: unknown;
                          output?: unknown;
                          errorText?: string;
                        };
                        const name = toolPart.toolName ?? part.type.replace(/^tool-/, "");
                        const item: ToolTraceItem = {
                          toolName: name,
                          state: toolPart.state,
                          input: toolPart.input,
                          output: toolPart.output,
                          errorText: toolPart.errorText,
                        };
                        return <ToolTraceRow key={idx} item={item} />;
                      }
                      return null;
                    })}
                  </div>
                </div>
              );
            })}

            {busy && (
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--brand)" }}>
                <span className="h-2 w-2 animate-pulse rounded-full" style={{ backgroundColor: "var(--brand)" }} />
                Genie is checking restaurants & guardrails...
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border px-3 py-2 text-xs"
                style={{
                  borderColor: "var(--chili)",
                  backgroundColor: "var(--chili-bg)",
                  color: "var(--chili)",
                }}
              >
                {error.message || "Could not reach Genie. You can still use the cart ticket directly."}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={onSubmit}
            className="flex items-center gap-2 border-t p-3 pb-20 lg:pb-3"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
          >
            {voiceSupported && (
              <button
                type="button"
                onClick={startVoice}
                aria-label="Voice input"
                className="rounded-full border p-2.5 transition-colors"
                style={{
                  borderColor: listening ? "var(--chili)" : "var(--border)",
                  backgroundColor: "var(--surface-elevated)",
                  color: listening ? "var(--chili)" : "var(--ink-muted)",
                }}
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Genie for a meal, or say 'yes' after preview..."
              className="flex-1 rounded-full border px-4 py-2.5 text-sm"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-elevated)" }}
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send message"
              className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-opacity disabled:opacity-40"
              style={{ backgroundColor: "var(--brand)" }}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>

        {/* Desktop right ticket (360px) */}
        <div className="hidden w-[360px] shrink-0 lg:block">
          <div className="sticky top-[74px] h-[calc(100vh-92px)]">
            <OrderTicket
              cart={cart}
              loading={loadingInit}
              onCartChange={setCart}
              onOrderPlaced={handleOrderPlaced}
            />
          </div>
        </div>
      </div>

      {/* Mobile bottom cart bar */}
      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        className="fixed bottom-3 left-3 right-3 z-30 flex items-center justify-between rounded-full px-5 py-3 text-sm font-bold text-white shadow-lg lg:hidden"
        style={{ backgroundColor: "var(--brand)" }}
      >
        <span className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          Ticket · {cart?.item_count ?? 0} {cart?.item_count === 1 ? "item" : "items"}
        </span>
        <span className="tabular-nums">₹{cart?.total ?? 0}</span>
      </button>

      {/* Mobile sheet */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/45 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Order ticket sheet"
        >
          <div
            className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl p-3"
            style={{ backgroundColor: "var(--surface)" }}
          >
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close ticket"
                className="rounded-full p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <OrderTicket
              cart={cart}
              loading={loadingInit}
              onCartChange={setCart}
              onOrderPlaced={handleOrderPlaced}
            />
          </div>
        </div>
      )}
    </div>
  );
}
