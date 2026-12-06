# Implementation Plan: Stretch Goals and Value-Add Features

**Branch**: `002-stretch-goals` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-stretch-goals/spec.md`

## Summary

Ten stories on top of feature 001: line-item explanations in English/Urdu (US1), two-bill comparison
(US2), due-date reminder and "what if" estimate (US3), usage/payment alerts (US4), saved-bill history
with duplicate detection (US5), solar view (US6), one-page summary export (US7), Urdu answers (US8),
guided phone capture (US9) and a public deployment (US10).

Approach: almost everything is **deterministic and client-side**. The pure analysis functions that
already power the answer tools move from `apps/backend/src/analysis` into a shared `libs/analysis`
library, so the browser computes comparisons, estimates, alerts and the solar summary instantly and
with the same numbers the chatbot uses. Explanations come from a reviewed EN/UR glossary, not the
model. Saved bills live in the browser (IndexedDB), so a public deployment never stores anyone's bill
on the server. The backend gains only: a `language` option for answers, a `restore` endpoint to
re-open a saved bill for Q&A without a new AI reading, an async upload job (host time limits), static
hosting of the built frontend, and public-deployment guards (daily limit, access code, demo mode).
**No new runtime dependencies.**

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node.js 26 LTS

**Primary Dependencies**: existing only — Nx 24, NestJS 12, React 19, Vite 8, Tailwind 4,
react-router 8, TanStack Query 5, radix-ui, recharts, sonner, zod 4, LangChain 1.6 / LangGraph, sharp

**Storage**: browser IndexedDB (saved bills, thumbnails), localStorage (preferences); the server keeps
only the existing in-memory sessions and the batch result cache

**Testing**: Jest (backend, `libs/analysis`), Vitest + React Testing Library (frontend), Playwright +
axe (browser e2e), Jest + supertest (API e2e)

**Target Platform**: modern desktop and mobile browsers; Node server in one Docker container on a free
hosting tier for the public link

**Project Type**: web application (Nx monorepo: NestJS API + React SPA + shared libs)

**Performance Goals**: explanations, comparison, estimate slider, alerts and solar view render in
< 50 ms client-side; a saved bill reopens in < 2 s (SC-005); upload job status polled every 2 s

**Constraints**: no personal identifiers in any view, file or export (FR-026); 390 px width and WCAG AA
(FR-027); batch CSV answers stay English (FR-021); public host may cut requests at ~100 s (FR-025);
no AI calls for explanations, comparison, alerts, estimate, solar view or reopening a bill

**Scale/Scope**: single-user local tool plus one low-traffic public demo instance; ~10 new UI
components, 1 new lib, 3 new or changed endpoints

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design (below)._

| Principle | Gate | Status |
| --- | --- | --- |
| I. Nx + NestJS + React, strict TS, latest stable | New code stays in the workspace; new lib created with `@nx/js:library`; no version changes | PASS |
| II. Ponytail discipline | Zero new dependencies (rungs 3–4: `crypto.subtle`, IndexedDB, canvas, `window.print`, `<input capture>`, `express.static`); `libs/analysis` exists only because the code is now genuinely shared | PASS |
| III. Unit + e2e | Every money/date/threshold function gets unit tests in `libs/analysis`; each story gets a Playwright journey plus a failure path (quickstart) | PASS (planned) |
| IV. Edge-case-first | Spec lists edge cases per story; research.md assigns a handling strategy to each; each maps to a test | PASS |
| V. Efficiency + fit answered | Recorded per story under "Design answers" | PASS |
| Contracts in libs, validated at boundary | New/changed bodies (`restore`, `language`, job status) are zod schemas in `libs/contracts`; restored facts are re-validated and PII-scrubbed server-side | PASS |
| Secrets from env | `ACCESS_CODE`, `DAILY_UPLOAD_LIMIT` from env; access code compared in constant time | PASS |
| Upload validation | Unchanged server path (type, size, sharp decode); phone crop happens before it | PASS |
| OWASP Top 10 | Restore: schema + size limit + PII scrub + throttle; access-code guessing throttled; no server storage of user bills | PASS |

No violations; Complexity Tracking is empty.

## Design answers (Constitution Principle V)

For each story: **(1) best and most efficient way? (2) fit with the bigger picture.**

**US1 Explanations** — (1) A fixed glossary keyed by line type plus label patterns (FCA, QTA, PHL,
F.C surcharge, ED, KMC …) with the printed reference month substituted. Zero cost, instant, cannot
invent tariff facts. An LLM per line was rejected (cost, latency, hallucination risk, no Urdu review).
(2) Glossary sits in the frontend beside `bill-details.tsx`; the export (US7) reuses it; its Urdu
rendering rules (`dir`, `<bdi>` around numbers) are reused by US8.

**US2 Compare** — (1) Pure `compareBills(a, b)` in `libs/analysis`; no server round-trip because the
client already holds both facts. (2) The second bill comes from a fresh upload or from "My bills"
(US5); same-bill detection reuses the image SHA-256.

**US3 Reminder + estimate** — (1) The `.ics` file is a ~25-line string builder (RFC 5545) downloaded as
a Blob; a calendar library was rejected (rung 6). The slider calls the shared `estimateBillForUnits`,
now **calibrated to the printed current bill** so this month's units reproduce it exactly (FR-009,
research R4). (2) The chatbot's estimate tool uses the same function, so slider and answers agree.

**US4 Alerts** — (1) Pure `billAlerts(facts)` built from existing `historyStats` and `paymentSummary`;
thresholds are named constants. (2) Shown on the summary and in the export; same facts as the
chatbot, so alerts never contradict answers.

**US5 History + duplicates** — (1) IndexedDB in the browser (native, rung 4): survives restarts, keeps
bills on the user's device, no accounts, and keeps the public deployment free of other people's
bills. Server storage was rejected for that privacy reason. Exact duplicates are caught **before
upload** by hashing the file with `crypto.subtle`, which also saves an AI call; facts-fingerprint
duplicates warn after extraction. Reopening calls `POST /bills/restore` with the stored facts
(validated and scrubbed server-side) to get a Q&A session without a new AI reading. (2) Feeds US2
(pick a saved bill) and future trends.

**US6 Solar** — (1) Pure `solarSummary(facts)` from meter rows (import/export/net), negative history
units and credit amounts; months of credit is an explicit estimate. (2) Uses the same net-metering
signals as the chatbot's `get_bill_section('netMetering')`.

**US7 Export** — (1) A print-only layout plus `window.print()` ("Save as PDF" is built into every
browser). A PDF library was rejected (bundle size; rung 4 suffices). Recharts renders SVG, which
prints sharply. (2) Reuses the summary cards, explanations and alerts components.

**US8 Urdu answers** — (1) An optional `language` on the question request adds one instruction to the
system prompt: answer in Urdu, keep Western digits and "PKR". Western digits keep the existing
grounding verifier working unchanged. Translate-after was rejected (second model call; numbers could
drift). (2) Batch never sends `language`, so CSVs stay English (FR-021); the eval gains `--lang ur` to
prove numbers match English (SC-007).

**US9 Phone capture** — (1) `<input accept="image/*" capture="environment">` opens the camera
natively; a small canvas rectangle crop and a variance-of-Laplacian blur score on a downscaled
grayscale copy. Crop libraries were rejected (the minimal version is small). (2) Output is a JPEG
Blob fed into the existing upload path, so all server validation still applies.

**US10 Public deployment** — (1) One Docker image: Nest serves the built SPA with `express.static`
(already present through `@nestjs/platform-express`) and the API under `/api`. Upload becomes an
async job (`POST /bills/jobs` then poll `GET /bills/jobs/:id`) so slow readings survive host request
limits. A small guard applies the daily limit and access code; without a valid code the server uses
the existing fake reader for the bundled sample bills only (zero AI cost). (2) The app uses the job
API everywhere (one code path); the synchronous `POST /bills` stays for API e2e and scripts.

## Project Structure

### Documentation (this feature)

```text
specs/002-stretch-goals/
├── plan.md                  # This file
├── research.md              # Phase 0: decisions R1–R12
├── data-model.md            # Phase 1: entities, validation, state
├── quickstart.md            # Phase 1: validation scenarios V1–V12
├── contracts/
│   ├── http-api.md          # New/changed endpoints and schemas
│   └── client-artifacts.md  # IndexedDB schema, .ics format, print layout, glossary format
└── tasks.md                 # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
source/
├── libs/
│   ├── contracts/src/api.ts           # + restoreRequest, uploadJob, question.language, health.publicMode
│   ├── contracts/src/bill-facts.ts    # + lineLabels (printed labels for US1)
│   └── analysis/                      # NEW lib (moved from apps/backend/src/analysis)
│       └── src/
│           ├── index.ts
│           ├── common.ts, calculate.ts, history.ts, bill.ts   # moved; estimate calibrated
│           ├── compare.ts             # compareBills (US2)
│           ├── alerts.ts              # billAlerts (US4)
│           ├── solar.ts               # solarSummary (US6)
│           └── fingerprint.ts         # factsFingerprint (US5)
├── apps/backend/src/
│   ├── bills/bills.controller.ts      # + POST restore, POST jobs, GET jobs/:id
│   ├── bills/upload-jobs.ts           # in-memory job map with TTL
│   ├── bills/public-guard.ts          # daily limit + access code → real or demo reader
│   ├── brain/                         # language option; tools import @bill-reader/analysis
│   ├── config/env.ts                  # + ACCESS_CODE, DAILY_UPLOAD_LIMIT, SERVE_FRONTEND
│   └── main.ts                        # express.static for the built SPA when SERVE_FRONTEND=true
├── apps/frontend/src/
│   ├── features/decode/               # explanation column, alerts, solar panel, reminder, slider
│   ├── features/explain/glossary.ts   # EN/UR line-item glossary (US1)
│   ├── features/compare/              # compare page (US2)
│   ├── features/history/              # My bills, IndexedDB store, duplicate check (US5)
│   ├── features/capture/              # camera, crop, blur check (US9)
│   ├── features/print/                # one-page summary (US7)
│   └── lib/ics.ts, lib/hash.ts        # calendar file; SHA-256 of a File
├── apps/frontend/public/samples/      # 2 training bills for demo mode (US10)
└── Dockerfile                         # multi-stage build, single container (US10)
```

**Structure Decision**: keep the existing Nx layout; add one library `libs/analysis` (imported by both
apps as `@bill-reader/analysis`). Frontend features stay grouped by folder as in 001.

## Delivery order

The spec's Phase 0 is done except the full quickstart run (P0-4) and the demo video (P0-6); see the
status note in spec.md. First commit: move `analysis` into `libs/analysis` with no
behaviour change (all 001 tests stay green). Then one commit per story:
US1 → US3 → US4 → US2 → US6 → US8 → US7 → US5 → US9 → US10.

## Post-design Constitution re-check

After Phase 1: still no new dependencies; every new boundary has a zod schema; every new function with
money or threshold logic is listed for unit tests; each story has an e2e scenario with a failure path
in quickstart.md. **PASS.**

## Beyond this feature (recorded, not planned)

Tariff-slab-aware estimates (needs an official tariff table, outside "only information on the bill"),
trends across many saved bills, installable PWA/offline mode, sharing the summary to WhatsApp,
support for other DISCOs (MEPCO, FESCO, GEPCO, PESCO, HESCO — same template as LESCO/IESCO), and a
"dispute helper" that drafts a complaint when the consistency checks find a printed arithmetic error.

## Complexity Tracking

None.
