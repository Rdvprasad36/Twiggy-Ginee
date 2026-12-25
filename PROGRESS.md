# Twiggy Genie — Build Progress

| Phase | Description | Status | Notes |
|---|---|---|---|
| 0 | Check env, scaffold `backend/` & `frontend/`, install pinned packages, verify Gemini smoke call | done | `gemini-3.5-flash-lite` smoke test passed (`OK`, `1768ms`). Key names verified, no secrets logged. |
| 1 | Schema + idempotent seed from `data/` (120 restaurants, 3000 dishes) | done | Run 1: 120 restaurants / 3000 dishes inserted. Run 2: 0 / 0 inserted. |
| 2 | Auth, profile, tokens, `/api/eval/token`, rate limits | done | Signup/login/logout, profile, personal tokens, `/api/eval/token`, Postgres rate limits. |
| 3 | Commerce core + REST API + guardrails + order simulator + tests | done | 12/12 unit tests + 5/5 live Neon Postgres integration tests passing. |
| 4 | MCP server (8 tools) + full order script | done | `scripts/test-mcp.ts` PASS on both `localhost:3001/mcp` and frontend rewrite `localhost:3000/mcp`. |
| 5 | Deploy both apps to Vercel; verify `/mcp` and streaming through frontend URL | done | Live: `twiggy-genie-web-alpha.vercel.app` (frontend) & `twiggy-genie-api-psi.vercel.app` (backend). Signup, eval token, streaming chat, and MCP order all PASS live. |
| 6 | Genie agent (Gemini only, confirmation gate, streaming) | done | 5/5 gate tests passing; live SSE streaming verified through frontend rewrite; G2 preference memory added. |
| 7 | Frontend screens (chat, ticket, tool trace, profile, orders, mobile sheet) | done | All 9 Next.js routes built; G2 `"Your usual"` suggestion pill wired. |
| 8 | Evals over all 40 intents in `data/intents.json`, real results in README | done | **40/40 passed (100.0%), 0 violations, avg 2.27 tool calls, p50 3921ms, p95 8140ms.** |
| 9 | OAuth 2.1 with PKCE and DCR for claude.ai and ChatGPT | done (code + build) | `/.well-known/*`, `/oauth/*`, and `/consent` built. |
| 10 | Final `ARCHITECTURE.md` and `README.md` from what was built | done | Updated with real eval numbers and verification proof. |

## Verification completed
- [x] `backend/`: `npm run typecheck` (0 errors)
- [x] `backend/`: `npm test` (`17/17` unit tests passed)
- [x] `backend/`: `npm run test:db` (`5/5` live Neon Postgres integration tests passed)
- [x] `backend/`: `npm run build` (20 routes)
- [x] `frontend/`: `npm run typecheck` (0 errors)
- [x] `frontend/`: `npm run build` (9 routes)
- [x] `npm run seed` run twice (120/3000 then 0/0)
- [x] `scripts/smoke-gemini.ts` (`gemini-3.5-flash-lite` -> `OK`)
- [x] `scripts/test-mcp.ts` on `localhost:3001/mcp` and `localhost:3000/mcp` (PASS)
- [x] Live Genie streaming on `localhost:3000/api/chat` (HTTP 200 SSE)
- [x] Full 40-intent eval (`40/40`, 0 violations)
- [x] Live Vercel deployment & verification (`https://twiggy-genie-web-alpha.vercel.app`)
