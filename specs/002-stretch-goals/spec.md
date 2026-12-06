# Feature Specification: Stretch Goals and Value-Add Features

**Feature Branch**: `002-stretch-goals`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Plan the remaining stretch goals and features beyond them" — the
remaining challenge stretch goals (line-item explanations in English/Urdu, comparing two bills,
public deployment) plus value-add features: due-date reminder, "what if" units estimate, unusual
usage alerts, bill history with duplicate detection, solar (net-metering) view, one-page summary
export, guided phone capture, and Urdu answers.

Builds on feature `001-utility-bill-decoder` (extraction, answers, batch CSV, app). Source of the
stretch goals: `docs/AI App Challenge — Participant Guide.md` §7.2.

## Prerequisites — Phase 0: Lock the submission (blocks all stories below)

These finish feature 001's submission and MUST be done before any story in this spec starts
(deadline 2026-12-06 23:59 PKT). They are tracked as remaining tasks in
`specs/001-utility-bill-decoder/tasks.md`.

| #    | Item                                                                                       | 001 task       | Done when                                                     |
| ---- | ------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------------------------- |
| P0-1 | Generate `output/level1.csv` and `output/level2.csv` on the test bills with the real model | T090           | 10 and 120 rows, original order, no empty cells               |
| P0-2 | Update the README AI usage section to the models actually used                             | T085 (amend)   | Listed models/services match the configured provider          |
| P0-3 | Export the LLM trajectory (coding-agent chat history) and point to the AI prompts          | — (guide §8.4) | Trajectory file committed; README links it                    |
| P0-4 | Run the quickstart validation scenarios                                                    | T091           | V1–V9 pass                                                    |
| P0-5 | Push to a public GitHub repository (default branch)                                        | — (guide §8)   | Repo reachable without login; last commit before the deadline |
| P0-6 | Record the demo video (optional)                                                           | T092           | `demo/demo.mp4` ≤ 3 min, or linked in README                  |

After Phase 0, every story below ships as its own commit so the submission is never left broken.

**Status (2026-12-06)**: P0-1, P0-2, P0-3 and P0-5 done (CSVs regenerated with the allowed model
`gpt-5-mini`; clean-clone setup and app start verified). P0-4 is only partly done (clean-clone run,
not the full V1–V9 list). P0-6 (demo video) is open.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Understand each line item in English or Urdu (Priority: P1)

A user looking at the charges and taxes of a decoded bill sees a one-line plain-language meaning
for every line (for example what "FCA Feb-26" or "Uniform Quarterly Adjustment" means) and can
switch the explanations between English and Urdu.

**Why this priority**: Challenge stretch goal; directly serves the product goal ("explain the bill
in plain language"); uses data already extracted; no extra cost per bill.

**Independent Test**: Decode a training bill, open Charges & taxes, check every line has an
explanation, switch to Urdu and check every line is explained in Urdu, right-to-left.

**Acceptance Scenarios**:

1. **Given** a decoded KESC_0008, **When** the user opens Charges & taxes, **Then** each of the six
   charge lines and three tax lines shows a one-sentence explanation that mentions only information
   printed on the bill (e.g. the fuel adjustment month).
2. **Given** explanations are shown, **When** the user switches to Urdu, **Then** all explanations
   appear in Urdu with right-to-left layout and amounts unchanged.
3. **Given** a line of an uncommon kind ("other"), **When** it is shown, **Then** a generic
   explanation is shown together with the printed label, never an invented meaning.

---

### User Story 2 - Compare two bills side by side (Priority: P2)

A user decodes a second bill and sees both bills next to each other with the change in units,
each charge type, taxes and amounts payable, in absolute and percentage terms.

**Why this priority**: Challenge stretch goal; answers a common real question ("why is this bill
higher?").

**Independent Test**: Decode two different training bills, open the comparison, check each
difference against a manual calculation.

**Acceptance Scenarios**:

1. **Given** two decoded bills, **When** the user opens the comparison, **Then** units, each charge
   type, total taxes, current bill and payable amounts are shown for both with the difference and
   percentage change.
2. **Given** a value missing on one bill, **When** compared, **Then** it shows "Not shown on bill"
   and no difference is calculated for it.
3. **Given** the same bill image is chosen twice, **When** comparing, **Then** the user is told it is
   the same bill.
4. **Given** bills from different providers, **When** compared, **Then** the comparison is shown
   with a note that layouts and tariffs differ.

---

### User Story 3 - Plan ahead: due-date reminder and "what if" estimate (Priority: P2)

A user adds the due date to their calendar with the amounts to pay, and moves a units slider to see
an estimated bill for a different consumption, clearly labelled as an estimate.

**Why this priority**: Small, high-value actions that turn reading into acting; reuse existing
calculations.

**Independent Test**: Download the reminder for KESC_0008 and open it in a calendar app; move the
slider to the current month's units and see the current bill reproduced.

**Acceptance Scenarios**:

1. **Given** a bill with a future due date, **When** the user adds a reminder, **Then** a calendar
   file is downloaded containing the due date, amount payable within and after the due date, and no
   personal identifiers.
2. **Given** the due date has passed, **When** the bill is shown, **Then** the reminder action is
   replaced by an "overdue" note.
3. **Given** the slider is set to this month's units, **When** the estimate updates, **Then** it
   equals the current bill (within PKR 1) and is labelled "Estimate".
4. **Given** a net-metered bill, **When** the slider is used, **Then** a note explains that exported
   units are not modelled.

---

### User Story 4 - Get alerted to unusual usage and payments (Priority: P2)

On the summary, a user sees short alerts when something stands out: usage far above their usual,
a large fuel adjustment, or months in the history with no or partial payment.

**Why this priority**: Surfaces insights users would otherwise have to ask for; reuses existing
analysis.

**Independent Test**: Decode IESCO_0004 and see an alert for the unpaid July 2026; decode KESC_0008
and see no false alarms.

**Acceptance Scenarios**:

1. **Given** this month's units are at least 30% above the average of previous months, **When** the
   summary is shown, **Then** an alert states the percentage and the average used.
2. **Given** the payment history shows a month with zero or partial payment, **When** shown,
   **Then** an alert names the month(s).
3. **Given** fewer than 6 months of history, **When** shown, **Then** no average-based alert is
   raised.

---

### User Story 5 - Keep a history of decoded bills and catch duplicates (Priority: P3)

A user returns later, opens "My bills", reopens a previously decoded bill without reading it again,
deletes bills they no longer want, and is warned when uploading a bill that was already decoded
(same image, or a new photo of the same bill).

**Why this priority**: Turns a one-off tool into an ongoing one; enables comparisons and trends;
larger effort.

**Independent Test**: Decode a bill, restart the app, reopen it from "My bills"; upload the same
image again and see the duplicate warning; delete it and confirm it is gone.

**Acceptance Scenarios**:

1. **Given** a decoded bill, **When** the user opens "My bills", **Then** it is listed with provider,
   bill month and amount payable, and opens instantly without a new AI reading.
2. **Given** the exact same image is uploaded again, **When** uploaded, **Then** the user is offered
   to open the saved bill instead.
3. **Given** a different photo of an already saved bill (same provider, month, tariff, units and
   payable), **When** uploaded, **Then** the user is warned it looks like a duplicate.
4. **Given** the user deletes a saved bill, **When** they reopen "My bills", **Then** it is gone and
   no data about it remains.
5. **Given** the user has turned history off, **When** bills are decoded, **Then** nothing is saved.

---

### User Story 6 - Solar (net-metering) view (Priority: P3)

A net-metered customer sees units imported and exported, net units, the credit balance and roughly
how many months the credit lasts at their average bill.

**Why this priority**: Valuable for a growing user group; only applies to net-metered bills.

**Independent Test**: Decode LESCO_0005 and check the import/export/net figures and credit
against the bill.

**Acceptance Scenarios**:

1. **Given** a net-metered bill, **When** the summary is shown, **Then** a solar panel shows the
   printed import, export and net units and the credit balance.
2. **Given** a standard bill, **When** shown, **Then** no solar panel appears.
3. **Given** the months-of-credit estimate is shown, **Then** it is labelled an estimate with its
   method.

---

### User Story 7 - Download a one-page summary (Priority: P3)

A user downloads or prints a one-page summary of the bill: key amounts, charges and taxes, the
history chart and any alerts.

**Why this priority**: Easy to share with family or a landlord; low effort.

**Independent Test**: Download the summary for KESC_0008 and check it fits one page and contains no
personal identifiers.

**Acceptance Scenarios**:

1. **Given** a decoded bill, **When** the user downloads the summary, **Then** a single-page document
   with the key figures, line items, chart and alerts is produced.
2. **Given** the summary, **Then** it contains no names, addresses or account/reference numbers.

---

### User Story 8 - Answers in Urdu (Priority: P3)

A user chooses Urdu as the answer language and receives chat answers in Urdu, with the same numbers
and rules as English answers.

**Why this priority**: Accessibility for Urdu-first readers; complements Story 1.

**Independent Test**: Ask "How much of my bill is taxes?" in Urdu mode on KESC_0008 and check the
numbers match the English answer.

**Acceptance Scenarios**:

1. **Given** Urdu is selected, **When** a question is answered, **Then** the answer is in Urdu and its
   numbers equal those in the English answer.
2. **Given** a batch run, **Then** answers in the CSV files are always in English (challenge rule).

---

### User Story 9 - Guided phone capture (Priority: P4)

On a phone, a user photographs the bill in the app, crops it to the bill's edges, and is warned if
the photo is too blurry before it is sent.

**Why this priority**: Fewer unreadable uploads on mobile; largest UI effort.

**Independent Test**: On a 390px-wide phone screen, take or choose a photo, crop it, and get a
blur warning for a deliberately blurred image.

**Acceptance Scenarios**:

1. **Given** a phone, **When** the user chooses "Take photo", **Then** the camera opens directly.
2. **Given** a captured photo, **When** the user adjusts the crop, **Then** only the cropped area is
   uploaded.
3. **Given** a blurry photo, **When** checked, **Then** the user is asked to retake it before upload.

---

### User Story 10 - Use the app from a public link (Priority: P4)

Anyone with the link can open the app on the internet and decode a bill, without the owner's AI
budget being abused.

**Why this priority**: Challenge stretch goal; useful for the demo and reviewers; carries cost risk.

**Independent Test**: Open the public URL, decode a training bill, and confirm limits stop excessive
use.

**Acceptance Scenarios**:

1. **Given** the public URL, **When** a visitor decodes a bill, **Then** the full flow works as
   locally.
2. **Given** the daily upload limit is reached, **When** another upload is attempted, **Then** a clear
   message says the demo limit is reached.
3. **Given** no access code is provided (if one is configured), **When** a visitor uploads,
   **Then** the app runs in demo mode with sample bills only and spends no AI budget.
4. **Given** a bill takes longer to read than the host allows for one request, **When** uploaded,
   **Then** the user still receives the result with visible progress.

---

### Edge Cases

Explanations and language:

- Line types with no dictionary entry; labels in Urdu only; missing reference month for FPA/FCA.
- Urdu text mixed with numbers and "PKR" (direction and digit rendering).

Comparison:

- Same bill twice; different providers; one bill net-metered and the other not; credit (negative)
  amounts; missing fields on one side; percentage change from zero.

Planning tools:

- Due date passed or missing; credit bill with nothing payable; slider at 0 or far above any past
  month; bill without itemised charges; net-metered bill.

Alerts:

- Short or gappy history; negative units (net metering); partial payments vs overpayments that cover
  earlier months; no payment history printed (no alert, no guess).

History and duplicates:

- Same month re-photographed at another angle; two different accounts with identical figures
  (rare false duplicate — warn, never block); deleting while a bill is open; storage unavailable or
  corrupt (fall back to session-only with a notice); history turned off.

Solar view:

- Net metering detected only from negative history units (no import/export rows); credit used up.

Export:

- Long charge lists that would spill onto a second page; dark mode printing.

Phone capture:

- Camera permission denied; very large photos; crop outside the image; low light.

Public deployment:

- Abuse/flooding; AI key exhaustion; host request time limits shorter than a bill reading; cold
  starts; multiple simultaneous visitors.

## Requirements _(mandatory)_

### Functional Requirements

Line-item explanations (US1):

- **FR-001**: The app MUST show a one-sentence explanation for every charge and tax line of a
  decoded bill.
- **FR-002**: Explanations MUST use only information printed on the bill (type, label, amount,
  reference month) and a fixed glossary; they MUST NOT invent tariff rates or rules.
- **FR-003**: Users MUST be able to switch explanations between English and Urdu; Urdu MUST render
  right-to-left with amounts unchanged.

Comparison (US2):

- **FR-004**: Users MUST be able to decode a second bill and view both side by side with absolute
  and percentage differences for units, each charge type, total taxes, current bill and payable
  amounts.
- **FR-005**: Missing values MUST be shown as "Not shown on bill" and excluded from differences;
  percentage change from zero MUST be shown as not applicable.
- **FR-006**: The app MUST tell the user when both selections are the same bill and note when
  providers differ.

Reminder and estimate (US3):

- **FR-007**: Users MUST be able to download a standard calendar file for the due date containing
  the payable amounts and no personal identifiers.
- **FR-008**: Users MUST be able to choose a number of units and see an estimated bill computed from
  the bill's own charges and tax ratio, labelled as an estimate, updating immediately.
- **FR-009**: The estimate for this month's units MUST equal the printed current bill within PKR 1.

Alerts (US4):

- **FR-010**: The summary MUST show alerts for: units ≥ 30% above the previous-months average (with
  at least 6 months of history), and months with zero or partial payment. It MUST also show an
  informational alert when the fuel adjustment (FPA/FCA) is at least 10% of the current bill.
- **FR-011**: Every number in an alert MUST come from the bill or the existing deterministic
  calculations.

History and duplicates (US5):

- **FR-012**: The app MUST save decoded bills (non-identifying details and a small thumbnail, never
  the original image) and list them in "My bills" across restarts.
- **FR-013**: Reopening a saved bill MUST NOT trigger a new AI reading.
- **FR-014**: The app MUST detect an exact re-upload of the same image and offer to open the saved
  bill.
- **FR-015**: The app MUST warn (not block) when a new image matches a saved bill's provider, bill
  month, tariff, units and payable amount.
- **FR-016**: Users MUST be able to delete a saved bill and turn history off; deleted bills MUST
  leave no stored data.
- **FR-017**: Question-answer conversations MUST be removed when their bill is deleted or its session
  ends.

Solar view (US6):

- **FR-018**: For net-metered bills the app MUST show printed import, export and net units and the
  credit balance; months of credit MUST be labelled an estimate with its method.

Summary export (US7):

- **FR-019**: Users MUST be able to download or print a one-page summary with key figures, line
  items, the history chart and alerts, free of personal identifiers.

Urdu answers (US8):

- **FR-020**: Users MUST be able to choose Urdu answers in the app; numbers MUST match the English
  calculation and pass the same grounding checks.
- **FR-021**: Batch CSV answers MUST remain in English.

Phone capture (US9):

- **FR-022**: On phones the app MUST offer direct camera capture, cropping before upload, and a blur
  warning with a retake option.

Public deployment (US10):

- **FR-023**: The app MUST be deployable to a public URL, with the link in the README.
- **FR-024**: A public deployment MUST enforce a configurable daily upload limit and MAY require an
  access code; without access the app MUST work in demo mode at no AI cost.
- **FR-025**: Bill reading on a public deployment MUST complete even when it exceeds a single
  request's time limit, with visible progress.

General:

- **FR-026**: All new features MUST keep personal identifiers out of every view, file and export.
- **FR-027**: All new features MUST work at a 390px phone width and meet WCAG AA contrast.

### Key Entities

- **Line Explanation**: Plain-language meaning of one charge or tax line, in English and Urdu,
  derived from the line type, printed label and reference month.
- **Bill Comparison**: Two decoded bills and the per-item differences (absolute, percentage, not
  applicable).
- **Due Reminder**: Due date, payable within/after amounts, provider, bill month.
- **Usage Estimate**: Chosen units, estimated bill, method notes.
- **Alert**: Kind (usage spike, payment gap, fuel adjustment), message, numbers used.
- **Saved Bill**: Image fingerprint, facts fingerprint, extracted details, thumbnail, saved date.
- **Solar Summary**: Import, export, net units, credit balance, estimated months of credit.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100% of charge and tax lines on the 5 training bills show an explanation in both
  English and Urdu, with zero invented facts.
- **SC-002**: 100% of comparison differences on 3 bill pairs match manual calculations.
- **SC-003**: The estimate for this month's units equals the printed current bill within PKR 1 on
  all training bills with itemised charges.
- **SC-004**: Alerts on the 5 training bills include every unpaid/partial month in their history and
  produce zero alerts that the bill data does not support.
- **SC-005**: A saved bill reopens in under 2 seconds, and 100% of exact re-uploads are detected.
- **SC-006**: Zero personal identifiers appear in calendar files, summaries, saved bills or Urdu
  answers across the training bills.
- **SC-007**: Urdu answers to the 12 test question types contain the same numbers as English
  answers in 100% of cases.
- **SC-008**: On the public deployment, a training bill can be decoded end to end and uploads beyond
  the daily limit are refused with a clear message.
- **SC-009**: All new screens pass automated accessibility checks (no serious issues) at desktop and
  390px widths.

## Assumptions

- Builds on feature 001 as delivered; extraction and answer quality are out of scope here.
- The submission deadline (2026-12-06 23:59 PKT) comes first: see "Prerequisites — Phase 0" above.
- Delivery order follows priority (P1 → P4); each story ships independently.
- The glossary of line-item meanings is written once and reviewed; it describes what a line is,
  not tariff rates.
- History is stored only on the machine running the app; no accounts or cloud sync.
- Urdu UI translation is limited to explanations and answers; the rest of the interface stays
  English for now.
- Public deployment uses a free or low-cost hosting tier; the owner's AI key is protected by limits
  and an optional access code.
- Comparing more than two bills and trends across many saved bills are future work.
