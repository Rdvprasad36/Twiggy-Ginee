# Twiggy Genie — Build Progress

| Phase | Description | Status | Notes |
|---|---|---|---|
| 0 | Check env, scaffold `backend/` & `frontend/`, install pinned packages, verify Gemini smoke call | partial | Node v22.14.0, npm 10.9.2, git 2.49.0. Both apps scaffolded & installed with exact pinned versions. Waiting on `backend/.env.local` for Gemini smoke call. |
| 1 | Schema + idempotent seed from `data/` (120 restaurants, 3000 dishes) | partial | `backend/scripts/seed.ts` written (idempotent `ON CONFLICT DO NOTHING`, batched). Waiting on `DATABASE_URL` in `backend/.env.local` to run against Neon. |
| 2 | Auth, profile, tokens, `/api/eval/token`, rate limits | done (code + build) | `auth.ts`, `ratelimit.ts`, signup/login/logout, profile, tokens, `/api/eval/token` implemented & built. |
| 3 | Commerce core + REST API + guardrails + order simulator + tests | done (unit-tested + build) | `eta.ts`, `hours.ts`, `guardrails.ts`, `search.ts`, `cart.ts`, `orders.ts`, all `/api/v1/*` routes implemented. 12/12 core unit tests pass. |
| 4 | MCP server (8 tools) + full order script | done (code + build) | `backend/src/app/mcp/route.ts` with `mcp-handler` v2 + `withMcpAuth`, `scripts/test-mcp.ts` ready. Needs live DB to execute end-to-end. |
| 5 | Deploy both apps to Vercel; verify `/mcp` and streaming through frontend URL | pending | Needs Vercel login/project setup & env vars. |
| 6 | Genie agent (Gemini only, confirmation gate, streaming) | done (unit-tested + build) | `gate.ts` (5/5 tests pass), `prompt.ts`, `tools.ts`, `/api/chat/route.ts` with rate limits & `llm_usage`. |
| 7 | Frontend screens (chat, ticket, tool trace, profile, orders, mobile sheet) | done (build) | All 9 Next.js routes built cleanly with design tokens, dark mode, veg/non-veg marks, SSE tracker, voice input. |
| 8 | Evals over all 40 intents in `data/intents.json`, real results in README | pending | `backend/scripts/eval.ts` ready (resumable, <=10 req/min, DB checks). Needs live DB + Gemini key. |
| 9 | OAuth 2.1 with PKCE and DCR for claude.ai and ChatGPT | done (code + build) | `/.well-known/*`, `/oauth/register`, `/oauth/authorize`, `/oauth/token`, and frontend `/consent` built. |
| 10 | Final `ARCHITECTURE.md` and `README.md` from what was built | partial | Written from actual code; live URL & eval numbers to be added after Phases 5 & 8. |

## Verification completed
- [x] `backend/`: `npm run typecheck` passed (0 errors)
- [x] `backend/`: `npm test` passed (`17/17` tests across `tests/core.test.ts` and `tests/gate.test.ts`)
- [x] `backend/`: `npm run build` passed (all 19 routes compiled with Next.js 16.5.3 Turbopack)
- [x] `frontend/`: `npm run typecheck` passed (0 errors)
- [x] `frontend/`: `npm run build` passed (all 9 routes compiled with Next.js 16.5.3 Turbopack)
- [ ] Live Neon seed (waiting on `backend/.env.local`)
- [ ] Live Gemini smoke call (waiting on `backend/.env.local`)
- [ ] Live MCP end-to-end order script (waiting on Neon DB)
- [ ] Live Vercel deploy & streaming check (waiting on Vercel login)
- [ ] Live 40-intent eval run (waiting on Neon DB + Gemini key)
