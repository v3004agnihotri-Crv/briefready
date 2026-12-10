# BriefReady

Paste a client's project request and get an editable draft brief. Every point is labelled **Confirmed**, **Unclear** or **Missing**, confirmed and unclear points quote the client's exact words, and nothing the client did not say is presented as a fact.

Built for **CodeElitePune 2026 (HackWithPune), Round 2: The Build**, by Varun Sharma (solo).

- **Live link:** https://briefready-kohl.vercel.app
- **Problem statement:** BriefReady: Project Brief Review

## What it does

1. Paste one project request (from chat or email). The original stays visible next to the review, with the cited words highlighted.
2. BriefReady finds the deliverables, features, dates, budget and responsibilities the request states, and labels each one Confirmed or Unclear with its quote.
3. Vague words like "modern", "ASAP" or "a few" are flagged, and decisions the request does not settle (deadline, budget, pages, features, content owner, revisions, hosting, devices, definition of done, design reference) are listed as Missing.
4. The **Brief** and **Checklist** are built only from Confirmed points; everything else reads "To be confirmed".
5. The **Questions** tab gives a short, prioritised list of questions for the client.
6. Every label, field, checklist item and question can be edited, then copied with one click (or **Copy all** for the whole brief).

## How it stays honest: quote-locked review

The AI only suggests. Code decides.

| Step | Where | What happens |
| --- | --- | --- |
| Mask | Browser (`lib/redact.ts`) | Emails, phone numbers and links are replaced with placeholders before the text leaves the browser, and restored after. |
| Extract | Server (`lib/ai.ts`) | An AI model (Gemini, with Groq as backup) returns points as JSON, each with the exact words it relies on. Malformed output is dropped. |
| Verify | `lib/analyze.ts` + `lib/text.ts` | Every quote is searched for in the request (ignoring case, spacing and quote style). If it is not there, the point is downgraded to Unclear and marked "quote not found". A deadline, budget, page count or revision count that rests on a vague word is also downgraded. |
| Rules | `lib/rules.ts` | A hand-written vague-word list and a checklist of 10 standard decisions run without the AI, so vague words and missing decisions are always found. |
| Build | `lib/analyze.ts` | Brief and checklist use Confirmed points only. Questions are sorted blocker → high → medium → low and capped at 8. |

If no AI key is set or the AI fails, the app still works and shows a rule-based review with a clear notice.

## Architecture

```
Browser (Next.js page)            Server (Next.js API route)          AI provider
-----------------------           ---------------------------         -----------
paste request
mask private details  ──masked text──▶  size + rate limits
                                         extractPoints()  ──prompt──▶  Gemini / Groq
                                         validatePoints() ◀──JSON────
                                         analyze(): verify quotes,
                                         vague words, missing decisions
show review, highlight ◀──review──────
edit brief / checklist /
questions, copy
```

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, plain CSS (light and dark mode, keyboard accessible, labels use text and icons, not colour alone)
- **Backend:** one serverless API route, `app/api/review/route.ts`
- **AI:** Google Gemini API (`gemini-flash-lite-latest` for speed, JSON schema output); Groq (`llama-3.3-70b-versatile`) as optional backup
- **Tests:** Vitest, `tests/trust.test.ts`
- **Hosting:** Vercel
- **No database, no login, no integrations.** Nothing is stored.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then paste your GEMINI_API_KEY
npm run dev                  # open http://localhost:3000
npm test                     # run the trust-layer tests
```

Get a free Gemini key at https://aistudio.google.com. Without a key the app runs in rule-based mode.

## Privacy, security and human oversight

- No accounts and no storage. The request lives only in the browser tab.
- Emails, phone numbers and links are hidden before the text is sent to the AI.
- The API key stays on the server. Input is limited to 5,000 characters and 10 reviews per minute per IP.
- The prompt treats the request as data, so instructions hidden in a request are ignored, and the quote check stops the AI from confirming anything not in the text.
- The output is a draft. The user can change any label and edit every field before copying, and decides what to send.

## Known limitations

- Vague-word and decision lists are English-only.
- The rate limit is per server instance (best effort on serverless).
- The AI can miss a requirement; the user should still read the request.

## Round 3 improvements (named in Round 2)

1. **Clarification loop:** paste the client's reply; answered questions move items from Missing or Unclear to Confirmed with the new quote.
2. **Project-type templates:** decision checklists tuned for website, mobile app, logo/branding and landing page.
3. **Export and language:** download the brief as PDF or Markdown, and generate client questions in Hindi.

## Tools and AI disclosure

- Code written during the Round 2 build window (from Dec 7, 2026, 10:00 IST).
- Claude (Anthropic) was used as an AI coding assistant for planning, code generation and review. I reviewed, tested and deployed the code myself.
- The app calls the Google Gemini API (and optionally Groq) at runtime.
- Open-source: Next.js, React, TypeScript, Vitest. No templates or earlier code reused.
