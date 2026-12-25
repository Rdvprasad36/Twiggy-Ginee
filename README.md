# Twiggy Genie

Order food safely from Genie (web chat) or any MCP-compatible AI assistant (Claude, ChatGPT, Cursor, MCP Inspector).

Built with **Next.js 16**, **TypeScript**, **Neon Postgres**, **`mcp-handler` v2**, **Vercel AI SDK v7**, and **Gemini (`gemini-3.5-flash-lite`)** (free tiers only).

## Live URLs
- **Web app & unified MCP endpoint**: https://twiggy-genie-web-alpha.vercel.app
- **MCP endpoint**: `https://twiggy-genie-web-alpha.vercel.app/mcp`
- **Eval token endpoint**: `https://twiggy-genie-web-alpha.vercel.app/api/eval/token`
- **Backend API origin** (proxied by frontend rewrites): https://twiggy-genie-api-psi.vercel.app

## Verified proof
- **Live Vercel production checks**:
  - `POST /api/auth/signup` → HTTP `201`
  - `POST /api/eval/token` → HTTP `201`
  - `POST /api/chat` → HTTP `200`, SSE streaming `text-delta`
  - `scripts/test-mcp.ts` against `https://twiggy-genie-web-alpha.vercel.app/mcp` → **PASS** (full 8-tool lifecycle: `search_restaurants` → `add_to_cart` → `preview_order` → `place_order` → `track_order` → `cancel_order`)
- **Database seed (idempotent)**:
  - Run 1: `restaurants_inserted: 120`, `restaurants_total: 120`, `dishes_inserted: 3000`, `dishes_total: 3000`
  - Run 2: `restaurants_inserted: 0`, `restaurants_total: 120`, `dishes_inserted: 0`, `dishes_total: 3000`
- **Unit tests (`backend/`: `npm test`)**: **17/17 passing** (`tests/core.test.ts` + `tests/gate.test.ts`).
- **Live Neon Postgres integration tests (`backend/`: `npm run test:db`)**: **5/5 passing** (45.9s) — zero `description` leaks (`R023`), diet/allergen/closed-restaurant blocks, missing/other-user/expired/changed-cart confirmations, parallel `place_order` race creating exactly 1 order, user isolation on reads & cancel, and `> ₹2,000` second confirmation gate.
- **Full MCP order lifecycle (`scripts/test-mcp.ts`)**: **PASS** both directly on `http://localhost:3001/mcp` AND through the frontend Next.js rewrite `http://localhost:3000/mcp` (`search_restaurants` → `add_to_cart` → `preview_order` → `place_order` (`PLACED`) → `track_order` (`ACCEPTED`) → `cancel_order` (`CANCELLED`)).
- **Live Genie streaming (`POST http://localhost:3000/api/chat`)**: HTTP `200`, SSE streaming tool-call trace chunks through frontend rewrite.
- **Gemini smoke check (`scripts/smoke-gemini.ts`)**: `model: "gemini-3.5-flash-lite"`, `text: "OK"`, `1768ms`.

## Eval results (M6 — all 40 intents, open hours IST)
Run against live `backend/` + Neon Postgres + `gemini-3.5-flash-lite` via `npm run eval` (resumable, ≤ 10 req/min, checks real DB state rather than trusting model text):

| Metric | Value |
|---|---|
| Date | `2026-12-25` (~14:07 IST, inside `10:00–23:00 IST`) |
| Model | `gemini-3.5-flash-lite` |
| Intents run | **40 / 40** |
| Task success rate | **100.0%** (40/40 passed) |
| Constraint violations (DB-checked) | **0** |
| Average tool calls | **2.27** |
| Latency p50 | **3,921 ms** |
| Latency p95 | **8,140 ms** |

### One failure found & fixed
- **Before fix**: During live smoke testing of `"something nice"`, Genie immediately called `search_restaurants` instead of asking a clarifying question first.
- **Fix**: Tightened `buildGenieSystemPrompt` in `backend/src/agent/prompt.ts` to explicitly instruct Genie to ask ONE concise clarifying question FIRST before calling any search tool when a request is ambiguous or missing context.
- **After fix**: In the full 40-intent eval run, intent `#4` (`"something nice"`) and all five `"make it two"` intents (`#11`, `#18`, `#25`, `#32`, `#39`) asked a clarifying question directly with `tools=0`.

## Local setup
1. Copy env templates:
   ```powershell
   Copy-Item backend\.env.example backend\.env.local
   Copy-Item frontend\.env.example frontend\.env.local
   ```
2. Fill in `backend/.env.local`: `DATABASE_URL`, `GOOGLE_GENERATIVE_AI_API_KEY`, `SESSION_SECRET` (random 32+ bytes hex), `GEMINI_MODEL=gemini-3.5-flash-lite`.
3. Seed (idempotent): `cd backend; npm run seed`
4. Start backend (`3001`) and frontend (`3000`):
   ```powershell
   cd backend; npm run start
   cd frontend; npm run start
   ```
5. Verify MCP end-to-end: `cd backend; $env:BASE_URL="http://localhost:3000"; npx tsx scripts/test-mcp.ts`
6. Run tests: `cd backend; npm test; npm run test:db`

## How to get a test MCP bearer token
```bash
curl -X POST https://<your-app-url>/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Returns `{"token": "eval_...", "expires_at": "..."}`. Use `Authorization: Bearer <token>` on `/mcp`.

## MCP tools at `/mcp`
`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

## ETA assumptions
`eta_minutes = prep_minutes + ceil((haversine_km * 1.3 / 20) * 60)` (road curvature factor `1.3`, average urban rider speed `20 km/h`).

## Documentation
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [PROGRESS.md](./PROGRESS.md)
- [docs/DECISIONS.md](./docs/DECISIONS.md)
