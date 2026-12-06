# Bill Decoder — Utility Bill Decoder (10P App Challenge 001)

Reads K-Electric, LESCO and IESCO electricity bill images, extracts the non-identifying billing details
(Level 1), answers questions about the bill in plain English (Level 2), and generates `level1.csv` /
`level2.csv` from the challenge templates. The web app and the CSV generator use the same code.

> The same README is also at [`source/README.md`](source/README.md), the location the challenge guide asks for.

Demo video (2:45, real model, not sped up): [`demo/demo.webm`](demo/demo.webm).

## Runtime and dependencies

- Node.js **26 LTS** (`engines: >=26`), npm **11**
- Exact dependency versions are pinned in [`source/package-lock.json`](source/package-lock.json) (install with `npm ci`).
- Nx 24 monorepo in `source/`: `apps/backend` (NestJS 12), `apps/frontend` (React 19 + Vite 8 + Tailwind 4),
  `libs/contracts` (zod schemas shared by both), `apps/backend-e2e`, `apps/frontend-e2e` (Playwright).

## Setup

```bash
cd source
npm ci
cp .env.example .env
# edit .env: MODEL_PROVIDER, EXTRACTION_MODEL, ANSWER_MODEL and the API key for that provider
```

`.env.example` lists every variable the code reads. Only the key for the chosen provider is needed.

## Start the app

```bash
cd source
npx nx run-many -t serve -p backend frontend
```

- App: <http://localhost:4200> (upload a bill, see details, ask questions, generate CSVs on the _Batch results_ page)
- API: <http://localhost:3000/api/health>

If the key is missing the app still starts and shows a "not configured" banner; uploads return a clear error.

## Generate the CSV files

From `source/` (defaults shown; paths are relative to `source/`):

```bash
npx nx run backend:generate -- --bills ../docs/test/bills --templates ../docs/test/csv --out ../output
```

- Writes `output/level1.csv` (one JSON per bill) and `output/level2.csv` (one answer per row),
  keeping the template's columns, row order, `bill_id`, `question_id` and `question`.
- Runs are resumable: results are cached in `source/.cache/` (non-identifying facts and answers only,
  never images). Add `--fresh` to clear the cache and recompute. `--concurrency N` limits parallel AI calls.
- Exit code `0` = all bills ok, `1` = finished with per-bill failures (cells still filled), `2` = fatal error.

The same run is available in the app on the **Batch results** page (folders relative to the repository root).

## Tests

From `source/`:

```bash
npx nx run-many -t lint typecheck test          # unit tests (no API key needed)
npx nx run-many -t e2e                          # API e2e + browser e2e in fake-AI mode
npx playwright install chromium                 # once, before the browser e2e tests
npx nx run backend:eval                         # real models vs hand-checked training references
npx nx run backend:eval -- --answers            # also checks key answer numbers
```

`AI_MODE=fake` replays recorded transcriptions of the training bills so the whole app can be tested
without an API key.

## AI usage

| Category               | Used                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Models in the solution | OpenAI **`gpt-5-mini`** for both bill reading (vision) and question answering — the configuration used to generate `output/`. The code only accepts the challenge's allowed models and refuses to start with any other (`ALLOWED_MODELS` in `source/apps/backend/src/config/env.ts`): `gpt-5-mini`, `gpt-4.1-mini`, `claude-haiku-4-5`, `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash`, `gemini-3.1-flash-lite`. Only `gpt-5-mini` was used for the submitted results. |
| APIs / services        | OpenAI Chat Completions API through LangChain (`langchain`, `@langchain/openai`) and LangGraph (`@langchain/langgraph`); `@langchain/anthropic` and `@langchain/google-genai` are installed only for the optional providers. No ready-made invoice/receipt extraction service (Azure prebuilt-invoice, Textract AnalyzeExpense, Mindee) is used.               |
| OCR                    | none                                                                                                                                                                                                                                                                                                                                                           |
| AI coding tools        | GitHub Copilot (VS Code agent mode, Claude Opus) with Spec Kit (`/speckit-*` commands) and the Ponytail ruleset                                                                                                                                                                                                                                                |

Prompts used by the solution: [`source/apps/backend/src/ai/prompts/`](source/apps/backend/src/ai/prompts/).
Specification, plan and task list: [`specs/001-utility-bill-decoder/`](specs/001-utility-bill-decoder/).
LLM trajectory (coding-agent prompts, responses and tool calls): [`trajectory/copilot-chat.md`](trajectory/copilot-chat.md).

## Key design decisions

1. **The model transcribes, code normalises.** The vision model returns each value _as printed_ with the
   label it was read from (evidence). Code converts amounts (`Rs. 19,964/-`, `38209CR` → `-38209`),
   dates and months. A value without evidence becomes `null`.
2. **Consistency checks, then a targeted re-read.** Charge lines vs printed subtotal, readings vs units,
   charges + taxes vs current bill, payable amounts, date order. If a check fails, the model re-reads only
   the disputed fields. Values are never "fixed" to make sums work; values that still disagree are kept as
   printed and shown with a **Verify** badge.
3. **Numbers in answers come from code.** The question-answering agent (LangChain `createAgent` on
   LangGraph) has 12 deterministic tools (history stats, seasons, trends, forecasts, payment checks, tax share,
   bill estimate, set-aside, safe arithmetic). A grounding check rejects any number in an answer that is not in
   the bill facts or a tool result and asks the model to correct it once.
4. **Privacy.** The schemas have no identifier fields, the prompts forbid them, and a PII filter removes
   CNIC/reference/account/meter-number patterns from everything that leaves the backend. Uploaded images are
   kept in memory only for the request.
5. **One code path.** The CLI, the API and the app share the same extraction and answering services.

## Known limitations

- Accuracy depends on the chosen vision model; run `nx run backend:eval` after changing models or prompts.
- Training references for summary-style LESCO/IESCO bills mark the charge-line mapping as uncertain; the
  guide does not show a worked example for those layouts.
- Net-metered bills with several meter rows leave Level 1 readings `null` unless one row clearly matches the
  billed units.
- Creased or tilted photos with faint print can shift a row in the LESCO/IESCO "Bill Charges Breakdown"
  table. The consistency checks catch this and trigger a re-read with denser 2x-zoomed crops (this fixed
  test bill IESCO_0002); if the values still disagree they are flagged for the user to verify.
- Bill estimates scale this bill's own rates linearly; tariff slabs and future rate changes are not modelled.
- Sessions are in memory (2 h TTL); restarting the backend clears them. Single-user tool, no login.

## Planned next

Processed-bill history and duplicate-bill detection (exact match by the image SHA-256 that is already
computed, plus a facts fingerprint for re-photos of the same bill).
