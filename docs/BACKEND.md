# Backend (`backend/`)
Next.js route handlers only, on Vercel Hobby. Neon Postgres.

## Packages
next, typescript, zod, @neondatabase/serverless, @node-rs/argon2, mcp-handler, @modelcontextprotocol/server,
ai, @ai-sdk/google, vitest, tsx

## Structure
    src/core/    search, eta, hours, cart, guardrails, preview, orders, auth, ratelimit
    src/app/     api/v1/*, api/eval/token, api/chat, mcp, oauth, .well-known
    src/agent/   loop, tools via MCP client, confirmation gate, prompt
    db/          schema.sql
    scripts/     seed.ts, eval.ts
    tests/

REST and MCP both call `src/core`, so each rule exists once. Genie is an MCP client of `/mcp`.

## REST
| Route | Purpose |
|---|---|
| POST /api/auth/signup, login, logout | account |
| GET, PUT /api/v1/profile | city, address, lat/lng, diet, allergens, budget |
| GET /api/v1/restaurants, /restaurants/:id/menu | search and menu |
| GET /api/v1/cart, PUT /api/v1/cart/items | cart |
| POST /api/v1/orders/preview, /orders | confirm and place |
| GET /api/v1/orders, /orders/:id, /orders/:id/stream | history, tracking (SSE) |
| POST /api/v1/orders/:id/cancel | cancel |
| POST /api/v1/tokens | personal MCP token |
| POST /api/eval/token | contract in BRIEF.md |
| POST /api/chat | Genie, streaming |

## MCP tools at /mcp (bearer token, typed input and output)
search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order.
- add_to_cart takes `dish_id` and absolute `quantity` (0 removes, max 20), plus optional allergens, diet, budget that only tighten.
- One restaurant per cart; switching needs `replace_cart: true`.
- search returns at most 8 restaurants with 3 safe dishes each; get_menu 15 per page. Small results save quota.

## Rules
- Diet: jain = veg and jain_friendly; veg = veg; eggetarian = veg or egg; nonveg = all.
- ETA = prep_minutes + haversine km x 1.3 / 20 km/h x 60. The formula constants are our assumption; say so in README.
- No address (eval users): use the average restaurant location of the city.
- Open = is_open AND current Asia/Kolkata time inside open_hours. When closed, say when it opens.
- Budget said in the request blocks preview. Profile budget only warns. Total above 2000 needs a second acknowledgement.
- Confirmation: random id, stored hashed with user, cart hash and total, 5 minute expiry, consumed atomically in one
  transaction with order insert. Any cart change voids it. Reuse returns the existing order id and creates nothing.
- Order status is computed from stored timestamps (no background worker). SIM_SPEED for demos.
  Cancel only in PLACED or ACCEPTED.

## Genie and Gemini
- Model from `GEMINI_MODEL`. Max 6 tool steps, short prompt, last 6 turns.
- place_order is allowed only if preview happened in an earlier turn and the newest message is a clear yes
  or the Confirm button. Above 2000 needs a second yes.
- 429 per minute: wait the suggested delay once, then tell the user. 429 per day: say Genie is out of quota today;
  search, ticket and checkout buttons keep working without the model.
- Chat limit: 10 per minute and 30 per day per user, plus a global daily cap. Store counters in Postgres.

## Auth
argon2 passwords, httpOnly cookie for web, hashed bearer tokens for MCP, OAuth 2.1 with PKCE and client
registration for claude.ai and ChatGPT. Rate limit login and /api/eval/token by IP.

## Evals
Run all 40 intents, at most 10 requests per minute, resumable. Check the database, not the model's words.
Run when restaurants are open (10:00-23:00 IST). Report success, violations, tool calls, p50/p95 latency,
tokens, actual and list-price cost, model and date.

## Tests required
Each diet and allergen; closed and past-midnight hours; confirmation missing, expired, reused, other user,
cart changed; two parallel place calls give one order; above 2000; user isolation; no description in any output.
