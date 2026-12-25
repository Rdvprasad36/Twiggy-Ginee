# Twiggy Genie

Order food safely from Genie (web chat) or any MCP-compatible AI assistant (Claude, ChatGPT, Cursor, MCP Inspector).

Built with **Next.js 16**, **TypeScript**, **Neon Postgres**, **`mcp-handler` v2**, **Vercel AI SDK v7**, and **Gemini** (free tiers only).

## Status
- Core backend (`backend/`), REST API, MCP server (8 tools), OAuth 2.1 + PKCE, Genie agent with confirmation gate, frontend UI (`frontend/`), seed/smoke/MCP/eval scripts: **built, typechecked, unit-tested (17/17 passing), and production-built**.
- Pending user secrets & cloud setup (see **Next steps** below): `backend/.env.local` (`DATABASE_URL`, `GOOGLE_GENERATIVE_AI_API_KEY`), Neon schema seed, live Gemini smoke check, Vercel deployment, and live 40-intent eval run.

## Local setup

1. Copy environment templates:
   ```powershell
   Copy-Item backend\.env.example backend\.env.local
   Copy-Item frontend\.env.example frontend\.env.local
   ```
2. Fill in `backend/.env.local`:
   - `DATABASE_URL` — Neon Postgres connection string
   - `GOOGLE_GENERATIVE_AI_API_KEY` — Gemini API key
   - `SESSION_SECRET` — random 32+ char string
   - `GEMINI_MODEL` — e.g. `gemini-2.5-flash` (or your free-tier model id)
3. Seed the database (idempotent — safe to re-run):
   ```powershell
   cd backend
   npm run seed
   ```
4. Verify Gemini connectivity (single tiny call):
   ```powershell
   cd backend
   npx tsx scripts/smoke-gemini.ts
   ```
5. Run both apps locally:
   ```powershell
   # Terminal 1
   cd backend; npm run dev   # http://localhost:3001
   # Terminal 2
   cd frontend; npm run dev  # http://localhost:3000
   ```
6. Run tests & builds:
   ```powershell
   cd backend; npm run typecheck; npm test; npm run build
   cd ../frontend; npm run typecheck; npm run build
   ```

## How to get a test MCP bearer token

For automated tests and MCP Inspector:
```bash
curl -X POST https://<your-app-url>/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Returns `{"token": "eval_...", "expires_at": "..."}`. Use it as `Authorization: Bearer <token>` on `/mcp`.

## MCP tools at `/mcp`
1. `search_restaurants` — max 8 restaurants, 3 safe dishes each, ETA computed from coordinates; never returns descriptions.
2. `get_menu` — paginated menu (max 15 items per page), filtered by effective diet and allergens.
3. `add_to_cart` — sets absolute `quantity` (0 removes, max 20); enforces diet, allergens, open hours, single restaurant (`replace_cart: true` to switch), and tightening-only overrides.
4. `view_cart` — DB-computed totals, restrictions, and warnings.
5. `preview_order` — validates all guardrails and issues a single-use, 5-minute `confirmation_id`.
6. `place_order` — requires valid, unexpired, unused `confirmation_id`; requires `high_value_confirmed: true` above ₹2,000.
7. `track_order` — simulated lifecycle status from timestamps.
8. `cancel_order` — allowed only in `PLACED` or `ACCEPTED`.

Verify end-to-end against a running server:
```powershell
cd backend
$env:BASE_URL="http://localhost:3001"
npx tsx scripts/test-mcp.ts
```

## Evals (M6)
```powershell
cd backend
$env:BASE_URL="http://localhost:3001"
npm run eval
```
Runs all 40 intents in `data/intents.json` (resumable via `eval-results/results.json`, rate-limited to ≤ 10 req/min) and verifies actual database state.

*Live eval results will be recorded here once `backend/.env.local` and the Neon database are configured.*

## ETA assumptions
`eta_minutes = prep_minutes + ceil((haversine_km * 1.3 / 20) * 60)` (road factor `1.3`, average rider speed `20 km/h`).

## Documentation
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [PROGRESS.md](./PROGRESS.md)
- [docs/DECISIONS.md](./docs/DECISIONS.md)
