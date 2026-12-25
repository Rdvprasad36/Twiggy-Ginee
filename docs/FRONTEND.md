# Frontend (`frontend/`)
Next.js, Tailwind, @ai-sdk/react, ai, lucide-react. No database, no secrets.

`next.config` rewrites /api, /mcp, /oauth and /.well-known to `BACKEND_URL`. The browser and MCP clients see one
public address, so no CORS or cookie problems. Verify streaming through the rewrite early.

## Structure
    src/app/          login, signup, chat, profile, orders, orders/[id], consent
    src/components/   chat, tool-trace, ticket, dish-row, tracker, forms
    src/lib/          typed API client

## Look
The cart is a kitchen order ticket: the truth the user checks before saying yes. Everything else stays quiet.
| Token | Value | Use |
|---|---|---|
| surface | #F4F7F4 | page |
| ink | #15241C | text |
| leaf | #1F6B45 | primary, veg |
| turmeric | #F2B705 | waiting for yes |
| chili | #B42E1C | blocked and errors only |

Fonts: Bricolage Grotesque (headings), Atkinson Hyperlegible (body). Tabular numbers for prices.
Include dark mode and Indian veg (green dot) and non-veg (brown triangle) marks with text labels.

## Screens
- Chat: conversation left, ticket right (360px). On phones the ticket is a bottom bar that opens a sheet.
- Tool trace: one plain line per call ("Searched restaurants"), expandable. Blocks show the reason.
- Ticket: empty, draft (+ / - buttons), awaiting yes (countdown), second yes above 2000, tracking, expired.
- Profile: city, address, diet, allergen chips, budget, "Connect an AI assistant" with URL and token shown once.

## Quality
Works at 360px, keyboard usable, visible focus, contrast 4.5:1, loading/empty/error state everywhere,
reduced motion honoured, no raw HTML from data.

## Bonus, after everything else
Hinglish; voice with the browser Web Speech API (hide the mic where unsupported).
