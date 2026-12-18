<p align="center"><img src="https://promptforge-seven-gamma.vercel.app/logo.png" width="120" alt="PromptForge logo" /></p>

<p align="center"><a href="https://promptforge-seven-gamma.vercel.app"><img src="https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=for-the-badge&logo=vercel" alt="Live demo" /></a> <img src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs" alt="Next.js" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Python-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" /></p>

# PromptForge — PROMPT / FORGE / PROVE

**Live demo:** https://promptforge-seven-gamma.vercel.app  
**Demo login:** `demo@promptforge.app` / `demo1234` (prefilled on the login page; demo data only)

**Swiss-poster prompt engineering & LLM evaluation studio.** Cream paper, black ink, poster red; generated anvil + `>_` logo (`public/logo.png`).

PromptForge is a prompt management + evaluation studio: a versioned prompt
library with line-by-line diffs and rollback, a streaming playground with
token/latency/cost metering, datasets of real (awkward) cases, eval runs with
real scorers and head-to-head version compares, and a trace explorer with
timing waterfalls. **Engines (honest labels everywhere):** default is **Live free AI** — a real
keyless Pollinations call (`text.pollinations.ai`, $0.00), throttled sequentially
for evals. BYOK (Groq/Gemini/OpenAI/Anthropic) and an offline demo engine are
also available. If the free service is rate-limited/unavailable, results fall
back to demo and are labelled demo-fallback per case — never passed off as live.
Scores are always computed from the actual outputs by the real scorers.

> **Attribution:** 100% original code written for this portfolio. The product
> pattern — prompt versioning, datasets, evals, traces — is inspired by the
> open-source [Langfuse](https://github.com/langfuse/langfuse) project (MIT
> core, ~39k stars). No Langfuse code is used.

## Demo

- Login: `demo@promptforge.app` / `demo1234`
- Seeded with 6 prompts (courier support replies in Roman Urdu/English, SQL
  generator, Urdu→English translator, Flutter code reviewer, ticket
  classifier, meeting-notes actions), 4 datasets, 8 historical eval runs
  (computed by actually running the scorers) and 8 traces.

## What's inside

| Bench | Highlights |
|---|---|
| **Dashboard** | Pass-rate trend bars, cost by model, most-used prompts, regression alerts |
| **Prompt library** | `{{variables}}`, tags, search, duplicate, JSON import/export, stamped version history, LCS line diff, one-click rollback |
| **Playground** | Variable forms, 7 models with price table, temperature/top-p/max-tokens sliders, streaming output, measured latency, token estimate, cost to 5 decimals, auto-saved traces |
| **Datasets** | Case tables bound to prompts, add/edit/delete, real CSV import/export (quoted-field safe) |
| **Eval runs** | Per-case scoring (keyword coverage, similarity, JSON/SQL/tone hard rules, demo LLM-judge), pressure-dial pass gauge, progress, regression toast vs previous run, **head-to-head** two versions with winner stamp + case-flip table |
| **Traces** | Filter by model/status/search, detail drawer with timing waterfall, 👍/👎 feedback stored, delete with undo |
| **Settings** | BYOK keys (localStorage only, sent direct to provider), default model, price table, demo reset |

Plus: Cmd/Ctrl+K command palette, toasts with undo, localStorage persistence,
mobile-safe layout (tables scroll inside panels), `prefers-reduced-motion`
respected.

### Demo engine vs live
Without keys, a deterministic demo engine answers based on prompt intent +
variables — and newer prompt versions genuinely answer better (they follow
the rules the version added), so evals and head-to-head compares are
meaningful offline. Paste a key in **Settings & keys** and the same UI calls
Groq / Gemini / OpenAI / Anthropic directly from the browser.

## Stack

- **Next.js 15 + TypeScript + React 19**, minimal deps, hand-written CSS
  (bone paper / charcoal / molten copper, Zilla Slab + Familjen Grotesk +
  IBM Plex Mono via `next/font/google`)
- **FastAPI eval runner** in `services/api/` — dataset execution + scorers
  (exact/contains/regex/coverage/length, embedding-similarity stub,
  LLM-as-judge prompt builder), optional live provider calls via env keys
- **PostgreSQL** schema in `db/schema.sql` (prompts, versions, datasets,
  cases, eval runs/results, traces) — Neon/Supabase free-tier ready
- API routes: `/api/health`, `/api/prompts?tag=`, `/api/evals?promptId=`,
  `/api/traces?status=&model=`

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build

# optional eval runner service
cd services/api
pip install -r requirements.txt
uvicorn main:app --reload --port 8106
```

## Design

"Blacksmith forge meets typesetter's workshop": warm bone paper, charcoal
ink, molten copper/ember accents, slab-serif display type, mono for prompts
and scores, stamped version marks, ruler decorations, and pass-rate gauges
drawn as pressure dials. No purple gradients, no glassmorphism.

## Architecture

- Next.js 15 (App Router) + TypeScript + React 19, hand-written CSS design system (no UI kit).
- Seeded demo state in the browser (`localStorage`) so the live demo runs with zero keys and zero cost; numbers on screen are computed from that data.
- Node.js API routes under the app's `api/` folder mirror the domain for health/stats/data checks.
- `db/schema.sql` (+ seed where present) is the PostgreSQL schema for a production deployment on a free tier such as Neon or Supabase.
- `services/api/` — optional Python FastAPI service (see below); the web demo does not depend on it.

## Environment, keys and honest demo scope

- The live demo runs in seeded demo mode with **zero paid keys**. Where an AI/provider feature exists, the UI labels the actual engine used (live free API, your own key, or demo fallback) — demo output is never presented as a live model.
- Bring-your-own-key (BYOK) keys, where supported, are entered in Settings and stored only in your browser's `localStorage`; they are never committed to this repository.
- For a production database, copy `.env.example` to `.env.local` (where present) and set `DATABASE_URL` to a free Neon/Supabase PostgreSQL connection string after running `db/schema.sql`. Never commit a real `.env` file.

## License

MIT © 2026 Muhammad Ammar Amjad. See [LICENSE](LICENSE).

Pattern inspiration: Langfuse (MIT core). Original code; no source copied.
