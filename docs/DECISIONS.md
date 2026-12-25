# Decisions Log

Each completed phase appends 5 concise lines documenting key architectural or engineering decisions.

## Initial Scaffold & Build (Phases 0–4, 6–7, 9, 10 code)
- Pinned exact package versions with `typescript@5.9.3` (avoiding TS 7 preview incompatibilities with Next.js 16.5.3) and installed `backend/` and `frontend/` separately.
- Built on `mcp-handler@2.6.0` + `@modelcontextprotocol/server@2.6.0` + `zod@4.6.7`, using `registerTool` with full `z.object(...)` schemas and `withMcpAuth` reading `ctx.http.authInfo`.
- Enforced strict column enumeration in SQL queries so `restaurants.description` is never selected or returned to models or clients.
- Used `FOR UPDATE` row locking inside a Postgres transaction (`@neondatabase/serverless` `Pool`) for atomic single-use confirmation consumption and idempotent order reuse.
- Separated `frontend/` strictly as UI + Next.js rewrites to `BACKEND_URL` so auth cookies, `/mcp`, `/oauth`, and `/.well-known` share one public origin with no CORS issues.

## Live Verification, G2 & 40-Intent Evals
- Verified Neon Postgres seed idempotency (run 1: 120/3000 inserted; run 2: 0/0 inserted) and `gemini-3.5-flash-lite` connectivity (`OK`, 1768ms).
- Added live Postgres integration suite (`tests/db-integration.test.ts`, 5/5 passing with 30s timeouts for US-East-2 latency) covering races, expiry, user isolation, `> ₹2,000` second yes, closed/diet/allergen blocks, and zero `description` leaks.
- Verified full MCP order lifecycle both directly (`localhost:3001/mcp`) and through Next.js rewrite (`localhost:3000/mcp`), confirming live `PLACED` → `ACCEPTED` → `CANCELLED` transitions.
- Added G2 preference memory (`core/preferences.ts`, `/api/v1/preferences`, system prompt context, `"Your usual"` chip on `/chat`) without loosening any guardrails.
- Tightened clarifying-question prompt rule after `"something nice"` triggered a premature search; full 40-intent eval passed 40/40 (0 violations, avg 2.27 tools, p50 3921ms, p95 8140ms) with `tools=0` on all ambiguous intents.

## Production Deployment (Vercel)
- Replaced Vercel's experimental multi-service `vercel.json` (which hit `_global-error` rename collisions merging two Next.js apps) with two independent Vercel projects: `twiggy-genie-api` (backend) and `twiggy-genie-web` (frontend).
- Configured `BACKEND_URL` on `twiggy-genie-web` and `APP_URL` on `twiggy-genie-api` so browser cookies, `/mcp`, `/oauth`, and `/.well-known` share one public origin (`https://twiggy-genie-web-alpha.vercel.app`).
- Verified live on production: signup (201), eval token (201), SSE streaming chat (200), and full 8-tool MCP order lifecycle (PASS).
