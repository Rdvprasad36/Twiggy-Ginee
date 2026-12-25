# Decisions Log

Each completed phase appends 5 concise lines documenting key architectural or engineering decisions.

## Initial Scaffold & Build (Phases 0–4, 6–7, 9, 10 code)
- Pinned exact package versions with `typescript@5.9.3` (avoiding TS 7 preview incompatibilities with Next.js 16.5.3) and installed `backend/` and `frontend/` separately.
- Built on `mcp-handler@2.6.0` + `@modelcontextprotocol/server@2.6.0` + `zod@4.6.7`, using `registerTool` with full `z.object(...)` schemas and `withMcpAuth` reading `ctx.http.authInfo`.
- Enforced strict column enumeration in SQL queries so `restaurants.description` is never selected or returned to models or clients.
- Used `FOR UPDATE` row locking inside a Postgres transaction (`@neondatabase/serverless` `Pool`) for atomic single-use confirmation consumption and idempotent order reuse.
- Separated `frontend/` strictly as UI + Next.js rewrites to `BACKEND_URL` so auth cookies, `/mcp`, `/oauth`, and `/.well-known` share one public origin with no CORS issues.
