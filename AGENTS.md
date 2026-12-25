# Rules for the coding agent
1. `backend/` owns data, rules, keys and the agent. `frontend/` only displays and sends actions. No business rule in the frontend.
2. `user_id` comes only from the verified token, never from arguments or request bodies.
3. Diet and allergen checks are code in `backend/src/core/guardrails.ts`, run at add, preview and place.
4. Chat can only add restrictions, never loosen the profile.
5. Restaurant descriptions never reach the model or any API/tool output.
6. Totals come from the database. place_order needs a valid, unexpired, unused confirmation id.
7. Keep dataset ids (R001, D0001) exactly as they are.
8. One LLM only: Gemini. Free tiers only.
9. Public repo: never commit `.env.local`, never print or log secrets.
10. Never claim something works without running it. Show the output.
