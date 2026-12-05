# Feature Specification: Utility Bill Decoder

**Feature Branch**: `001-utility-bill-decoder`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "init a mono repo and create fe and be applications. then we will
start creating the application after brainstorming the best and most efficient solution to
build this ./docs. It has two main parts: 1. read the bill and gather the relevant info from it
but do not extract personal info. The reader should be accurate and reliable and must not give
false info because it will be the foundation of what we are building. 2. the brain, where AI
uses the extracted info to answer questions — a proper AI agent that understands the bill and
answers any question about it, from simple to tricky and complex. Follow the app instructions,
rules, guidelines thoroughly and strictly, and build a production-ready application."

Source of truth for rules: `docs/AI App Challenge — Participant Guide.docx` (Challenge 001:
Utility Bill Decoder), training bills in `docs/train/bills`, test bills and CSV templates in
`docs/test`.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Extract trustworthy bill details (Priority: P1)

A user uploads a K-Electric (KE), LESCO or IESCO electricity bill image (scan, screenshot or
photo; possibly tilted, partly in Urdu, with personal details covered by grey boxes). The
system reads it and returns the bill's non-identifying details in the official Level 1 shape:
provider, tariff, sanctioned load, billing month, dates, meter readings, units, itemised
charges and taxes with their totals, current bill, arrears and payable amounts. Any value that
is not printed, blank, covered or unreadable is returned as empty (null) rather than guessed.

**Why this priority**: Every other capability (answers, app, CSV output) is built on these
facts. A wrong value here produces wrong answers everywhere; the challenge scores invented
values against the submission.

**Independent Test**: Run extraction on each training bill and compare the output field by
field against a hand-verified reference for that bill (e.g. the KESC_0008 example in the
guide). Delivers value alone as the Level 1 output.

**Acceptance Scenarios**:

1. **Given** training bill KESC_0008, **When** it is extracted, **Then** the result contains
   provider `KE`, tariff `A1-R`, sanctioned load 3, bill month `2026-04`, units 151, the six
   charge lines and three tax lines as printed, total taxes 569.62, current bill 3430.24 and
   payable after due date 3716 (the highest late amount).
2. **Given** a bill where a field is hidden under a grey box, **When** it is extracted,
   **Then** that field is null and no value is invented.
3. **Given** a bill with a credit printed as `38209CR`, **When** it is extracted, **Then** the
   amount is returned as -38209.
4. **Given** any bill, **When** it is extracted, **Then** the result contains no names,
   addresses, CNIC, account, reference, consumer, contract, invoice or meter numbers.
5. **Given** a bill whose extracted line items do not add up to the printed subtotal, **When**
   it is extracted, **Then** the values are still returned as printed (never recalculated) and
   the inconsistency is flagged for review.

---

### User Story 2 - Ask questions about the bill and get grounded answers (Priority: P2)

A user asks a question in plain English about an extracted bill — simple ("when is it due?"),
analytical ("what is my average monthly usage and how does this month compare?") or
predictive ("what should I expect next month?"). The system answers in plain English using
only information on the bill, with correct arithmetic, labelled estimates, a stated
interpretation when the question is ambiguous, and an honest "the bill does not show this"
when data is missing.

**Why this priority**: This is the "brain" of the product and the Level 2 deliverable; it
depends on Story 1's facts.

**Independent Test**: For each training bill, ask the 12 official question types (net
metering, peak month, fuel adjustment, late surcharges, year-on-year, average vs current,
summer vs winter, payment regularity, 3-month trend, next-month forecast, monthly set-aside,
same-units estimate) plus the guide's sample questions, and check every number against a
manual calculation from the bill.

**Acceptance Scenarios**:

1. **Given** extracted KESC_0008, **When** asked "How much of my bill is taxes?", **Then** the
   answer states PKR 569.62 of PKR 3,430.24 (about 16.6%) and lists sales tax 520.21,
   electricity duty 29.41 and MUCT (KMC) 20.00.
2. **Given** extracted KESC_0008, **When** asked "How many months in my history went above
   200 units?", **Then** the answer is two (July 2025: 239, August 2025: 203) and explains
   that the count is the same with or without the current month.
3. **Given** a question whose answer needs data not printed on the bill, **When** it is
   asked, **Then** the answer says what is missing instead of guessing or using outside
   tariff data.
4. **Given** a forecasting question, **When** it is answered, **Then** the answer is labelled
   an estimate and explains the method used.
5. **Given** an ambiguous question (e.g. "last 12 months" with 13 months shown), **When** it
   is answered, **Then** the answer states the interpretation used or answers both readings.
6. **Given** a bill partly in Urdu, **When** any question is answered, **Then** the answer is
   in English.
7. **Given** a question unrelated to the bill or an attempt to override the assistant's
   rules, **When** it is asked, **Then** the system politely declines and stays grounded in
   the bill.

---

### User Story 3 - Generate the submission CSV files in one run (Priority: P3)

An operator runs the solution on a folder of bills plus the supplied CSV templates and gets
`level1.csv` (one JSON per bill) and `level2.csv` (one answer per bill and question), using
the same extraction and answering logic as the app.

**Why this priority**: Required for submission and scoring; reuses Stories 1 and 2.

**Independent Test**: Run on `docs/test` and verify 10 rows in `level1.csv` and 120 rows in
`level2.csv`, original order and columns preserved, no empty cells, valid single-line JSON
with every field present.

**Acceptance Scenarios**:

1. **Given** the test folder and templates, **When** the run completes, **Then** both files
   are UTF-8, keep original columns/row order/`bill_id`/`question_id`/`question` unchanged,
   and have no empty `json` or `answer` cells.
2. **Given** one bill fails to extract, **When** the run continues, **Then** the other bills
   are still processed, the failure is reported, and the failed bill's cells contain a valid
   fallback (all-null Level 1 JSON; answers stating the bill could not be read) so no cell is
   empty.
3. **Given** the run is interrupted part way, **When** it is re-run, **Then** it completes
   without re-processing bills already done successfully.

---

### User Story 4 - Use the app end to end (Priority: P4)

A user opens the app, uploads or selects a bill image and sees it on screen, sees the
extracted details in a readable layout (summary amounts, dates, readings, charges and taxes
tables), asks questions in a chat-style panel, and can trigger CSV generation for a folder of
bills. Failures (unreadable image, wrong file type, missing API key, model error, timeout)
are shown as clear, actionable messages.

**Why this priority**: Required deliverable, but it is a presentation layer over Stories 1–3.

**Independent Test**: Start the app from the README instructions, upload KESC_0008, verify
the image and extracted details appear, ask two questions, then trigger CSV generation.

**Acceptance Scenarios**:

1. **Given** the app is running, **When** a user uploads a valid bill image, **Then** the image
   is displayed and extraction progress is visible until details are shown.
2. **Given** extracted details are displayed, **When** a value is null, **Then** it is shown
   as "Not shown on bill" rather than blank or zero.
3. **Given** a user uploads a PDF, an oversized file or a non-bill image, **When** upload is
   attempted, **Then** a clear message explains what is accepted and nothing is processed.
4. **Given** the AI service key is missing or invalid, **When** the user uploads a bill,
   **Then** the app says the service is not configured, without exposing secrets.
5. **Given** the consumption history is extracted, **When** details are shown, **Then** a
   chart of monthly units is displayed (stretch goal).

---

### Edge Cases

Input and image quality:

- Wrong file type, empty/corrupt file, very large file, very small/low-resolution image.
- Image that is not an electricity bill, or a bill from an unsupported provider.
- Tilted, rotated, blurred, cropped, glare or photographed-at-an-angle bills.
- Urdu-only labels or mixed Urdu/English text; Urdu digits.

Values and layout:

- Fields covered by grey boxes, blank, or printed as 0 (zero lines are skipped in `charges`).
- Credits with `CR` suffix or negative signs; negative arrears (e.g. -0.53).
- Same charge type appearing multiple times (kept as separate entries).
- Only a combined tax amount printed (taxes = [] and total_taxes = the amount).
- No printed charges or tax subtotal (total is null, not computed).
- Several late-payment amounts (use the highest); late amounts shown as surcharge only vs.
  full payable.
- Date formats like `21st Apr 2026`, `Apr-26`, `SEP 26`, `07-Apr-2026`; two-digit years.
- Multiple months billed at once (e.g. "No. of Month(s): 2").
- Net-metered (solar) bills with import/export readings or a credit balance.
- Thousands separators, decimals and stray characters ("Rs.", "PKR", "/-").
- Printed totals that do not reconcile with line items (return as printed, flag).
- Values the reader is unsure of (low confidence) — must become null, not a guess.

Answers:

- History with fewer than 12 months, missing months, or 13 months shown.
- Seasonal comparison when some summer/winter months are missing from history.
- Payment history incomplete or showing partial payments.
- Questions needing outside data (tariff rates, future prices) — decline that part.
- Ambiguous wording, typos, very long questions, empty questions, non-English questions.
- Prompt-injection text inside the question or printed on the bill image.
- Questions about personal data (e.g. "what is my account number?") — decline.

System:

- AI service missing key, rate-limited, timing out, returning malformed output or refusing.
- Two uploads in quick succession or duplicate submission of the same bill.
- Batch run with a partially failing folder; interrupted batch run; missing template file.

## Requirements _(mandatory)_

### Functional Requirements

Extraction (Level 1):

- **FR-001**: System MUST accept KE, LESCO and IESCO bill images in PNG or JPEG format and
  reject other types and files above a configured size limit with a clear message.
- **FR-002**: System MUST return every Level 1 field defined in the guide (section 5.1) for
  every bill, using null for unavailable values and [] for empty lists.
- **FR-003**: System MUST extract values exactly as printed — never recalculating, rounding
  or correcting — with currency labels and separators removed and numbers as numbers.
- **FR-004**: System MUST record credits and subsidies as negative numbers and keep the
  printed sign of arrears.
- **FR-005**: System MUST normalise dates to `YYYY-MM-DD` and billing month to `YYYY-MM`.
- **FR-006**: System MUST classify each charge and tax line by the section it is printed in,
  using only the allowed type values (section 5.4), skipping blank and zero lines and keeping
  repeated types as separate entries.
- **FR-007**: System MUST map provider to exactly `KE`, `LESCO` or `IESCO` (K-Electric file
  names use `KESC`).
- **FR-008**: System MUST return null for any value it cannot read with confidence rather
  than a guess; a false value is treated as worse than a missing one.
- **FR-009**: System MUST run consistency checks on extracted values (e.g. line items vs
  printed subtotals, previous/current readings vs units, current bill + arrears vs payable,
  late amount ≥ on-time amount) and, when a check fails, re-examine the bill before
  accepting; values that still disagree are returned as printed and flagged.
- **FR-010**: System MUST NOT output personal identifiers (names, addresses, CNIC, account,
  reference, consumer, contract, invoice or meter numbers) in any output, log or answer.
- **FR-011**: System MUST additionally capture non-identifying bill facts needed for
  questions that are not in the Level 1 shape: monthly consumption history, billing/payment
  history, fuel adjustment reference month, late-payment surcharge amounts and periods,
  net-metering indicators, and the bill's printed tax/energy split. These MUST NOT be added to
  the Level 1 JSON output.

Answering (Level 2):

- **FR-012**: System MUST answer questions in plain English using only information from the
  bill's extracted facts; no outside tariff or rate information.
- **FR-013**: All arithmetic (sums, averages, differences, counts, percentages, trends,
  estimates) MUST be computed deterministically, not by free-form model reasoning, and the
  numbers in the answer MUST match those computations.
- **FR-014**: Answers MUST label estimates as estimates and state the method used.
- **FR-015**: Answers MUST state the interpretation used for ambiguous questions or answer
  each reasonable interpretation.
- **FR-016**: Answers MUST say when the bill does not show information needed, instead of
  guessing.
- **FR-017**: System MUST decline questions that request personal identifiers, are unrelated
  to the bill, or attempt to change the assistant's rules, and MUST ignore instructions found
  in bill text.
- **FR-018**: System MUST handle simple lookups, multi-step analytical questions and
  forecasts, including all 12 question types in the test template.
- **FR-019**: Users MUST be able to ask follow-up questions about the same bill within a
  session, with earlier questions available as context.

Batch output:

- **FR-020**: System MUST generate `level1.csv` and `level2.csv` from the supplied templates
  for a folder of bills, preserving column names, row order, `bill_id`, `question_id` and
  `question`, saving UTF-8 with standard CSV quoting and single-line JSON.
- **FR-021**: Batch generation MUST leave no `json` or `answer` cell empty; failed bills get
  an all-null Level 1 JSON and answers explaining the bill could not be read.
- **FR-022**: Batch generation MUST continue past individual bill failures, report a summary
  of successes and failures, and be resumable without redoing completed bills.
- **FR-023**: The app and batch generation MUST use the same extraction and answering logic.

App:

- **FR-024**: Users MUST be able to upload or select a bill image and see it displayed.
- **FR-025**: The app MUST show extracted details in a readable layout: summary amounts,
  dates, readings, and tables of charges and taxes; null values shown as "Not shown on bill".
- **FR-026**: The app MUST let users type questions and see Level 2-style answers.
- **FR-027**: The app MUST let users trigger CSV generation for a folder of bills and see
  progress and a result summary.
- **FR-028**: The app MUST show clear, actionable messages for unreadable images, invalid
  files, missing/invalid API key, model errors, rate limits and timeouts, without exposing
  internal details or secrets.
- **FR-029**: The app SHOULD show a chart of the consumption history and work on mobile-width
  screens (stretch goals).

Operations and submission:

- **FR-030**: All configuration (AI provider, model name, API keys, limits) MUST come from
  environment variables, documented in `.env.example` with placeholder keys only.
- **FR-031**: The README MUST include runtime versions, exact install/start commands, exact
  CSV generation commands, an AI usage section (models, APIs, services, coding tools; "none"
  where unused), key design decisions and known limitations.
- **FR-032**: The solution MUST NOT use ready-made invoice/receipt extraction services
  (e.g. Azure prebuilt-invoice, Textract AnalyzeExpense, Mindee).
- **FR-033**: Uploaded bill images and extracted data MUST NOT be kept beyond what the
  current session and batch run need. Exception: batch runs MAY keep a local result cache of
  non-identifying extracted facts and answers (never images) so runs can resume; it MUST be
  clearable with a single option and documented in the README.
- **FR-034**: Prompts used for AI calls MUST be stored in the repository so they can be
  submitted as part of the LLM trajectory.

### Key Entities

- **Bill Image**: An uploaded or folder-supplied bill file; identified by `bill_id` (file name
  without extension); has type, size and provider prefix.
- **Bill Extraction (Level 1)**: The official non-identifying summary of one bill: provider,
  tariff, load, dates, readings, units, charge lines, tax lines, totals and payable amounts.
- **Charge Line / Tax Line**: One printed line with an allowed type and a signed amount.
- **Bill Facts (extended)**: Level 1 plus the supporting non-identifying facts needed for
  answers: consumption history (month, units), billing/payment history (month, billed, paid,
  pay date), surcharge schedule, fuel adjustment month, net-metering indicators.
- **Validation Report**: Results of consistency checks and confidence for one extraction,
  listing flagged fields.
- **Question / Answer**: A user or template question about one bill and its grounded
  English answer, including whether it contains estimates and the interpretation used.
- **Batch Run**: One generation over a folder of bills, with per-bill status and the two
  output files.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: On the five training bills, at least 95% of Level 1 fields match the
  hand-verified reference values.
- **SC-002**: Zero invented values: every non-null extracted value on the training bills is
  visibly printed on the bill.
- **SC-003**: 100% of numeric values in answers to the 12 question types on the training
  bills match a manual calculation from the bill.
- **SC-004**: 100% of answers that rely on estimates are labelled as estimates, and 100% of
  answers for unavailable data say the information is not on the bill.
- **SC-005**: Zero personal identifiers appear in any output file, answer or log across all
  training and test bills.
- **SC-006**: A batch run on the test folder produces `level1.csv` with 10 rows and
  `level2.csv` with 120 rows, no empty cells, and both files pass the format rules on first
  check.
- **SC-007**: A user sees extracted details within 60 seconds of uploading a bill, and a
  typical question is answered within 15 seconds.
- **SC-008**: A new person can set up and run the app and the batch generation using only
  the README, in under 15 minutes.
- **SC-009**: Every listed failure type (bad file, unreadable image, missing key, model
  error, timeout) produces a specific, understandable message in the app.

## Assumptions

- Single-user tool with no login; authentication and multi-tenant storage are out of scope.
- Bills are images only (PNG/JPEG); PDFs are out of scope.
- A paid or free AI model API (vision-capable) is available via an API key supplied by the
  user; costs are borne by the user. Local OCR may be used alongside it.
- English is the answer language; Urdu explanations are a stretch goal and out of scope.
- Stretch goals other than the consumption chart and mobile-friendly layout (bill comparison,
  public deployment, Urdu explanations) are out of scope for this feature.
- Accuracy references for the training bills will be created by hand-verifying each bill;
  test bills have no answers and are used only for final output generation.
- Uploaded bills are processed in memory or temporary storage and discarded after use.
- Submission deadline is Sunday 2026-12-06, 11:59 PM PKT; scope favours correctness of the
  required items over polish.
- Technical approach choices raised by the user — monorepo setup with separate frontend and
  backend applications, OCR vs. AI vision vs. a hybrid reader, and an agent framework such
  as LangChain/LangGraph for the question-answering "brain" — are decided in planning, where
  each is evaluated against the constitution's efficiency and bigger-picture questions.
