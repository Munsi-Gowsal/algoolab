# AlgoLAB — Binary Search Socratic Tutor

**Diagnose. Predict. Verify. Reflect. Teach, Don't Tell.**

AlgoLAB is a Gemini-powered Binary Search tutor that teaches instead of telling. Learners explain how to find `31` in `[3, 8, 12, 17, 23, 31, 38, 42, 56]`; Gemini diagnoses the specific misconception (sorted input, middle index, boundary update, stopping condition) and writes a targeted Socratic hint. A secure serverless backend enforces the three-turn, two-hint, one-clarification limits with a signed session token, so prompt wording is never the only safeguard. Gemini's structured output is validated with Zod, and a deterministic TypeScript validator independently verifies traces and optional predictions, so wrong claims are never shown as verified. Prompt-injection attempts consume a turn without leaking hints or the solution. Each run ends with an understanding label and an evidence-based Learning DNA summary with one next step. The API key stays server-side; no accounts or personal data.

## Tech Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Lucide icons
- **Backend:** Vercel Serverless Function (`/api/tutor.ts`) with Node.js `crypto`
- **AI:** Google Gemini Developer API (`responseMimeType: application/json`, `responseSchema`, `temperature: 0.2`)
- **Validation:** Zod + deterministic TypeScript Binary Search tracer & verifier
- **Testing:** Vitest (mocked `TutorModel`) + live smoke test script (`tsx`)

## Setup & Environment Variables

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set server-only variables:
   - `GEMINI_API_KEY`: Your Google AI Studio API key (never exposed to the client).
   - `GEMINI_MODEL`: Primary free-tier Flash-class Gemini model (e.g., `gemini-2.5-flash`).
   - `GEMINI_FALLBACK_MODEL`: Secondary free-tier Gemini model used only on `429` or `5xx` errors (e.g., `gemini-2.5-flash-lite`).
   - `SESSION_SECRET`: Random secret (32+ bytes) used for HMAC-SHA256 session tokens.
3. Run development / build / tests:
   ```bash
   npm run dev        # Vite frontend dev server (use `vercel dev` to run /api/tutor locally)
   npm run typecheck  # TypeScript strict check
   npm run build      # Production Vite bundle
   npm test           # Run Vitest unit, state-machine, and bundle-leak suites
   npm run smoke -- https://your-deployment.vercel.app
   ```

## Architecture

```
Browser (React + Vite)
   │  POST /api/tutor { action, token, history, message, prediction }
   ▼
Vercel Serverless (/api/tutor.ts)
    - 1. Gate 1: Body cap (16 KB), rate limit, Zod request check, HMAC token + SHA-256 history_hash (canonical NFC/LF history)
    - 2. Gate 2: Active run check (turn_count < 3, else HTTP 409)
    - 3. Gates 3–6: Static Show Solution, empty submit redirect, injection regex veto, plain solution phrase (Turn 3 ends with reveal)
    - 4. Gemini Client (/api/_lib/gemini.ts): 25s overall deadline, min(8s, remaining) per call, 400ms retry (>=10s), fallback (>=6s), Zod + repair retry, leak filter
    - 5. Validator + State Machine (/api/_lib/validator.ts, stateMachine.ts, dna.ts):
          Grounds integers/quotes -> Verifies trace & prediction -> Resolves corrected gaps -> Computes label & Learning DNA
```

## AI Integration & Prompt Structure

- **System instruction (`/api/_lib/prompt.ts`):** Embeds the official Binary Search Concept Card verbatim, the server-side reference trace for grading, Socratic hint policies (Level 1 smallest nudge vs. Level 2 range narrowing), and explicit untrusted-data framing around `<learner_message>` delimiters.
- **Structured output (`/api/_lib/schema.ts`):** Gemini returns only `intent`, `assessment`, `extracted_trace`, `claims`, `misconceptions`, and candidate text fields. It has no `hint_number`, `understanding_level`, or `solution` fields.
- **Resilience:** Calls share a 25 s overall request deadline (`min(8 s, remaining)` per call), retry `429`/`500`/`503` once after `400 ms` (when >= 10 s remain), then fall back to `GEMINI_FALLBACK_MODEL` (when >= 6 s remain). Schema repair and leak-filter regeneration share the same deadline (skipped if < 6 s remain). Persistent failures return `AI_UNAVAILABLE` (`503`) without consuming a turn or altering the token; the client enforces a `35 s` timeout and safe JSON parsing.

## Interaction Flow & Labels

- **Limits:** Maximum 3 learner turns; maximum 2 hints (or 1 neutral clarification on Turn 1 + maximum 1 hint). Empty, off-topic, and injection submissions consume 1 turn without a hint.
- **Correct gate:** `Demonstrated Understanding` (0 hints) or `Developing` (1–2 hints) requires Gemini `correct` **plus** all trace facts independently verified by `verifyTrace` **plus** zero `verified_incorrect` claims or predictions.
- **Reveal:** `Show Solution` (button or plain request) or exhausting Turn 3 sets `Getting Started` and reveals the static reference trace. `Show Solution` works even when Gemini is unavailable.

## Security Model

- Secrets (`GEMINI_API_KEY`, `SESSION_SECRET`) and reference solution data (`api/_lib/reference.ts`) exist only on the server; `tests/bundleLeak.test.ts` fails if reference trace markers or secret names appear in `src/`, `shared/`, or `dist/assets/`.
- Session tokens are HMAC-SHA256 signed (`timingSafeEqual`) with a 2-hour expiry and a chained SHA-256 `history_hash` so conversation history cannot be forged or replayed across runs.
- Multi-layer prompt-injection defense combines deterministic regex matching (including markdown-stripped and base64-decoded chunks), Gemini `injection` classification, server-side veto over `solution_request`, leak filtering, and server-owned state counters.
- Guest mode only: no cookies, no user accounts, no stored learner data, and no learner message logging.

## Known Limitations & Spec Notes

- **Stateless token replay:** Without a database, an old signed token from an earlier turn of the same run could theoretically be replayed with its matching earlier history. Impact is minimal because `Start New Run` is free and no scores or records are persisted.
- **In-memory rate limiting:** Per-IP rate limiting is best-effort per serverless instance because Vercel functions do not share memory across warm instances.
- **Free-tier quota:** Live Gemini requests depend on Google AI Studio free-tier RPM/RPD limits; if exhausted, the app degrades safely with `AI_UNAVAILABLE` (consuming no turn) while `Show Solution` continues to operate from static server data.

## Inspiration (No Code Reused)

All application code was written from scratch. Conceptual inspiration only:
- `github.com/JureZajc/algorithm-visualizer` & `github.com/dsviz/Data-Structures-Visualizer`: Binary Search step display (`low`, `mid`, `high`) and pre-reveal prediction framing.
- `github.com/dguywhoknows/algebra-step-checker`: Pairing AI diagnosis with deterministic step verification.
- `github.com/NavyashreeNS/ai-tutor` & `github.com/pranavsunilkumar/RootCause`: Misconception taxonomy and root-cause feedback.
- `github.com/rashmi09-sys/TutorOS`: Signed stateless session pattern.
- `github.com/jadrianlg16/learning-tutor` & `github.com/HasnaKhantouche/socrates-ai-tutor`: Socratic questioning structure.
