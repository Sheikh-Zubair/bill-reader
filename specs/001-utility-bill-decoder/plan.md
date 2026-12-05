# Implementation Plan: Utility Bill Decoder

**Branch**: `001-utility-bill-decoder` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-utility-bill-decoder/spec.md`

## Summary

Build an Nx monorepo (`source/`) with a NestJS API and a React web app that (1) reads KE, LESCO
and IESCO bill images into trustworthy, non-identifying facts and (2) answers questions about
them with an AI agent whose numbers come from deterministic code, plus (3) a batch command and
UI that produce `level1.csv` / `level2.csv` with the same logic.

Technical approach (details and rejected alternatives in [research.md](./research.md)):

- **Reader**: a vision LLM _transcribes_ printed values with a short evidence snippet per value
  into a strict schema; code (not the model) normalises numbers, signs and dates; deterministic
  reconciliation checks run on the result; failed checks trigger one targeted re-read of only
  the disputed fields; anything still unsupported becomes `null`. No OCR engine in v1.
- **Brain**: LangChain v1 `createAgent` (a LangGraph graph) with typed, deterministic analysis
  tools (history stats, seasons, trends, forecasts, bill estimates, tax share, payments,
  surcharges, net metering). A post-answer _number-grounding verifier_ rejects any figure not
  traceable to the facts or a tool result and triggers one corrective retry. LangGraph
  checkpointer gives per-session follow-up memory.
- **Provider-agnostic models** through `initChatModel` (Anthropic / OpenAI / Google), chosen by
  env vars; separate extraction and answering models.
- **Batch**: Nest standalone CLI (`nx run backend:generate`) and an API-triggered run with SSE
  progress; results cached by image SHA-256 so runs are resumable.
- **UI**: polished, accessible React 19 + Tailwind v4 split-view app (bill viewer | details,
  history chart, chat), light/dark, mobile-friendly.

## Technical Context

**Language/Version**: TypeScript (strict, version pinned by Nx) on Node.js 26 LTS (engines
field `>=26`; dev machine runs 26.13)

**Primary Dependencies** (latest stable at planning time, pinned by lockfile):

- Workspace: Nx 24.1 (`@nx/nest`, `@nx/react`, `@nx/vite`, `@nx/playwright`, `@nx/jest`)
- Backend: NestJS 12.6 (`@nestjs/platform-express`, `@nestjs/config` 12, `@nestjs/throttler`
  6.8), `helmet` 8, `sharp` 0.35, `csv-parse` 7 / `csv-stringify` 6.9
- AI: `langchain` 1.6 (`createAgent`, `initChatModel`), `@langchain/core` 1.5,
  `@langchain/langgraph` 1.7, provider packages `@langchain/anthropic`, `@langchain/openai`,
  `@langchain/google-genai`
- Shared: `zod` 4.6 (single source of truth for contracts, env, LLM structured output)
- Frontend: React 19.3, Vite 8, Tailwind CSS 4.3, React Router 8, TanStack Query 5,
  `radix-ui` primitives (shadcn-style copied components), `sonner` toasts, `recharts` 3,
  `@fontsource-variable/geist`

**Storage**: None persistent for the core. In-memory session store (TTL + size cap) for
uploaded-bill facts and agent threads; file cache `source/.cache/extractions/<sha256>.json`
(non-identifying facts only, never images) for resumable batch runs. Persistent history is a
deferred feature (see "Deferred Features").

**Testing**: Jest 30 (backend unit, Nx Nest default) + Jest/Supertest (`backend-e2e`, AI faked);
Vitest 5 + React Testing Library (frontend unit); Playwright 1.65 (`frontend-e2e`, against the
backend in fake-AI fixture mode); `nx run backend:eval` accuracy harness on training bills
against hand-verified references (real models, manual, not in CI).

**Target Platform**: Local Node server + modern evergreen browsers (desktop and mobile widths);
Linux container-compatible for optional deployment.

**Project Type**: Web application (Nx monorepo: API + SPA + shared contracts lib + CLI target)

**Performance Goals**: Upload → extracted details ≤ 60 s p95 (SC-007); question → answer ≤ 15 s
typical; full test batch (10 bills, 120 answers) ≤ 15 min with bounded concurrency.

**Constraints**: Values extracted "as printed", null over guess (FR-003/FR-008); no PII in any
output/log (FR-010); no prebuilt invoice services (FR-032); all config via env (FR-030); upload
≤ 10 MB PNG/JPEG; AI calls bounded by timeouts, retries and concurrency limits; deadline
2026-12-06 23:59 PKT.

**Scale/Scope**: Single-user tool; 15 bills in the challenge data; ~10 API endpoints; 2 UI
routes (Decode, Batch).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle               | Gate                                                                                                                                                                                                                     | Status |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| I. Nx + NestJS + React  | Nx workspace with `apps/backend` (Nest), `apps/frontend` (React), shared `libs/contracts`; strict TS; latest stable versions pinned                                                                                      | PASS   |
| II. Ponytail discipline | Each new dependency justified (research R-1…R-12 + table below); no OCR engine, no DB, no custom graph until measured need; validation/security/a11y kept                                                                | PASS   |
| III. Unit + E2E         | Unit tests for normaliser, validators, analysis tools, verifier, CSV writer, PII guard; API e2e (Supertest) and browser e2e (Playwright); every spec edge case mapped to a test in tasks                                 | PASS   |
| IV. Edge-case-first     | Spec lists edge cases in four groups; each has a handling strategy in [data-model.md](./data-model.md) and [contracts/](./contracts/)                                                                                    | PASS   |
| V. Optimization & fit   | Every decision in research.md answers _best/most efficient?_ and _bigger picture?_                                                                                                                                       | PASS   |
| Tech standards          | Zod-validated DTOs at the boundary and in the frontend; env-only secrets; upload type/size + decode check; Nx module boundaries lint; OWASP (helmet, CORS allow-list, throttling, path allow-list, no secrets in errors) | PASS   |
| Quality gates           | `nx affected -t lint test build e2e` in CI; ponytail-style review before merge                                                                                                                                           | PASS   |

**Post-design re-check (after Phase 1)**: PASS — the design adds no unlisted dependency or
project; Complexity Tracking below records the justified additions.

## Project Structure

### Documentation (this feature)

```text
specs/001-utility-bill-decoder/
├── plan.md              # This file
├── research.md          # Phase 0 decisions
├── data-model.md        # Phase 1 entities, schemas, extraction rules
├── quickstart.md        # Phase 1 validation/run guide
├── contracts/
│   ├── rest-api.md      # HTTP API contract
│   ├── cli.md           # Batch generation command contract
│   └── agent-tools.md   # Brain tool contracts + grounding rules
└── tasks.md             # /speckit-tasks output (not created here)
```

### Source Code (repository root)

The challenge requires the submission root to contain `output/`, `source/` (code, README,
`.env.example`) and optional `demo/`. The Nx workspace therefore lives in `source/`.

```text
output/                          # generated level1.csv, level2.csv (batch default target)
demo/                            # optional demo.mp4
docs/                            # challenge guide, train/test bills, CSV templates (input)
source/                          # Nx workspace root (single package.json + lockfile)
├── README.md                    # setup, run, generate, AI usage, design, limitations
├── .env.example
├── nx.json · package.json · tsconfig.base.json · eslint.config.mjs
├── libs/
│   └── contracts/src/           # zod schemas + inferred types shared by FE and BE
│       ├── level1.ts            # official Level 1 schema
│       ├── bill-facts.ts        # extended facts (history, payments, surcharges, net metering)
│       ├── api.ts               # request/response + error envelope schemas
│       └── index.ts
├── apps/
│   ├── backend/src/
│   │   ├── main.ts              # HTTP bootstrap (helmet, CORS, global prefix /api)
│   │   ├── cli.ts               # standalone-context batch entry (nx run backend:generate)
│   │   ├── config/              # zod-validated env
│   │   ├── common/              # error filter, zod pipe, PII guard
│   │   ├── ai/                  # model factory (initChatModel), prompts/*.ts
│   │   ├── extraction/          # image prep, transcription, normaliser, validators, service
│   │   ├── analysis/            # pure deterministic functions (stats, trends, estimates)
│   │   ├── brain/               # agent, tools, number-grounding verifier, service
│   │   ├── bills/               # upload/question controller + session store
│   │   ├── batch/               # CSV read/write, runner, cache, SSE controller
│   │   └── health/
│   ├── backend/test/fixtures/   # hand-verified references + recorded fake-AI responses
│   ├── backend-e2e/             # Supertest API e2e (fake AI)
│   ├── frontend/src/
│   │   ├── app/                 # routes: / (Decode), /batch
│   │   ├── features/decode/     # uploader, bill viewer, details, history chart, chat
│   │   ├── features/batch/      # run form, live progress, downloads
│   │   ├── components/ui/       # shadcn-style primitives (button, card, tabs, tooltip…)
│   │   └── lib/                 # api client (zod-parsed), query client, formatters
│   └── frontend-e2e/            # Playwright journeys
└── .cache/                      # gitignored extraction cache
```

**Structure Decision**: Nx integrated monorepo in `source/` with two apps, their generated e2e
projects, and one shared library (`contracts`) — the only code genuinely used by both sides.
Domain logic stays inside the backend app until a second consumer exists (Principle II).

## Key Design Answers (Principle V)

| Area    | Best / most efficient?                                                                                                                       | Bigger picture                                                                                          |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Reader  | Vision LLM transcription + code normalisation + reconciliation + targeted re-read gives accuracy without paying for multi-pass on every bill | Its `BillFacts` is the single input to the brain, UI and CSVs; evidence + flags feed UI "verify" badges |
| Brain   | Tool-calling agent with deterministic math beats a single prompt on numbers and beats a hand-built multi-node graph on code size             | `createAgent` _is_ a LangGraph graph, so nodes (e.g. a planner) can be added later without rewrite      |
| Batch   | Same services in a Nest standalone context; SHA-256 cache makes reruns cheap                                                                 | The SHA-256 is the seed for the deferred duplicate-detection feature                                    |
| Storage | No DB until history is built                                                                                                                 | `node:sqlite` (built-in) is the planned store, keyed by SHA-256                                         |
| UI      | Tailwind + copied Radix primitives: accessible, small, no heavy kit                                                                          | Same zod contracts parse every response                                                                 |

## Deferred Features (post-core, not in tasks for this feature)

- **Processed-bill history**: list previously decoded bills and reopen them. Planned on the
  built-in `node:sqlite` module, storing facts + thumbnail only with user consent.
- **Duplicate detection**: exact match by image SHA-256 (already computed now), near-duplicate
  by a facts fingerprint (provider + bill month + tariff + units + payable) to catch re-photos
  of the same bill.
- Other stretch goals: bill comparison, Urdu explanations, public deployment.

## Complexity Tracking

| Addition                                          | Why Needed                                                                          | Simpler Alternative Rejected Because                                                  |
| ------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| LangChain/LangGraph (`langchain`, `@langchain/*`) | Provider-agnostic models, structured output, tool-calling agent loop, thread memory | Hand-written tool loop per provider ×3 is more code and less tested                   |
| `sharp`                                           | Auto-orient (EXIF), downscale, real-image decode check                              | No built-in image decoding in Node                                                    |
| `csv-parse` / `csv-stringify`                     | RFC 4180 quoting with JSON-in-cell (doubled quotes) is scored                       | Hand-rolled CSV is a known bug source                                                 |
| `libs/contracts` (3rd project)                    | FE and BE must share exact schemas                                                  | Duplicated types drift                                                                |
| `recharts`                                        | Consumption-history chart (stretch goal)                                            | Hand-drawn SVG chart with axes/tooltips/a11y is more code                             |
| `@tanstack/react-query`                           | Upload/question mutations, loading/error/retry state, cache of session facts        | Hand-rolled `useEffect` fetch state repeats loading/error/race handling in every view |
| `react-router`                                    | Two routes (`/`, `/batch`) with back/forward and deep links                         | Manual `history` handling; Nx React generator already wires it                        |
| `sonner`                                          | Accessible, stacked toasts for async errors (aria-live)                             | Radix Toast needs a provider, viewport and queue logic written by hand                |
| `@axe-core/playwright` (dev)                      | Automated a11y checks in browser e2e (constitution II keeps a11y non-negotiable)    | Manual audits are not repeatable in CI                                                |
