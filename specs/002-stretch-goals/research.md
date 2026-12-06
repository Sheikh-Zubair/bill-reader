# Research: Stretch Goals and Value-Add Features

Each decision: **Decision / Rationale / Alternatives considered**. Edge cases from the spec are mapped
to a handling strategy in R12.

## R1. Where the analysis logic lives

- **Decision**: Move `apps/backend/src/analysis/*` (pure functions, only depends on
  `@bill-reader/contracts`) into a new Nx library `libs/analysis`, imported as
  `@bill-reader/analysis` by the backend (answer tools) and the frontend (compare, estimate, alerts,
  solar). Move its spec file with it.
- **Rationale**: The constitution allows a library only when code is actually shared; it now is. One
  implementation means the slider, alerts and chatbot always show the same numbers.
- **Alternatives**: New endpoints per calculation (extra latency, slider would lag); duplicating code
  in the frontend (numbers could drift).

## R2. Line-item explanations (US1)

- **Decision**: A typed glossary `Record<ChargeType | TaxType, {en, ur}>` plus an ordered list of
  label patterns (regex → entry) for common printed labels: `FCA|FPA|Fuel` → fuel adjustment with
  `{month}`; `QTA|Quarterly` → quarterly adjustment; `PHL` → additional surcharge for circular-debt
  (PHL) financing; `F\.?C\.? Surcharge` → financing cost surcharge; `Variable|Units|Energy` → energy;
  `Fixed` → fixed charge; `ED|Electricity Duty`; `GST|Sales Tax`; `KMC|MUCT` → municipal;
  `TV|PTV` → TV fee; `Meter Rent`. Unknown lines use the type's generic text and show the printed
  label. `{month}` is filled from `fuelAdjustment.referenceMonth`; if missing, the sentence drops the
  month (never guessed).
- **Labels**: `Level1` lines have no label, so `toFacts` will keep the transcribed labels in a new
  `BillFacts.lineLabels` (same order as the lines, PII-scrubbed, default null) — see data-model.md.
- **Rationale**: FR-002 forbids invented facts; a reviewed glossary is deterministic and testable
  (SC-001).
- **Alternatives**: LLM-generated explanations (cost, latency, risk); a translation service for Urdu
  (external call, unreviewed text).

## R3. Urdu rendering

- **Decision**: Wrap Urdu text in `<span lang="ur" dir="rtl">`; wrap amounts and month names in
  `<bdi dir="ltr">`; keep Western digits; font stack `"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq",
  "Urdu Typesetting", "Noto Naskh Arabic", serif` (system fonts; no web font download). The toggle is
  stored in localStorage (`explainLang`).
- **Rationale**: Correct bidi with numbers and "PKR"; no dependency; Western digits match the bill.
- **Alternatives**: Bundling a web font (~1 MB), i18n library (not needed for one string table).

## R4. "What if" estimate calibration (US3, FR-009)

- **Decision**: Change `estimateBillForUnits` to scale from the printed current bill:
  `estimate(u) = current_bill × (fixed + perUnit × u) / charges` where
  `charges = Σ charge lines` (or `total_charges`), `fixed = Σ fixed + meter_rent`,
  `perUnit = (charges − fixed) / units_consumed`. At `u = units_consumed` this equals `current_bill`
  exactly. Return `missing` when charges ≤ 0 or units ≤ 0.
- **Rationale**: The current formula adds `total_taxes` to the charge-line sum, which on LESCO/IESCO
  summary bills also includes FPA printed outside the current bill, so the slider would not reproduce
  the printed bill. Scaling from the printed bill makes FR-009 hold for every layout.
- **Alternatives**: Keep the formula and special-case summary layouts (brittle); slab modelling (needs
  tariff tables, out of scope).
- **Impact**: The chatbot estimate tool output changes slightly; update its unit tests and the eval
  reference numbers that use it.

## R5. Alerts thresholds (US4)

- **Decision**: `usage_spike` when this month's units ≥ 1.30 × mean of previous months, only if ≥ 6
  previous months have units and the mean > 0. `payment_gap` per history month with `paid` = 0 or
  `paid < billed − 1` (PKR 1 tolerance), skipping months where `paid` is null (not printed) and
  months whose shortfall is covered by a later overpayment noted by `paymentSummary`. `fuel_adjustment`
  (info only) when FPA/FCA ≥ 10% of the current bill. Net-metered bills skip `usage_spike` (negative
  units).
- **Rationale**: Matches FR-010/011; tolerance avoids false alarms from rounding (SC-004).
- **Alternatives**: Statistical outlier tests (overkill for 12 points).

## R6. Saved-bill storage and duplicates (US5)

- **Decision**: IndexedDB database `bill-reader`, store `bills` keyed by `imageSha256`, index on
  `factsFingerprint`. Record: facts (already PII-scrubbed), 160 px-wide JPEG thumbnail blurred with a
  canvas `filter: blur(2px)` (illustrative; identifiers unreadable), `savedAt`. File hash via
  `crypto.subtle.digest('SHA-256', await file.arrayBuffer())` before upload. Fingerprint:
  `provider|bill_month|tariff|units_consumed|payable_within_due_date` (lower-cased, nulls as `-`;
  only when provider, month and payable are present). History toggle in localStorage
  (`historyEnabled`, default on). If IndexedDB is unavailable or throws, fall back to session-only
  with a one-time notice.
- **Rationale**: Native, no server storage of personal documents, works offline, fast (< 2 s, SC-005).
- **Alternatives**: Server JSON files (privacy on a shared host), localStorage (5 MB limit, sync API),
  `idb` wrapper library (rung 5 not installed; a ~40-line promise wrapper suffices).
- **Hash equality note**: the server hashes the original upload bytes; the client hashes the same
  bytes (after crop, the cropped JPEG is both hashed and uploaded), so both agree.

## R7. Re-opening a saved bill for Q&A (US5, FR-013)

- **Decision**: `POST /api/bills/restore` with `{ facts }`. Server validates with `billFactsSchema`
  (body limit 256 KB), re-runs the PII scrub, creates a session with a new `billId` and thread, returns
  the normal session response. Throttled like uploads. No AI call.
- **Rationale**: The brain needs server-side facts; facts are the user's own data, so trusting them for
  their own Q&A is acceptable once validated and scrubbed.
- **Alternatives**: Keep sessions forever server-side (memory growth, privacy); re-upload image (AI
  cost, defeats FR-013).

## R8. Calendar reminder (US3)

- **Decision**: RFC 5545 VCALENDAR with one all-day VEVENT on `due_date`, `SUMMARY:Pay {provider}
  electricity bill ({month})`, `DESCRIPTION:Payable by due date PKR x\nAfter due date PKR y`, a
  `VALARM` 1 day before, `UID` = `{imageSha256 first 16}@bill-reader`, CRLF line endings, text escaped
  (`\\`, `\;`, `\,`, `\n`). Hidden when `due_date` is missing; replaced by an "Overdue" note when due
  date < today (local date).
- **Rationale**: Works in Google, Outlook and Apple calendars; no identifiers (FR-007, SC-006).
- **Alternatives**: Google Calendar link (one vendor), ics library (unneeded).

## R9. One-page export (US7)

- **Decision**: Route `/bills/:sessionId/print` renders a compact A4 layout; `@media print` hides app
  chrome, forces light colours, `@page { size: A4; margin: 12mm }`; charge/tax tables are capped by
  font size (9 pt) and the history chart height so the page never spills (tested with the longest
  training bill). A "Download summary" button opens the route and calls `window.print()`.
- **Rationale**: Native "Save as PDF"; zero bundle cost.
- **Alternatives**: jsPDF / react-pdf (large, duplicate layout code).

## R10. Urdu answers (US8)

- **Decision**: `questionRequestSchema` gains `language: z.enum(['en','ur']).default('en')`. The brain
  appends "Write the final answer in Urdu (اردو). Keep all numbers in Western digits exactly as
  calculated, keep 'PKR' and month names in English." Grounding verifier unchanged. Eval:
  `nx run backend:eval -- --answers --lang ur` compares the set of numbers with the English answer.
- **Rationale**: Single model call; existing number checks keep working.
- **Alternatives**: Separate Urdu prompt file (duplication); post-translation (second call, drift).

## R11. Public deployment (US10)

- **Decision**: Multi-stage `Dockerfile` (node:26-slim; `npm ci`; `nx build backend frontend`; run
  `node dist/apps/backend/main.js` with `SERVE_FRONTEND=true`). Host: **Render free web service
  (Docker)** — no card needed, HTTPS, single instance (in-memory sessions/jobs are fine); cold start
  (~30–60 s after 15 min idle) is shown as "Waking up the demo…" by the health check. Alternative
  host documented: Hugging Face Spaces (Docker). Upload jobs: `POST /api/bills/jobs` → `202 {jobId}`;
  `GET /api/bills/jobs/:id` → `{status: queued|reading|checking|done|failed, result?, error?}`; jobs
  expire after 10 min. Guard: `DAILY_UPLOAD_LIMIT` (0 = unlimited) counted per UTC day in memory;
  `ACCESS_CODE` (unset = open) sent as `X-Access-Code`, compared with `timingSafeEqual`; without a
  valid code, uploads whose SHA-256 matches a bundled sample use the fake reader and other images get
  `DEMO_ONLY` (403 with a clear message). Wrong codes are throttled (5/min).
- **Rationale**: Covers FR-023–025 and SC-008 with no new dependency and no paid service.
- **Alternatives**: Vercel/Netlify functions (10–60 s limits; Nest + sharp heavy), Fly.io (card
  required), SSE for job progress (polling is simpler and proxy-proof).

## R12. Edge cases → handling

| Edge case | Strategy | Test |
| --- | --- | --- |
| Line type with no glossary match / Urdu-only label | Generic type text + printed label | unit (glossary) |
| FPA/FCA without reference month | Sentence without month | unit |
| Urdu mixed with numbers/PKR | `<bdi>` isolation, Western digits | component + visual e2e |
| Same bill compared twice | Detect by SHA-256 → "same bill" message | unit + e2e |
| Different providers | Show comparison + note | unit |
| Net-metered vs standard pair | Units compared as printed; note | unit |
| Credit (negative) amounts | Signed differences; "credit" label | unit |
| Missing value on one side | "Not shown on bill", no difference | unit |
| % change from zero | "n/a" | unit |
| Due date passed / missing | "Overdue" note / no reminder | unit + e2e |
| Credit bill, nothing payable | Reminder hidden; note "nothing to pay" | unit |
| Slider at 0 / far above history | Fixed part only / allowed, labelled estimate; max = 3× highest month | unit |
| Bill without itemised charges | Use total_charges; fixed = 0 (note) | unit |
| Net-metered slider | Note: exports not modelled | component |
| Short/gappy history (< 6 months) | No spike alert | unit |
| Negative units | Skip spike alert | unit |
| Overpayment covering earlier month | No gap alert for covered month | unit |
| No payment history printed | No payment alerts | unit |
| Re-photographed bill | Fingerprint warning (not block) | unit + e2e |
| Two accounts with identical figures | Warning only; user can keep both | unit |
| Delete while bill open | Delete session server-side, return to upload screen | e2e |
| IndexedDB unavailable/corrupt | Session-only + notice | component (mock failure) |
| History off | No writes; list hidden | e2e |
| Net metering only from negative history | Solar panel with "import/export not printed" | unit |
| Credit used up | Months of credit = 0, says so | unit |
| Long charge lists in export | 9 pt tables; test longest bill fits A4 | e2e (print media emulation) |
| Dark mode printing | Print CSS forces light palette | e2e |
| Camera permission denied | Falls back to file picker with message | component |
| Very large photos | Downscale to 2400 px before upload | unit |
| Crop outside image | Clamp handles to image bounds | unit |
| Low light / blurry | Blur score below threshold → retake prompt (can override) | unit with fixtures |
| Flooding / key exhaustion | Daily limit + throttles + access code | API e2e |
| Host request limit | Async job + polling | API e2e |
| Cold start | Health check shows "waking up" | manual (quickstart) |
| Simultaneous visitors | Existing `MODEL_MAX_CONCURRENCY` queue; jobs independent | API e2e |
| Restored facts tampered / oversized | zod validation, 256 KB limit, PII scrub | API e2e |
