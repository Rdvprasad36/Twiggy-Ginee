# Twiggy Genie — Architecture

```
Browser ──► frontend/ (Next.js 16, UI only)
              │
              │ next.config.ts rewrites: /api/*, /mcp, /oauth/*, /.well-known/*
              ▼
            backend/ (Next.js 16 Route Handlers, Vercel Node runtime)
              ├── /api/chat      ──► Genie agent (Gemini via Vercel AI SDK) + confirmation gate
              ├── /mcp           ──► mcp-handler v2 (8 typed tools, bearer auth via withMcpAuth)
              ├── /api/v1/*      ──► REST API (cookie or bearer auth)
              ├── /api/eval/token──► Eval user & bearer token issuer
              ├── /oauth/*       ──► OAuth 2.1 + PKCE (S256) + Dynamic Client Registration
              └── /.well-known/* ──► RFC 9728 & RFC 8414 metadata
                    │
                    ▼
              src/core/* (single source of truth for rules)
                    │
                    ▼
              Neon Postgres (schema in backend/db/schema.sql)
```

## Core invariants
1. **`backend/` owns data, rules, keys, and the agent.** `frontend/` holds no database driver, no secrets, and no business rules. It proxies API/MCP/OAuth routes to `BACKEND_URL` via Next.js rewrites so browser cookies and MCP clients share one origin.
2. **`user_id` comes only from the verified token.** Both REST (`requireUser`) and MCP (`withMcpAuth`) resolve the authenticated user from a SHA-256-hashed bearer token or `httpOnly` session cookie. Tool arguments never accept `user_id`.
3. **Hard guardrails in code (`backend/src/core/guardrails.ts`).** Diet (`jain` ⊂ `veg` ⊂ `eggetarian` ⊂ `nonveg`) and allergen checks run at `add_to_cart`, `preview_order`, and `place_order`. Chat overrides can only tighten restrictions, never loosen the profile.
4. **Untrusted descriptions never leak.** SQL queries in `src/core/search.ts` explicitly enumerate columns and never select or return `restaurants.description`.
5. **Single-use confirmation flow (`backend/src/core/orders.ts`).**
   - `preview_order` validates open hours, diet, allergens, and request budget, then stores a SHA-256 hash of a random `confirmation_id` bound to `user_id`, `cart_hash`, `total`, and a 5-minute expiry.
   - Any cart mutation voids unused confirmations for that user.
   - `place_order` runs inside a Postgres transaction with `FOR UPDATE` locking, atomically marking `used_at = now()`, inserting the order and items, and clearing the cart. Reusing a confirmation id that already created an order returns that existing order idempotently.
   - Orders above ₹2,000 require `high_value_confirmed: true` after a second explicit acknowledgement.
6. **Genie confirmation gate (`backend/src/agent/gate.ts`).** `place_order` is blocked if no preview exists, if preview ran in the same turn, if the newest user message is not a clear affirmative, or if total > ₹2,000 without a second yes.
7. **Timestamp-based order simulator.** Status (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`, or `CANCELLED`) is computed purely from stored timestamps scaled by `SIM_SPEED`. No background worker required.
8. **Rate limiting in Postgres (`backend/src/core/ratelimit.ts`).** Fixed-window counters protect signup, login, `/api/eval/token`, and `/api/chat` (10/min and 30/day per user, plus global daily cap).

## ETA formula (assumptions)
`eta_minutes = prep_minutes + ceil((haversine_km * 1.3 / 20) * 60)`
- `1.3`: road curvature factor vs straight-line haversine distance.
- `20 km/h`: average urban delivery rider speed.
- Eval users or users without saved lat/lng default to the average restaurant coordinates of their city.

## Database tables
Defined in `backend/db/schema.sql`: `users`, `restaurants`, `dishes`, `api_tokens`, `carts`, `cart_items`, `confirmations`, `orders`, `order_items`, `chat_sessions`, `chat_messages`, `rate_limits`, `oauth_clients`, `oauth_codes`, `llm_usage`.
