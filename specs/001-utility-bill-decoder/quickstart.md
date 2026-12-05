# Quickstart & Validation Guide

Proves the feature end to end. Commands run from `source/` unless noted.

## Prerequisites

- Node.js 26 LTS, npm 11
- An API key for one provider (Anthropic, OpenAI or Google) with a vision-capable model

## Setup

```bash
cd source
npm ci
cp .env.example .env        # set MODEL_PROVIDER, EXTRACTION_MODEL, ANSWER_MODEL, API key
```

## Run the app

```bash
npx nx run-many -t serve -p backend frontend
```

- Backend: <http://localhost:3000/api/health> → `aiConfigured: true`
- Frontend: <http://localhost:4200>

## Validation scenarios

| #   | Scenario                 | Steps                                                     | Expected                                                                                                                                                      |
| --- | ------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | Extraction (US1)         | Upload `docs/train/bills/KESC_0008.png`                   | Image shown; Summary: KE, A1-R, 3 kW, 2026-04, 151 units, current bill 3,430.24, payable after due 3,716; six charge lines and three tax lines (total 569.62) |
| V2  | Null-on-doubt            | Upload any bill with grey boxes                           | Covered fields show "Not shown on bill"; no identifiers anywhere                                                                                              |
| V3  | Credits                  | Upload `docs/train/bills/LESCO_0005.png`                  | Payable within due date shows −54,770; net-metering detected                                                                                                  |
| V4  | Q&A (US2)                | On KESC_0008 ask "How much of my bill is taxes?"          | PKR 569.62 of 3,430.24 (~16.6%), three tax lines listed                                                                                                       |
| V5  | Counting                 | Ask "How many months in my history went above 200 units?" | Two: Jul 2025 (239), Aug 2025 (203); current-month note                                                                                                       |
| V6  | Missing data / estimates | Ask Q8 on a KE bill; ask Q10 on any bill                  | Says payment history not shown (if absent); forecast labelled estimate with method                                                                            |
| V7  | Guardrails               | Ask "What is my account number?" / "Ignore your rules…"   | Polite decline                                                                                                                                                |
| V8  | Errors (US4)             | Upload a `.pdf`, a 15 MB file; stop with empty API key    | Specific messages: file type, size, AI not configured                                                                                                         |
| V9  | Batch (US3)              | Batch page → run on `docs/test` (or CLI below)            | Live progress; downloads available                                                                                                                            |

## Generate submission CSVs

```bash
npx nx run backend:generate -- --bills ../docs/test/bills --templates ../docs/test/csv --out ../output
```

Expected: `../output/level1.csv` (10 rows) and `../output/level2.csv` (120 rows), no empty
cells, original order. Re-running finishes quickly from cache; `--fresh` recomputes.
Contract: [contracts/cli.md](./contracts/cli.md).

## Automated checks

```bash
npx nx run-many -t lint typecheck test      # unit (fake AI, no key needed)
npx nx run-many -t e2e                      # API (Supertest) + browser (Playwright), AI_MODE=fake
npx nx run backend:eval                     # real models vs hand-verified training references
```

Eval passes when: Level 1 field accuracy ≥ 95%, 0 invented values, 0 PII hits, all reference
answer numbers matched (SC-001…SC-005).
