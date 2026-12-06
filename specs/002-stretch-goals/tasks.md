---

description: "Task list for feature 002 — stretch goals and value-add features"
---

# Tasks: Stretch Goals and Value-Add Features

**Input**: Design documents from `specs/002-stretch-goals/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Required. The constitution (Principle III) mandates unit tests for every branch, money
calculation and security check, and an e2e test per user-facing feature (primary flow + most important
failure path). Test tasks come first in each story and must fail before the implementation task.

**Organization**: One phase per user story in spec priority order (P1 → P4). Paths are relative to
the repository root; app code lives under `source/`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: user story label (US1 … US10)

---

## Phase 1: Setup

**Purpose**: Create the shared analysis library and the new frontend feature folders.

- [ ] T001 Generate the library with `npx nx g @nx/js:library analysis --directory=libs/analysis --importPath=@bill-reader/analysis --unitTestRunner=jest --bundler=none` from `source/`, then add the path alias to `source/tsconfig.base.json` if the generator did not
- [ ] T002 Move `source/apps/backend/src/analysis/{common,calculate,history,bill,index}.ts` and `analysis.spec.ts` to `source/libs/analysis/src/` (git mv), move the 5 training fixture JSON files the spec needs into `source/libs/analysis/src/__fixtures__/` with a `factsFor` loader in `source/libs/analysis/src/test-fixtures.ts`, and point `source/apps/backend/test/helpers.ts` at the library copy (libraries must not read app folders)
- [ ] T003 Update `source/apps/backend/src/brain/tools.ts` to import from `@bill-reader/analysis`; delete the empty `source/apps/backend/src/analysis/` folder
- [ ] T004 Add `scope:shared` tag to `source/libs/analysis/project.json` and confirm the module-boundary lint rule in `source/eslint.config.mjs` allows both apps to import it
- [ ] T005 Run `npx nx run-many -t lint typecheck test` from `source/`; all 001 tests pass with the same count (quickstart V0)

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: Contract and calculation changes several stories depend on.

**⚠️ CRITICAL**: No user story work starts until this phase is complete.

- [ ] T006 [P] Add `lineLabels: { charges: (string|null)[], taxes: (string|null)[] }` with default all-null to `billFactsSchema` in `source/libs/contracts/src/bill-facts.ts` (data-model.md `BillFacts.lineLabels`)
- [ ] T007 [P] Add `language` to `questionRequestSchema`, plus `restoreRequestSchema`, `uploadJobCreatedSchema`, `uploadJobSchema`, `health.publicMode`, and error codes `DEMO_ONLY`, `DAILY_LIMIT_REACHED`, `NOT_FOUND` in `source/libs/contracts/src/api.ts` (contracts/http-api.md; data-model.md `UploadJob.status`)
- [ ] T008 Write failing tests in `source/libs/analysis/src/analysis.spec.ts`: `estimateBillForUnits(facts, {units: units_consumed})` equals `current_bill` (±0.01) on all 5 training fixtures; returns `missing` when units ≤ 0, charges ≤ 0 or current bill null (data-model.md `UsageEstimate` invariant)
- [ ] T009 Recalibrate `estimateBillForUnits` in `source/libs/analysis/src/bill.ts` per research R4 (data-model.md `UsageEstimate.estimate`, `UsageEstimate.calibratedTo`, `UsageEstimate` invariant); make T008 pass and update affected expectations in `source/apps/backend/src/brain/brain.service.spec.ts`
- [ ] T010 Keep printed labels in `toFacts` (`source/apps/backend/src/extraction/to-facts.ts`): fill `lineLabels` from transcription `charges[].label` / `taxes[].label` in the same order as the level1 lines, cap at 80 chars; add tests in `source/apps/backend/src/extraction/to-facts.spec.ts`
- [ ] T011 Pass `lineLabels` through `redactPii` in `scrub()` in `source/apps/backend/src/extraction/extraction.service.ts`; add an assertion in `source/apps/backend/src/batch/csv-io.spec.ts` that level1 JSON never contains `lineLabels`

- [ ] T012 Call `brain.forget(threadId)` when a session expires or is evicted (FR-017) in `source/apps/backend/src/bills/session.store.ts`, with tests in `source/apps/backend/src/bills/session.store.spec.ts`

**Checkpoint**: shared lib in place, contracts extended, estimate exact — stories can start.

---

## Phase 3: User Story 1 — Line items explained in English or Urdu (Priority: P1) 🎯 MVP

**Goal**: Every charge and tax line shows a one-sentence explanation, switchable EN/UR.

**Independent Test**: quickstart V1 (KESC_0008: 6 charges + 3 taxes explained; Urdu RTL; amounts equal).

### Tests for User Story 1

- [ ] T013 [P] [US1] Unit tests for `explainLine` in `source/apps/frontend/src/features/explain/glossary.spec.ts`: every `ChargeType`/`TaxType` has en+ur text; label patterns (FCA/FPA with and without month, QTA, PHL, F.C Surcharge, ED, GST, KMC, TV fee, meter rent); unknown label falls back to the type text and keeps the printed label; no output contains a digit that is not the line amount or month (data-model.md `LineExplanation.en`, `LineExplanation.ur`)
- [ ] T014 [P] [US1] Component test in `source/apps/frontend/src/features/decode/bill-details.spec.tsx`: explanations render per line; toggle sets `lang="ur" dir="rtl"`; amounts wrapped in `<bdi>` and unchanged; choice persisted in localStorage `explainLang`
- [ ] T015 [P] [US1] Playwright journey in `source/apps/frontend-e2e/src/explain.spec.ts`: decode KESC_0008 (fake AI), every line has an explanation, switch to Urdu, axe passes at desktop and 390 px; failure path: a bill with an unrecognised line label shows the generic text plus the printed label

### Implementation for User Story 1

- [ ] T016 [US1] Write the EN/UR glossary and `explainLine` in `source/apps/frontend/src/features/explain/glossary.ts` per research R2 and contracts/client-artifacts.md (Glossary) (data-model.md `LineExplanation.en`, `LineExplanation.ur`)
- [ ] T017 [US1] Add Urdu font stack and RTL utility styles in `source/apps/frontend/src/styles.css` per research R3
- [ ] T018 [US1] Add the explanation column/row text and EN/UR toggle to `source/apps/frontend/src/features/decode/bill-details.tsx`, using `facts.lineLabels` and `facts.fuelAdjustment.referenceMonth` (data-model.md `LineExplanation.kind`, `LineExplanation.type`, `LineExplanation.label`)

**Checkpoint**: US1 complete and testable on its own (MVP).

---

## Phase 4: User Story 3 — Due-date reminder and "what if" estimate (Priority: P2)

**Goal**: Download an `.ics` reminder; slider shows an estimate that reproduces this month's bill.

**Independent Test**: quickstart V3 and V4.

### Tests for User Story 3

- [ ] T019 [P] [US3] Unit tests for `buildIcs` in `source/apps/frontend/src/lib/ics.spec.ts`: CRLF endings, 75-octet folding, escaping, all-day `DTSTART;VALUE=DATE`, `VALARM -P1D`, UID from SHA prefix, payable lines omitted when null, no identifier-like numbers (data-model.md `DueReminder.uid`, `DueReminder.payableWithin`, `DueReminder.payableAfter`, `DueReminder.provider`, `DueReminder.billMonth`)
- [ ] T020 [P] [US3] Unit tests for `reminderState` in `source/apps/frontend/src/features/decode/plan-ahead.spec.tsx`: `upcoming`, `overdue`, `nothing_to_pay`, hidden when due date missing (data-model.md `DueReminder.state`, `DueReminder.dueDate`); slider range and net-metering note (data-model.md `UsageEstimate`)
- [ ] T021 [P] [US3] Playwright journey in `source/apps/frontend-e2e/src/plan-ahead.spec.ts`: download the .ics on KESC_0008 and assert its content; move the slider to this month's units and see the printed current bill labelled "Estimate"; failure path: with the clock set after the due date the button is replaced by the "Overdue" note

### Implementation for User Story 3

- [ ] T022 [P] [US3] Implement `buildIcs(reminder)` in `source/apps/frontend/src/lib/ics.ts` per contracts/client-artifacts.md (Calendar file) and research R8 (data-model.md `DueReminder.dueDate`, `DueReminder.payableWithin`, `DueReminder.payableAfter`, `DueReminder.provider`, `DueReminder.billMonth`, `DueReminder.uid`, `DueReminder.state`)
- [ ] T023 [US3] Build `PlanAhead` component (reminder button / overdue note + units slider using `estimateBillForUnits` from `@bill-reader/analysis`) in `source/apps/frontend/src/features/decode/plan-ahead.tsx`
- [ ] T024 [US3] Mount `PlanAhead` on the bill summary in `source/apps/frontend/src/features/decode/decode-page.tsx`

**Checkpoint**: US3 works independently of US1.

---

## Phase 5: User Story 4 — Alerts for unusual usage and payments (Priority: P2)

**Goal**: Short alerts for usage spikes, payment gaps and large fuel adjustments.

**Independent Test**: quickstart V5 (IESCO_0004 unpaid July 2026; KESC_0008 no false alarms).

### Tests for User Story 4

- [ ] T025 [P] [US4] Unit tests for `billAlerts` in `source/libs/analysis/src/alerts.spec.ts` on all 5 training fixtures and synthetic facts: spike at ≥ 30% with ≥ 6 months, none with < 6 months or mean 0, skipped for net-metered/negative units, payment gap with PKR 1 tolerance, null `paid` ignored, overpayment-covered month ignored, fuel info at ≥ 10% (data-model.md `Alert.kind`, `Alert.severity`, `Alert.numbers`, `Alert.months`)
- [ ] T026 [P] [US4] Playwright check in `source/apps/frontend-e2e/src/alerts.spec.ts`: IESCO_0004 shows the July 2026 payment alert; KESC_0008 shows none; failure path: a bill with fewer than 6 history months shows no usage-spike alert

### Implementation for User Story 4

- [ ] T027 [US4] Implement `billAlerts(facts)` in `source/libs/analysis/src/alerts.ts` per research R5 (data-model.md `Alert.kind`, `Alert.severity`, `Alert.numbers`, `Alert.months`) and export it from `source/libs/analysis/src/index.ts`
- [ ] T028 [US4] Build `AlertsList` (messages rendered from `kind` + `numbers`) in `source/apps/frontend/src/features/decode/alerts-list.tsx` and mount it in `source/apps/frontend/src/features/decode/decode-page.tsx`

---

## Phase 6: User Story 2 — Compare two bills (Priority: P2)

**Goal**: Two bills side by side with absolute and percentage differences.

**Independent Test**: quickstart V2.

### Tests for User Story 2

- [ ] T029 [P] [US2] Unit tests for `compareBills` in `source/libs/analysis/src/compare.spec.ts`: three training pairs vs. hand calculation, same bill, different providers, net-metered vs standard, credits, missing values, % from zero (data-model.md `BillComparison.sameBill`, `BillComparison.providersDiffer`, `BillComparison.netMeteringDiffers`, `ComparisonRow.key`, `ComparisonRow.a`, `ComparisonRow.b`, `ComparisonRow.diff`, `ComparisonRow.pct`)
- [ ] T030 [P] [US2] Playwright journey in `source/apps/frontend-e2e/src/compare.spec.ts`: decode KESC_0008 then compare with KESC_0004; axe at 390 px; failure path: self-compare shows "same bill" and no differences

### Implementation for User Story 2

- [ ] T031 [US2] Implement `compareBills(a, b)` in `source/libs/analysis/src/compare.ts` (data-model.md `BillComparison.sameBill`, `BillComparison.providersDiffer`, `BillComparison.netMeteringDiffers`, `ComparisonRow.key`, `ComparisonRow.a`, `ComparisonRow.b`, `ComparisonRow.diff`, `ComparisonRow.pct`) and export it from `source/libs/analysis/src/index.ts`
- [ ] T032 [US2] Build the compare page (second upload or pick from saved bills when US5 exists; table with "Not shown on bill" and "n/a") in `source/apps/frontend/src/features/compare/compare-page.tsx`
- [ ] T033 [US2] Add the `/compare` route and nav link in `source/apps/frontend/src/app/app.tsx` and a "Compare with another bill" action in `source/apps/frontend/src/features/decode/decode-page.tsx`

---

## Phase 7: User Story 5 — Saved bills and duplicate detection (Priority: P3)

**Goal**: "My bills" across restarts, instant reopen without AI, duplicate warnings, delete and opt-out.

**Independent Test**: quickstart V6.

### Tests for User Story 5

- [ ] T034 [P] [US5] Unit tests for `factsFingerprint` in `source/libs/analysis/src/fingerprint.spec.ts`: normalisation, null when provider/month/payable missing, two different accounts with identical figures produce the same fingerprint (warning only, never blocks) (data-model.md `SavedBill.factsFingerprint`)
- [ ] T035 [P] [US5] Unit tests for the IndexedDB wrapper in `source/apps/frontend/src/features/history/bill-store.spec.ts` with a fake IndexedDB: save/get/list/delete/deleteAll, lookup by fingerprint, `historyEnabled=false` blocks writes, open failure falls back to session-only (data-model.md `SavedBill.imageSha256`, `SavedBill.facts`, `SavedBill.thumbnail`, `SavedBill.savedAt`, `SavedBill.schemaVersion`)
- [ ] T036 [P] [US5] Unit test for `sha256File` in `source/apps/frontend/src/lib/hash.spec.ts` (matches Node's hash of the same bytes)
- [ ] T037 [P] [US5] API e2e for restore in `source/apps/backend-e2e/src/bills-restore.spec.ts`: valid facts → 201 session usable for questions; invalid → 400; body > 256 KB → 413; identifier-like text in labels is redacted
- [ ] T038 [P] [US5] Playwright journey in `source/apps/frontend-e2e/src/history.spec.ts`: decode, reload page, reopen from My bills in under 2000 ms (SC-005) and ask a question; re-upload same file → "Open saved bill" without an upload request; delete the bill while it is open → returns to the upload screen and the server session is gone; history off saves nothing

### Implementation for User Story 5

- [ ] T039 [P] [US5] Implement `factsFingerprint` in `source/libs/analysis/src/fingerprint.ts` per research R6 (data-model.md `SavedBill.factsFingerprint`) and export it
- [ ] T040 [P] [US5] Implement `sha256File(blob)` with `crypto.subtle` in `source/apps/frontend/src/lib/hash.ts`
- [ ] T041 [P] [US5] Implement the promise-based IndexedDB store and blurred 160 px thumbnail helper in `source/apps/frontend/src/features/history/bill-store.ts` per contracts/client-artifacts.md (Saved bills) (data-model.md `SavedBill.imageSha256`, `SavedBill.facts`, `SavedBill.thumbnail`, `SavedBill.savedAt`, `SavedBill.schemaVersion`)
- [ ] T042 [US5] Add `POST /bills/restore` (validate `restoreRequestSchema`, 256 KB JSON limit, scrub, new session, upload throttle) in `source/apps/backend/src/bills/bills.controller.ts`; export the scrub helper from `source/apps/backend/src/extraction/extraction.service.ts`
- [ ] T043 [US5] Add `restoreBill` to `source/apps/frontend/src/lib/api.ts`
- [ ] T044 [US5] Pre-upload duplicate check and post-extraction fingerprint warning (toast, never blocks) in `source/apps/frontend/src/features/decode/decode-page.tsx`
- [ ] T045 [US5] Build the My bills page (list, reopen via restore, delete with server `DELETE /bills/:id`, history toggle, delete all) in `source/apps/frontend/src/features/history/my-bills-page.tsx` and add the `/bills` route in `source/apps/frontend/src/app/app.tsx`
- [ ] T046 [US5] Let the compare page pick a saved bill in `source/apps/frontend/src/features/compare/compare-page.tsx`

---

## Phase 8: User Story 6 — Solar (net-metering) view (Priority: P3)

**Goal**: Import/export/net units, credit and estimated months of credit for net-metered bills.

**Independent Test**: quickstart V7.

### Tests for User Story 6

- [ ] T047 [P] [US6] Unit tests for `solarSummary` in `source/libs/analysis/src/solar.spec.ts`: LESCO_0005 figures vs bill, KESC_0008 → null, detection from negative history only, credit used up → 0 (data-model.md `SolarSummary.importUnits`, `SolarSummary.exportUnits`, `SolarSummary.netUnits`, `SolarSummary.creditBalance`, `SolarSummary.monthsOfCredit`, `SolarSummary.source`, `SolarSummary.method`)
- [ ] T048 [P] [US6] Playwright check in `source/apps/frontend-e2e/src/solar.spec.ts`: panel present for LESCO_0005 with "Estimate" label; failure path: absent for the standard bill KESC_0008

### Implementation for User Story 6

- [ ] T049 [US6] Implement `solarSummary(facts)` in `source/libs/analysis/src/solar.ts` (data-model.md `SolarSummary.importUnits`, `SolarSummary.exportUnits`, `SolarSummary.netUnits`, `SolarSummary.creditBalance`, `SolarSummary.monthsOfCredit`, `SolarSummary.source`, `SolarSummary.method`) and export it
- [ ] T050 [US6] Build `SolarPanel` in `source/apps/frontend/src/features/decode/solar-panel.tsx` and mount it in `source/apps/frontend/src/features/decode/decode-page.tsx`

---

## Phase 9: User Story 7 — One-page summary (Priority: P3)

**Goal**: Printable/Save-as-PDF one-page summary without identifiers.

**Independent Test**: quickstart V8.

### Tests for User Story 7

- [ ] T051 [P] [US7] Playwright test in `source/apps/frontend-e2e/src/print.spec.ts`: open the print route for the longest training bill, emulate print media, generate a PDF with `page.pdf({format:'A4'})` and assert 1 page; no identifier-like numbers in the page text; failure path: in dark mode the PDF still uses the light palette and stays one page

### Implementation for User Story 7

- [ ] T052 [US7] Build the print view (header, key figures, lines with explanations, chart, alerts) in `source/apps/frontend/src/features/print/print-page.tsx` per contracts/client-artifacts.md (One-page summary)
- [ ] T053 [US7] Add print CSS (`@page` A4, 12 mm, 9 pt tables, forced light palette, hidden chrome) in `source/apps/frontend/src/styles.css`
- [ ] T054 [US7] Add the `/bills/:sessionId/print` route in `source/apps/frontend/src/app/app.tsx` and a "Download summary" action in `source/apps/frontend/src/features/decode/decode-page.tsx`

---

## Phase 10: User Story 8 — Answers in Urdu (Priority: P3)

**Goal**: Urdu chat answers with the same numbers as English.

**Independent Test**: quickstart V9.

### Tests for User Story 8

- [ ] T055 [P] [US8] Unit tests in `source/apps/backend/src/brain/brain.service.spec.ts`: `language: 'ur'` adds the Urdu instruction; default stays English; grounding still verifies Western-digit numbers
- [ ] T056 [P] [US8] API e2e in `source/apps/backend-e2e/src/bills-questions.spec.ts`: `language` accepted, invalid value → 400; batch run requests never send it
- [ ] T057 [P] [US8] Component test in `source/apps/frontend/src/features/decode/chat-panel.spec.tsx`: answer language toggle sends `language`, Urdu answers render RTL with `<bdi>` numbers

### Implementation for User Story 8

- [ ] T058 [US8] Add the Urdu instruction in `source/apps/backend/src/ai/prompts/brain.ts` and thread `language` through `answer()` in `source/apps/backend/src/brain/brain.service.ts` and the controller in `source/apps/backend/src/bills/bills.controller.ts`
- [ ] T059 [US8] Add the answer-language toggle (localStorage `answerLang`) in `source/apps/frontend/src/features/decode/chat-panel.tsx` and pass it in `ask()` in `source/apps/frontend/src/lib/api.ts`
- [ ] T060 [US8] Add `--lang ur` to the eval in `source/apps/backend/src/eval/eval.ts`: ask the 12 question types from `docs/test/csv/level2.csv` on each training bill in English and Urdu and compare the number sets in `source/apps/backend/src/eval/compare.ts` (SC-007)

---

## Phase 11: User Story 9 — Guided phone capture (Priority: P4)

**Goal**: Camera capture, crop and blur warning on phones.

**Independent Test**: quickstart V10.

### Tests for User Story 9

- [ ] T061 [P] [US9] Unit tests in `source/apps/frontend/src/features/capture/image-tools.spec.ts`: crop rectangle clamped to image bounds, minimum size, downscale to ≤ 2400 px, blur score separates training bills from 3 px-blurred copies (fixtures in `source/apps/frontend/src/features/capture/__fixtures__/`)
- [ ] T062 [P] [US9] Component test in `source/apps/frontend/src/features/capture/capture-dialog.spec.tsx`: camera permission denied falls back to file picker; blurry image shows retake prompt with override
- [ ] T063 [P] [US9] Playwright journey in `source/apps/frontend-e2e/src/capture.spec.ts` at 390 px: choose a training bill via the capture input, crop, upload; assert the uploaded image size equals the crop; failure path: a blurred copy shows the retake prompt before any upload

### Implementation for User Story 9

- [ ] T064 [US9] Implement crop math, downscale and variance-of-Laplacian blur score in `source/apps/frontend/src/features/capture/image-tools.ts` per contracts/client-artifacts.md (Captured photo)
- [ ] T065 [US9] Build `CaptureDialog` (`<input accept="image/*" capture="environment">`, draggable crop rectangle with pointer events, blur warning) in `source/apps/frontend/src/features/capture/capture-dialog.tsx`
- [ ] T066 [US9] Add a "Take photo" entry to `source/apps/frontend/src/features/decode/uploader.tsx` that hands the cropped Blob to the existing upload path

---

## Phase 12: User Story 10 — Public link (Priority: P4)

**Goal**: One-container deployment with async uploads, daily limit, access code and demo mode.

**Independent Test**: quickstart V11 and V12.

### Tests for User Story 10

- [ ] T067 [P] [US10] Unit tests for upload jobs in `source/apps/backend/src/bills/upload-jobs.spec.ts`: status transitions queued → reading → checking → done/failed, 10-minute expiry, unknown id (data-model.md `UploadJob.id`, `UploadJob.status`, `UploadJob.result`, `UploadJob.error`, `UploadJob.createdAt`)
- [ ] T068 [P] [US10] Unit tests for the public guard in `source/apps/backend/src/bills/public-guard.spec.ts`: limit 0 = unlimited, counter resets on UTC day change, constant-time code compare, sample-only demo mode (data-model.md `PublicLimits.day`, `PublicLimits.uploads`, `PublicLimits.limit`)
- [ ] T069 [P] [US10] API e2e in `source/apps/backend-e2e/src/bills-jobs.spec.ts`: 202 + poll to done; `DEMO_ONLY` without code for non-sample image; sample image works without code; `DAILY_LIMIT_REACHED` after the limit; wrong codes throttled; `/health` shows `publicMode`; 3 simultaneous job uploads all complete within `MODEL_MAX_CONCURRENCY`
- [ ] T070 [P] [US10] Playwright check in `source/apps/frontend-e2e/src/decode.spec.ts`: upload shows progress steps from job status; demo-mode banner when an access code is required; "Waking up the demo…" shown while `/health` is unreachable (cold start)

### Implementation for User Story 10

- [ ] T071 [US10] Add `ACCESS_CODE`, `DAILY_UPLOAD_LIMIT`, `SERVE_FRONTEND` to `source/apps/backend/src/config/env.ts` and `source/.env.example`
- [ ] T072 [US10] Implement the in-memory job runner in `source/apps/backend/src/bills/upload-jobs.ts` (calls `ExtractionService.extract`, reports status, TTL cleanup; data-model.md `UploadJob.id`, `UploadJob.status`, `UploadJob.result`, `UploadJob.error`, `UploadJob.createdAt`) and register it in `source/apps/backend/src/bills/bills.module.ts`
- [ ] T073 [US10] Implement the public guard (daily counter, `timingSafeEqual` code check, sample-SHA allow list → fake reader; data-model.md `PublicLimits.day`, `PublicLimits.uploads`, `PublicLimits.limit`) in `source/apps/backend/src/bills/public-guard.ts`
- [ ] T074 [US10] Add `POST /bills/jobs` and `GET /bills/jobs/:jobId`, apply the guard to upload/jobs/restore, and add `publicMode` to `source/apps/backend/src/health/health.controller.ts`; endpoints in `source/apps/backend/src/bills/bills.controller.ts`
- [ ] T075 [US10] Serve the built SPA with `express.static` plus SPA fallback when `SERVE_FRONTEND=true` in `source/apps/backend/src/main.ts`
- [ ] T076 [US10] Switch the app upload to the job API with progress steps and the demo-mode banner/access-code field in `source/apps/frontend/src/features/decode/decode-page.tsx` and `source/apps/frontend/src/lib/api.ts`
- [ ] T077 [P] [US10] Copy two training bills into `source/apps/frontend/public/samples/` and add "Try a sample bill" buttons in `source/apps/frontend/src/features/decode/uploader.tsx`
- [ ] T078 [US10] Write the multi-stage `source/Dockerfile` and `source/.dockerignore` per research R11; verify quickstart V11 locally
- [ ] T079 [US10] Deploy to Render (Docker), set env vars in the dashboard, and add the public URL and demo notes to `README.md` and `source/README.md` (quickstart V12)

---

## Phase 13: Polish & cross-cutting concerns

- [ ] T080 [P] Identifier sweep test across new outputs (.ics, print page text, saved-bill records, Urdu answers; saved thumbnails are ≤ 160 px wide and blurred) in `source/apps/frontend-e2e/src/privacy.spec.ts` (SC-006)
- [ ] T081 [P] Axe checks for every new screen at desktop and 390 px in `source/apps/frontend-e2e/src/a11y.spec.ts` (SC-009)
- [ ] T082 Update README sections (features, AI usage for Urdu answers, new env vars, known limitations) in `README.md` and `source/README.md`
- [ ] T083 Run all quickstart scenarios V0–V12 and record results in `specs/002-stretch-goals/quickstart.md`
- [ ] T084 Ponytail review pass: remove unused code, check each new file for cuttable lines, confirm no new dependencies in `source/package.json`

---

## Dependencies & execution order

### Phase dependencies

- **Setup (Phase 1)** → **Foundational (Phase 2)** → all stories.
- Stories are independent of each other except where noted:
  - US2 (compare) can use saved bills only after US5 (T046 depends on T041, T045).
  - US7 (print) shows explanations (US1) and alerts (US4) when present; renders without them.
  - US10 (jobs) changes the upload call used by US5's duplicate check — do US5 first or rebase T044 onto T076.
- **Polish** after the stories you ship.

### Story order (plan delivery order)

US1 → US3 → US4 → US2 → US6 → US8 → US7 → US5 → US9 → US10. One commit per story.

### Within each story

Tests first (must fail) → `libs/analysis` functions → backend endpoints → frontend components → route
wiring.

### Parallel opportunities

- Setup: T001–T004 are sequential (same move); Phase 2: T006 ∥ T007, then T008 → T009, T010 → T011; T012 is independent.
- Every story's test tasks marked [P] run together.
- Pure-function stories can run in parallel by different people after Phase 2: US4 (alerts.ts),
  US2 (compare.ts), US6 (solar.ts), US5 fingerprint (fingerprint.ts) — different files.
- US8 (backend prompt) and US9 (frontend capture) touch disjoint files.

## Parallel example: User Story 4

```text
Together: T025 alerts.spec.ts  |  T026 alerts e2e
Then:     T027 alerts.ts
Then:     T028 alerts-list.tsx + mount
```

## Parallel example: User Story 5

```text
Together: T034 fingerprint.spec | T035 bill-store.spec | T036 hash.spec | T037 restore e2e | T038 history e2e
Together: T039 fingerprint.ts   | T040 hash.ts         | T041 bill-store.ts
Then:     T042 restore endpoint → T043 api client → T044 duplicate checks → T045 My bills → T046 compare picker
```

## Implementation strategy

### MVP first

1. Phase 1 + Phase 2 (shared lib, contracts, exact estimate).
2. Phase 3 (US1 explanations) → validate V1 → commit. This alone delivers the P1 stretch goal.

### Incremental delivery

Then US3 → US4 → US2 (remaining challenge stretch goals done) → US6 → US8 → US7 → US5 → US9 → US10,
validating the matching quickstart scenario and committing after each. Stop at any checkpoint with a
working app.
