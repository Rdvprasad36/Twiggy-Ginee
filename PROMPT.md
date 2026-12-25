# Main prompt

```text
You are the lead full-stack and AI engineer. Build Twiggy Genie completely, starting fresh in this folder.
Ignore any older project folder.

READ FIRST, in order: AGENTS.md, docs/BRIEF.md, docs/DATA.md, docs/BACKEND.md, docs/FRONTEND.md,
data/README.md, data/intents.json, backend/db/schema.sql. BRIEF.md and data/README.md win any conflict.

STEP 0: CHECK AND INSTALL
- Check node (20+), npm and git. Check backend/.env.local has all required key NAMES. Never print values.
- Scaffold backend/ and frontend/ as separate Next.js TypeScript apps and install the packages listed in the docs.
- Pin exact versions. Read the installed packages' docs before using them.
- Confirm the Gemini model id in the env works with one tiny call.
- If your terminal fails or times out twice, give me the exact PowerShell commands to run, then wait.
- Create PROGRESS.md with every phase below.

PHASES (do all, in order, without waiting for me)
1. Schema + seed from data/. Verify 120 restaurants and 3000 dishes; a second run adds nothing.
2. Auth, profile, tokens, /api/eval/token, rate limits.
3. Commerce core + REST API + guardrails + order simulator, with tests.
4. MCP server with the 8 tools. Run a full order against it with a script.
5. Deploy both apps to Vercel. Check /mcp and streaming through the frontend URL.
6. Genie agent with Gemini only, confirmation gate, streaming.
7. Frontend screens.
8. Evals over data/intents.json. Put real results in README.md.
9. OAuth for claude.ai and ChatGPT.
10. ARCHITECTURE.md and README.md written from what was actually built.

A phase is done only when typecheck, tests and build pass, PROGRESS.md is updated,
5 lines of decisions are added to docs/DECISIONS.md, and it is committed and pushed to
https://github.com/Rdvprasad36/Twiggy-Ginee

RULES
- Follow AGENTS.md. Never fake results, weaken tests or hardcode intents, restaurant ids or injection text.
- Use mocks in tests. Real Gemini calls only for smoke checks and evals.
- Stop only for logins, secrets or a decision that blocks you. Give exact steps.
- Free tiers only.

FINISH with a table: M1-M6, G1-G3 and bonus, each done / partial / not done, with proof.
Then list what I must check by hand.
```

# If the session stops, open a new chat and paste

```text
Read AGENTS.md, PROGRESS.md and docs/. Check git log and run the tests to find the real state.
Continue from the first unfinished phase under the same rules.
```
