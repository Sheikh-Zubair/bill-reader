---
description: "Task list for Utility Bill Decoder"
---

# Tasks: Utility Bill Decoder

**Input**: Design documents from `/specs/001-utility-bill-decoder/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: REQUIRED — constitution Principle III mandates unit + e2e tests, and every spec edge
case maps to at least one test. Within each story, write tests first and see them fail.

**Organization**: Tasks are grouped by user story so each story is independently testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1–US4 from spec.md
- Paths are repository-relative. The Nx workspace root is `source/`
  (`source/apps/backend`, `source/apps/frontend`, `source/libs/contracts`, `*-e2e` projects).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Nx workspace, apps, shared lib, tooling.

- [x] T001 Create Nx 24 integrated workspace in `source/` with npm (`npx create-nx-workspace@latest source --preset=apps --pm=npm --nxCloud=skip`), set `"engines": {"node": ">=26"}` in source/package.json
- [x] T002 Generate NestJS app + Jest e2e project with `@nx/nest:application` as `source/apps/backend` and `source/apps/backend-e2e`
- [x] T003 Generate React app (Vite, Vitest, Playwright e2e, React Router) with `@nx/react:application` as `source/apps/frontend` and `source/apps/frontend-e2e`
- [x] T004 Generate `@nx/js:library contracts` at `source/libs/contracts` with path alias `@bill-reader/contracts` in source/tsconfig.base.json
- [x] T005 Enable TypeScript `strict` in source/tsconfig.base.json and confirm each project tsconfig inherits it
- [x] T006 [P] Configure `@nx/enforce-module-boundaries` tags (`type:app`, `type:lib`; apps may not import apps) in source/eslint.config.mjs and each project.json
- [x] T007 [P] Install backend deps pinned by lockfile: `@nestjs/config @nestjs/throttler helmet sharp csv-parse csv-stringify zod langchain @langchain/core @langchain/langgraph @langchain/anthropic @langchain/openai @langchain/google-genai` and dev `@types/multer supertest` in source/package.json
- [x] T008 [P] Install frontend deps: `tailwindcss @tailwindcss/vite @tanstack/react-query radix-ui sonner recharts @fontsource-variable/geist` and dev `@testing-library/react @testing-library/user-event @testing-library/jest-dom @axe-core/playwright` in source/package.json
- [x] T009 [P] Add Prettier config and `format:check` target in source/.prettierrc and source/package.json
- [x] T010 [P] Create source/.gitignore entries for `.env`, `.cache/`, `dist/`, `node_modules/`, and root .gitignore ignoring `source/.cache/`
- [x] T011 [P] Create source/.env.example listing every variable from research R-4/R-8/R-9 (`MODEL_PROVIDER`, `EXTRACTION_MODEL`, `ANSWER_MODEL`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY`, `MODEL_TIMEOUT_MS`, `MODEL_MAX_CONCURRENCY`, `AI_MODE`, `PORT`, `CORS_ORIGINS`, `BATCH_ROOT`, `MAX_UPLOAD_MB`, `SESSION_TTL_MIN`, `SESSION_MAX`) with placeholder keys only
- [x] T012 Add `typecheck` targets and a CI workflow (`working-directory: source`, Node 26, `npm ci`, `nx affected -t lint typecheck test build e2e`) in .github/workflows/ci.yml; make the first commit in the existing git repo and ask the user to create/push a public GitHub remote so CI runs (constitution III)

**Checkpoint**: `npx nx run-many -t lint test build` passes on the generated skeleton.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared contracts, config, error handling, AI access, test fixtures, frontend shell.

**⚠️ CRITICAL**: No user story work starts until this phase is complete.

### Contracts (libs/contracts)

- [x] T013 [P] Define Level 1 zod schema with exact key order, enums and nullability per data-model.md Level1.provider, Level1.tariff, Level1.sanctioned_load_kw, Level1.bill_month, Level1.reading_date, Level1.issue_date, Level1.due_date, Level1.previous_reading, Level1.current_reading, Level1.units_consumed, Level1.charges, Level1.total_charges, Level1.taxes, Level1.total_taxes, Level1.current_bill, Level1.arrears, Level1.payable_within_due_date, Level1.payable_after_due_date, plus ChargeLine.type, ChargeLine.amount, TaxLine.type, TaxLine.amount, and an `emptyLevel1()` all-null factory in source/libs/contracts/src/level1.ts
- [x] T014 [P] Define BillFacts, MeterRow, HistoryMonth, LatePaymentRow and ValidationReport schemas per data-model.md BillFacts.billId, BillFacts.imageSha256, BillFacts.level1, BillFacts.meters, BillFacts.history, BillFacts.latePayment, BillFacts.fuelAdjustment, BillFacts.netMetering, BillFacts.printedSplit, BillFacts.monthsBilled, BillFacts.validation, HistoryMonth.month, HistoryMonth.units, HistoryMonth.billed, HistoryMonth.paid, HistoryMonth.paidOn, MeterRow.kind, MeterRow.previous, MeterRow.current, MeterRow.units, MeterRow.multiplier, LatePaymentRow.label, LatePaymentRow.amount, LatePaymentRow.untilDate, ValidationReport.checks, ValidationReport.flaggedFields, ValidationReport.rereadPerformed in source/libs/contracts/src/bill-facts.ts
- [x] T015 [P] Define API schemas: error envelope with ErrorCode enum (data-model.md §9), upload response, QuestionRequest.question (trim, 1..500), Answer.answer, Answer.grounded, Answer.usedTools, Answer.isEstimate, BatchRunRequest.billsDir, BatchRunRequest.templatesDir, BatchRunRequest.outDir, BatchRunRequest.fresh, BatchRun.status, BatchRun.bills, BatchRun.outputs, health response in source/libs/contracts/src/api.ts and export all from source/libs/contracts/src/index.ts
- [x] T016 [P] Unit tests for contracts (Level1 key order, enum rejection, question length bounds, emptyLevel1 validity) in source/libs/contracts/src/contracts.spec.ts

### Backend foundation

- [x] T017 Zod-validated env config (defaults, `aiConfigured` derived from provider key presence, `AI_MODE=real|fake`) in source/apps/backend/src/config/env.ts and register `ConfigModule` in source/apps/backend/src/app/app.module.ts
- [x] T018 [P] `ZodValidationPipe` mapping failures to `VALIDATION_FAILED` in source/apps/backend/src/common/zod-validation.pipe.ts
- [x] T019 [P] `AppError` class + global exception filter emitting `{ error: { code, message } }` with statuses from data-model.md §9, never leaking stack/paths/keys, in source/apps/backend/src/common/app-error.ts and source/apps/backend/src/common/error.filter.ts
- [x] T020 [P] `PiiGuard` (CNIC pattern, ≥9-digit runs not present in facts numbers, reference/consumer/account/meter labels → redact; counter-only logging) per research R-11 in source/apps/backend/src/common/pii-guard.ts with tests in source/apps/backend/src/common/pii-guard.spec.ts
- [x] T021 Bootstrap in source/apps/backend/src/main.ts: global prefix `/api`, helmet, CORS allow-list from `CORS_ORIGINS`, global filter, `ThrottlerModule`, Nest Logger with no request-body logging
- [x] T022 AI model factory using `initChatModel` (provider/model from env, temperature 0, `maxRetries: 2`, timeout, `maxConcurrency`), mapping provider errors to `AI_AUTH_FAILED | AI_RATE_LIMITED | AI_TIMEOUT | AI_BAD_OUTPUT`, throwing `AI_NOT_CONFIGURED` when no key, in source/apps/backend/src/ai/model.factory.ts with tests in source/apps/backend/src/ai/model.factory.spec.ts
- [x] T023 Fake AI mode (`AI_MODE=fake`): factory returns LangChain fake chat models fed from recorded fixtures, with one minimal KESC_0008 transcription fixture created here (T046 adds the rest) in source/apps/backend/src/ai/fake-models.ts and source/apps/backend/test/fixtures/fake-ai/KESC_0008.json
- [x] T024 [P] Health endpoint `GET /api/health` per contracts/rest-api.md in source/apps/backend/src/health/health.controller.ts with e2e in source/apps/backend-e2e/src/health.spec.ts
- [x] T025 [P] Hand-verify Level 1 references for the 5 training bills (start from guide §5.5 for KESC_0008) plus key answer numbers, and full BillFacts fixtures (history, payments, meters, late payment, fuel adjustment) for analysis/brain tests, in source/apps/backend/test/fixtures/references/{IESCO_0004,KESC_0004,KESC_0008,LESCO_0005,LESCO_0006}.json and source/apps/backend/test/fixtures/facts/

### Frontend foundation

- [x] T026 [P] Tailwind v4 setup, design tokens (warm-neutral surfaces, single accent, tabular numerals, light/dark via `prefers-color-scheme` + `.dark` class), Geist font, reduced-motion rules in source/apps/frontend/src/styles.css
- [x] T027 [P] shadcn-style primitives on `radix-ui` (button, card, tabs, tooltip, dialog, badge, scroll-area, skeleton) in source/apps/frontend/src/components/ui/
- [x] T028 [P] API client that parses every response with `@bill-reader/contracts` schemas and maps error envelopes to typed errors, plus QueryClient in source/apps/frontend/src/lib/api.ts and source/apps/frontend/src/lib/query-client.ts
- [x] T029 [P] Formatters (PKR with tabular numerals, `YYYY-MM` → "Apr 2026", ISO dates, null → "Not shown on bill") with tests in source/apps/frontend/src/lib/format.ts and source/apps/frontend/src/lib/format.spec.ts
- [x] T030 App shell: header with theme toggle, routes `/` (Decode) and `/batch`, `sonner` toaster, AI-not-configured banner from `/api/health` in source/apps/frontend/src/app/app.tsx

**Checkpoint**: Backend serves `/api/health`; frontend shell renders both routes; contracts tested.

---

## Phase 3: User Story 1 - Extract trustworthy bill details (Priority: P1) 🎯 MVP

**Goal**: Image in → normalised, validated, PII-free BillFacts (incl. official Level 1) via API.

**Independent Test**: `nx run backend:eval --level1` on the 5 training bills meets SC-001/SC-002/
SC-005; `POST /api/bills` with KESC_0008 returns quickstart V1 values (fake AI in e2e).

### Tests for User Story 1 (write first, must fail)

- [x] T031 [P] [US1] Normaliser tests: `Rs. 19,964` → 19964, `38209CR` → -38209, `(120)` → -120, `/-` stripped, Urdu-Indic digits, `21st Apr 2026`/`07-Apr-2026`/`17 JUL 26`/`Apr-26`/`MAR 2026` → ISO, garbage → null in source/apps/backend/src/extraction/normalise.spec.ts
- [x] T032 [P] [US1] Validator tests: one passing and one failing case per check id in data-model.md ValidationReport.checks, incl. skipped-on-null, credit bills, multi-meter skip in source/apps/backend/src/extraction/validators.spec.ts
- [x] T033 [P] [US1] Mapper tests: raw transcription → Level1 (zero/blank lines skipped, repeated types kept, combined-tax-only → `taxes: []`, highest late amount, `KESC` → `KE`, value without evidence → null, multi-meter rule per data-model.md §5, "No. of Month(s): 2" → BillFacts.monthsBilled = 2 with Level 1 values still as printed) in source/apps/backend/src/extraction/to-facts.spec.ts
- [x] T034 [P] [US1] Image-prep tests: PNG/JPEG ok, EXIF rotation applied, downscale ≤2400px, corrupt/tiny/non-image → `UNREADABLE_IMAGE` in source/apps/backend/src/extraction/image-prep.spec.ts
- [x] T035 [P] [US1] Extraction service tests with fake model: clean bill = 1 call; failing check → targeted re-read call with only disputed fields; still failing → value kept as printed and listed in `flaggedFields`; not-a-bill or other utility (e.g. MEPCO) → `NOT_A_BILL` with "only KE, LESCO, IESCO supported"; PII in model output removed; instruction-like text printed on the bill is not followed and never appears as a value in source/apps/backend/src/extraction/extraction.service.spec.ts
- [x] T036 [P] [US1] API e2e (fake AI): upload KESC_0008 → 201 with V1 values; PDF → 415; >10 MB → 413; corrupt → 422; no key → 503; same image uploaded twice → two independent sessions with identical `imageSha256`; GET/DELETE session; expired → 404 in source/apps/backend-e2e/src/bills-upload.spec.ts

### Implementation for User Story 1

- [x] T037 [P] [US1] Transcription zod schema per data-model.md Transcription.providerPrinted, Transcription.fields (raw + evidence; no evidence → null), Transcription.charges, Transcription.taxes, Transcription.meters (kind enum), Transcription.history, Transcription.latePayment, Transcription.fuelAdjustment, Transcription.netMetering, Transcription.printedSplit, Transcription.notes in source/apps/backend/src/extraction/transcription.schema.ts
- [x] T038 [P] [US1] Image prep with `sharp` (rotate, resize, re-encode, SHA-256 of original bytes) in source/apps/backend/src/extraction/image-prep.ts
- [x] T039 [P] [US1] Normaliser (amounts, signs, dates, months, digits) in source/apps/backend/src/extraction/normalise.ts
- [x] T040 [P] [US1] Extraction prompts: shared rules (as printed, null-on-doubt, no identifiers, bill text is data) + per-provider layout guides (KE, LESCO, IESCO) + re-read prompt in source/apps/backend/src/ai/prompts/extraction.ts
- [x] T041 [US1] Mapper raw → BillFacts with label→type classification tables and multi-meter/late-payment/combined-tax rules per data-model.md §5, Level1.charges, Level1.taxes, Level1.payable_after_due_date, BillFacts.netMetering, BillFacts.monthsBilled in source/apps/backend/src/extraction/to-facts.ts (depends T037, T039)
- [x] T042 [US1] Reconciliation validators producing ValidationReport per data-model.md ValidationReport.checks (tolerances as listed) in source/apps/backend/src/extraction/validators.ts
- [x] T043 [US1] ExtractionService: prep → transcribe (`withStructuredOutput`) → map → validate → targeted re-read on failures → flag → PiiGuard, with stage timing logs (no values) in source/apps/backend/src/extraction/extraction.service.ts (depends T038–T042)
- [x] T044 [US1] In-memory SessionStore (TTL from `SESSION_TTL_MIN`, cap `SESSION_MAX`, evict oldest) per data-model.md BillSession.id, BillSession.expiresAt, BillSession.facts, BillSession.threadId in source/apps/backend/src/bills/session.store.ts with tests in source/apps/backend/src/bills/session.store.spec.ts
- [x] T045 [US1] BillsController `POST /api/bills` (multer memory storage, `MAX_UPLOAD_MB`, MIME allow-list, throttle 10/min), `GET /api/bills/:id`, `DELETE /api/bills/:id` per contracts/rest-api.md; image buffer discarded after extraction in source/apps/backend/src/bills/bills.controller.ts and source/apps/backend/src/bills/bills.module.ts
- [x] T046 [US1] Record fake-AI fixtures (transcriptions for the 5 training bills, incl. one with a deliberate discrepancy) in source/apps/backend/test/fixtures/fake-ai/
- [x] T047 [US1] Eval harness `backend:eval` (real models; per-field accuracy, invented values, PII hits vs references, per-bill extraction and per-answer latency vs SC-007; JSON + console report) in source/apps/backend/src/eval/eval.ts and target in source/apps/backend/project.json
- [X] T048 [US1] Run eval on training bills, iterate prompts/mapping until SC-001/SC-002/SC-005 met; record results and any remaining misses in specs/001-utility-bill-decoder/research.md (R-3 addendum)

**Checkpoint**: US1 delivers trustworthy Level 1 + extended facts via API and eval.

---

## Phase 4: User Story 2 - Ask questions and get grounded answers (Priority: P2)

**Goal**: Agent answers any bill question with deterministic numbers, labelled estimates, honest
gaps and guardrails; follow-ups in session.

**Independent Test**: With fake facts fixtures (no extraction), every tool returns values matching
hand calculations; with real models, `backend:eval --answers` matches reference numbers for the 12
question types on training bills (SC-003/SC-004); quickstart V4–V7 pass.

### Tests for User Story 2 (write first, must fail)

- [x] T049 [P] [US2] Analysis function tests over fixture facts: history stats (include/exclude current), count_months (KESC_0008 >200 → 2: Jul 2025, Aug 2025), seasons with missing months, same-month-last-year absent, trend directions, forecast methods, payment summary (absent on KE), bill_share (569.62 / 3430.24 → 16.6%), estimate_bill_for_units, annual_set_aside, calculate ops incl. divide-by-zero in source/apps/backend/src/analysis/analysis.spec.ts
- [x] T050 [P] [US2] Grounding verifier tests: money/units/% tokens, thousands separators, rounding tolerance, month-year tokens ignored, question numbers allowed, ungrounded detection in source/apps/backend/src/brain/grounding.spec.ts
- [x] T051 [P] [US2] Brain service tests with fake model: tool calls executed, ungrounded answer → one retry with feedback → `grounded:false` if still bad, PII request declined, injection text in question ignored, question needing outside tariff data → only that part declined, Urdu question → English answer, follow-up uses thread memory in source/apps/backend/src/brain/brain.service.spec.ts
- [x] T052 [P] [US2] API e2e (fake AI): ask question → 200 per data-model.md Answer schema; empty/501-char question → 400; unknown session → 404; throttle → 429 in source/apps/backend-e2e/src/bills-questions.spec.ts

### Implementation for User Story 2

- [x] T053 [P] [US2] Pure analysis functions (history, seasons Jun–Aug/Dec–Feb, trend, forecast, payments, shares, bill estimate, set-aside, calculate enum ops) returning `{ value, inputsUsed, notes }` or `{ available:false, missing }` per contracts/agent-tools.md in source/apps/backend/src/analysis/
- [x] T054 [US2] LangChain tool wrappers with zod input schemas binding analysis functions to session facts in source/apps/backend/src/brain/tools.ts (depends T053)
- [x] T055 [P] [US2] Brain system prompt (agent rules 1–6 from contracts/agent-tools.md, ambiguity guidance for "last 12 months"/"last 3 months", estimate labelling) in source/apps/backend/src/ai/prompts/brain.ts
- [x] T056 [P] [US2] Number-grounding verifier in source/apps/backend/src/brain/grounding.ts
- [x] T057 [US2] BrainService: `createAgent` with tools + prompt + `MemorySaver` (thread = session threadId, fresh thread option for batch), compact facts context (flagged fields marked), verifier + single retry, PiiGuard, returns Answer in source/apps/backend/src/brain/brain.service.ts and source/apps/backend/src/brain/brain.module.ts (depends T054–T056)
- [x] T058 [US2] `POST /api/bills/:id/questions` (ZodValidationPipe, throttle 30/min) in source/apps/backend/src/bills/bills.controller.ts
- [ ] T059 [US2] Add reference answer numbers for the 12 question types + guide samples to fixtures and `--answers` mode to eval in source/apps/backend/src/eval/eval.ts; iterate prompt/tools until SC-003/SC-004 met

**Checkpoint**: US1 + US2 usable through the API.

---

## Phase 5: User Story 3 - Generate submission CSVs (Priority: P3)

**Goal**: One command/API run fills `level1.csv` and `level2.csv` from templates, resumable,
no empty cells.

**Independent Test**: In fake-AI mode run `backend:generate` on `docs/test` → 10 + 120 rows,
original order, valid single-line JSON, no empty cells; kill mid-run and rerun → resumes from
cache (quickstart "Generate submission CSVs").

### Tests for User Story 3 (write first, must fail)

- [x] T060 [P] [US3] CSV io tests: template round-trip preserves columns/order/ids/questions, JSON cell quoting (doubled quotes), commas/newlines in answers, UTF-8, atomic write in source/apps/backend/src/batch/csv-io.spec.ts
- [x] T061 [P] [US3] Batch runner tests (fake services): failed bill → emptyLevel1 + "could not be read" answers; missing image → failure rows; extra image ignored; cache hit skips work; `--fresh` bypasses cache; summary counts; exit codes 0/1/2 per contracts/cli.md in source/apps/backend/src/batch/batch.runner.spec.ts
- [x] T062 [P] [US3] Path guard tests: paths outside `BATCH_ROOT`, `..` traversal, absolute paths elsewhere, missing folders → `INVALID_PATH` in source/apps/backend/src/batch/path-guard.spec.ts
- [x] T063 [P] [US3] API e2e (fake AI): start run → 202; second run → 409; SSE emits progress then completed; CSV download after completion in source/apps/backend-e2e/src/batch-runs.spec.ts

### Implementation for User Story 3

- [x] T064 [P] [US3] CSV io with `csv-parse`/`csv-stringify` + temp-file rename in source/apps/backend/src/batch/csv-io.ts
- [x] T065 [P] [US3] Result cache keyed by image SHA-256 (`.cache/extractions/<sha>.json`, `.cache/answers/<sha>-<qid>.json`, non-identifying facts only, no images; `--fresh` clears it; documented in README per FR-033) in source/apps/backend/src/batch/result-cache.ts
- [x] T066 [P] [US3] Path guard resolving against `BATCH_ROOT` in source/apps/backend/src/batch/path-guard.ts
- [x] T067 [US3] BatchRunner: per data-model.md BatchRun.status and BatchRun.bills status transitions, bounded concurrency, fresh agent thread per question, progress events via RxJS Subject, reuses ExtractionService + BrainService in source/apps/backend/src/batch/batch.runner.ts (depends T064–T066)
- [x] T068 [US3] CLI entry using `NestFactory.createApplicationContext` with options from contracts/cli.md and `generate` target in source/apps/backend/src/cli.ts and source/apps/backend/project.json
- [x] T069 [US3] BatchController: `POST /api/batch-runs`, `GET /:id`, `GET /:id/events` (SSE, current state on connect), `GET /:id/files/:name` (allow-list names) single-run lock per contracts/rest-api.md in source/apps/backend/src/batch/batch.controller.ts and source/apps/backend/src/batch/batch.module.ts

**Checkpoint**: Submission CSVs can be generated from CLI and API.

---

## Phase 6: User Story 4 - Use the app end to end (Priority: P4)

**Goal**: Polished, accessible UI: upload + viewer, details, history chart, chat, batch page,
clear errors, mobile layout.

**Independent Test**: Playwright (backend in fake-AI mode) runs quickstart V1, V2, V4, V7, V8,
V9 through the browser; axe checks pass.

### Tests for User Story 4 (write first, must fail)

- [x] T070 [P] [US4] Uploader tests: drag-drop + keyboard file pick, client-side type/size rejection messages, preview shown, upload control disabled while an upload is pending (no double submit) in source/apps/frontend/src/features/decode/uploader.spec.tsx
- [x] T071 [P] [US4] Details tests: null → "Not shown on bill", negative credits rendered with "CR"/minus, flagged field shows verify badge with reason, charges/taxes tables with totals in source/apps/frontend/src/features/decode/bill-details.spec.tsx
- [x] T072 [P] [US4] Chat tests: suggested chips, submit disabled when empty/over 500 chars, pending indicator, `aria-live` answer region, estimate and `grounded:false` notes, error toast in source/apps/frontend/src/features/decode/chat-panel.spec.tsx
- [x] T073 [P] [US4] Batch page tests: form validation, progress list from SSE, download links, BATCH_BUSY message in source/apps/frontend/src/features/batch/batch-page.spec.tsx
- [x] T074 [P] [US4] Playwright journeys: upload KESC_0008 → details → two questions; invalid file + AI-not-configured banner; batch run with downloads; keyboard-only flow; axe scan; 390px mobile viewport in source/apps/frontend-e2e/src/decode.spec.ts and source/apps/frontend-e2e/src/batch.spec.ts

### Implementation for User Story 4

- [x] T075 [P] [US4] Uploader (drop zone, file input, client checks mirroring server limits, upload mutation, staged progress copy "Reading bill… Checking numbers…") in source/apps/frontend/src/features/decode/uploader.tsx
- [x] T076 [P] [US4] Bill viewer with zoom/pan/fit (pointer + keyboard, object URL revoked on unmount) in source/apps/frontend/src/features/decode/bill-viewer.tsx
- [x] T077 [P] [US4] Summary bento cards (payable now/after due, due-date countdown, units, current bill, arrears, tariff/load, provider) in source/apps/frontend/src/features/decode/summary-cards.tsx
- [x] T078 [P] [US4] Charges & Taxes tables with typed labels, totals, verify badges in source/apps/frontend/src/features/decode/bill-details.tsx
- [x] T079 [P] [US4] History tab: units bar chart (`recharts`, accessible table fallback) + payments table in source/apps/frontend/src/features/decode/history-panel.tsx
- [x] T080 [P] [US4] Chat panel (suggested question chips from the 12 types, message list, `aria-live`, estimate/verify notes) in source/apps/frontend/src/features/decode/chat-panel.tsx
- [x] T081 [US4] Decode page composing split view (viewer | tabs + chat), mobile stacking, empty state, "new bill" reset (DELETE session) in source/apps/frontend/src/features/decode/decode-page.tsx (depends T075–T080)
- [x] T082 [US4] Batch page (folder fields defaulting to `docs/test/bills`, `docs/test/csv`, `output`; fresh toggle; EventSource progress list; download buttons) in source/apps/frontend/src/features/batch/batch-page.tsx
- [x] T083 [US4] Error mapping: ErrorCode → friendly message + action (retry, check README, choose PNG/JPEG) used by toasts and inline states in source/apps/frontend/src/lib/error-messages.ts
- [x] T084 [US4] Vite dev proxy `/api` → backend and `serve` dependency so `nx run-many -t serve -p backend frontend` works in source/apps/frontend/vite.config.ts

**Checkpoint**: Full required app flow works in the browser.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [x] T085 [P] README: runtime (Node 26, npm 11), exact install/start/generate commands, env vars, AI usage section (models, APIs, services, coding tools incl. GitHub Copilot + Ponytail; "none" where unused; statement that no prebuilt invoice/receipt extraction service is used per FR-032), key design decisions, result-cache note (FR-033), known limitations, future features (history, duplicate detection) in README.md (repo root)
- [x] T086 [P] Export prompts + LLM trajectory notes for submission (FR-034) in source/apps/backend/src/ai/prompts/README.md
- [x] T087 Security pass: helmet headers, CORS, throttling, upload limits, path guard, no secrets/PII in logs (grep logs during eval), `npm audit` in source/
- [x] T088 Accessibility + visual polish pass (contrast AA in both themes, focus rings, reduced motion, 390px/768px/1440px layouts) across source/apps/frontend/src/
- [x] T089 Ponytail-style review of the whole diff (bugs, security, missing tests, slow paths, code to cut); fix findings across source/
- [X] T090 Generate final submission files with real models: `npx nx run backend:generate -- --bills ../docs/test/bills --templates ../docs/test/csv --out ../output`; verify 10/120 rows, no empty cells, row order in output/level1.csv and output/level2.csv
- [ ] T091 Run quickstart.md validation scenarios V1–V9 and the automated checks; record results in specs/001-utility-bill-decoder/quickstart.md
- [ ] T092 [P] Optional demo recording (≤ 3 min) in demo/demo.mp4

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → **Foundational (Phase 2)** → user stories → **Polish (Phase 7)**.
- T048 and T059 (eval iteration) need a real API key.

### User Story Dependencies

```mermaid
graph LR
  F[Foundational] --> US1
  F --> US2
  US1 --> US3
  US2 --> US3
  US1 --> US4
  US2 --> US4
  US3 --> US4b[US4 batch page]
```

- **US1 (P1)**: after Foundational; no story dependencies.
- **US2 (P2)**: after Foundational; develops against fixture BillFacts, so it can run in
  parallel with US1. The live question endpoint (T058) needs US1's session store (T044).
- **US3 (P3)**: needs ExtractionService (T043) and BrainService (T057).
- **US4 (P4)**: decode UI needs US1 + US2 APIs (fake-AI mode is enough); batch page needs US3.

### Within Each User Story

- Tests first (fail) → schemas/pure functions → services → controllers → eval/integration.

### Parallel Opportunities

- Setup: T006–T011 together.
- Foundational: T013–T016, T018–T020, T024–T029 together.
- US1: T031–T036 tests together; T037–T040 together.
- US2: T049–T052 together; T053, T055, T056 together; whole US2 alongside US1.
- US3: T060–T063 together; T064–T066 together.
- US4: T070–T074 together; T075–T080 together.

---

## Parallel Example: User Story 1

```bash
Task: "Normaliser tests in source/apps/backend/src/extraction/normalise.spec.ts"
Task: "Validator tests in source/apps/backend/src/extraction/validators.spec.ts"
Task: "Mapper tests in source/apps/backend/src/extraction/to-facts.spec.ts"
Task: "Image-prep tests in source/apps/backend/src/extraction/image-prep.spec.ts"

Task: "Transcription schema in source/apps/backend/src/extraction/transcription.schema.ts"
Task: "Image prep in source/apps/backend/src/extraction/image-prep.ts"
Task: "Normaliser in source/apps/backend/src/extraction/normalise.ts"
Task: "Extraction prompts in source/apps/backend/src/ai/prompts/extraction.ts"
```

## Parallel Example: User Story 2

```bash
Task: "Analysis tests in source/apps/backend/src/analysis/analysis.spec.ts"
Task: "Grounding verifier tests in source/apps/backend/src/brain/grounding.spec.ts"
Task: "Analysis functions in source/apps/backend/src/analysis/"
Task: "Brain prompt in source/apps/backend/src/ai/prompts/brain.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phases 1–2.
2. Phase 3 (US1) → **validate with eval on training bills** (accuracy is the foundation).
3. Stop and review before building on it.

### Incremental Delivery (deadline 2026-12-06 23:59 PKT)

1. US1 extraction (eval ≥ targets) → 2. US2 answers (eval) → 3. US3 CSVs (generate early as a
   safety net) → 4. US4 UI → 5. Polish, final CSV generation, README.

- If time runs short: generate `output/` CSVs right after US3, then build the UI.

### Deferred (not in this task list)

- Processed-bill history and duplicate detection (plan.md "Deferred Features").

---

## Notes

- [P] = different files, no dependencies on incomplete tasks.
- Every spec edge case is covered by a test task: input/image (T034, T035, T036, T070), values/layout
  (T031–T033, T035), answers (T049–T051), system (T022, T036, T052, T061–T063, T070, T074).
- Keep code minimal per Ponytail; mark deliberate shortcuts with `shortcut:` comments.
