# Data Model: Utility Bill Decoder

All schemas live in `source/libs/contracts` as zod schemas; TypeScript types are inferred.
Money is PKR as `number` (2 dp max); `null` = not printed / covered / unreadable.

## 1. Level1 (official output — guide §5)

| Field                              | Type                                 | Rule                                                 |
| ---------------------------------- | ------------------------------------ | ---------------------------------------------------- |
| provider                           | `"KE" \| "LESCO" \| "IESCO" \| null` | `KESC_*` files → `KE`                                |
| tariff                             | `string \| null`                     | Exactly as printed (`A1-R`, `A-1a(01)`, `A-1b(03)T`) |
| sanctioned_load_kw                 | `number \| null`                     | Labels: Sanc Load, S.Load, San Load                  |
| bill_month                         | `YYYY-MM \| null`                    |                                                      |
| reading_date, issue_date, due_date | `YYYY-MM-DD \| null`                 |                                                      |
| previous_reading, current_reading  | `number \| null`                     | See §5 multi-meter rule                              |
| units_consumed                     | `number \| null`                     | Units billed this month as printed                   |
| charges                            | `ChargeLine[]`                       | Skip blank/0 lines; repeated types kept separately   |
| total_charges                      | `number \| null`                     | Printed subtotal only, never computed                |
| taxes                              | `TaxLine[]`                          | `[]` when only a combined amount is printed          |
| total_taxes                        | `number \| null`                     | Printed subtotal only                                |
| current_bill                       | `number \| null`                     |                                                      |
| arrears                            | `number \| null`                     | Printed sign kept; null if blank                     |
| payable_within_due_date            | `number \| null`                     | `CR` → negative                                      |
| payable_after_due_date             | `number \| null`                     | Highest of several late amounts                      |

- **ChargeLine** `{ type: energy|fixed|fpa|quarterly_adjustment|surcharge|meter_rent|subsidy|other, amount }`
- **TaxLine** `{ type: gst|electricity_duty|income_tax|municipal_tax|other_tax, amount }`
- Classification is by the **section** a line is printed in (guide §5.4). Subsidy amounts are
  negative.
- Serialisation: key order exactly as guide §5.1, one line, `JSON.stringify` without spaces.

## 2. Transcription (model output, internal)

What the vision model returns; never sent to clients as-is.

```text
Transcription {
  providerPrinted: string|null
  fields: { [level1Field]: { raw: string|null, evidence: string|null } }
  charges: [{ label, raw, section, suggestedType }]
  taxes:   [{ label, raw, section, suggestedType }]
  meters:  [{ kind: import|export|net|peak|offpeak|single|unknown, previous, current, units, multiplier }]  // multiplier: printed MF; mapper defaults to 1 when not printed
  history: [{ month, units, billed, paid, paidOn }]          // raw strings
  latePayment: [{ label, raw, untilDate }]
  fuelAdjustment: { raw, referenceMonth }                     // e.g. "FCA for Feb 2026"
  netMetering: { printedIndicator: string|null }
  printedSplit: { energyPct, taxPct } | null                  // e.g. KE "83.39% / 16.61%"
  notes: string[]                                             // e.g. "2 months billed"
}
```

Rule: a value with `raw` but no `evidence` is treated as `null`.

## 3. BillFacts (normalised, shared)

```text
BillFacts {
  billId: string              // session id (uuid) or batch bill_id
  imageSha256: string         // for cache; seed of deferred duplicate detection
  level1: Level1
  meters: MeterRow[]          // numbers; kind as above
  history: HistoryMonth[]     // sorted ascending by month, deduped
  latePayment: LatePaymentRow[] // { label, amount, untilDate|null }
  fuelAdjustment: { amount: number|null, referenceMonth: YYYY-MM|null }
  netMetering: { isNetMetered: boolean|null, indicators: string[] }
  printedSplit: { energyPct: number, taxPct: number } | null
  monthsBilled: number|null   // e.g. 2 when "No. of Month(s): 2"
  validation: ValidationReport
}
HistoryMonth { month: YYYY-MM, units: number|null, billed: number|null, paid: number|null, paidOn: YYYY-MM-DD|null }
MeterRow { kind: import|export|net|peak|offpeak|single|unknown, previous: number|null, current: number|null, units: number|null, multiplier: number (default 1, printed MF) }
LatePaymentRow { label: string, amount: number, untilDate: YYYY-MM-DD|null }
```

Net-metering `isNetMetered` is true when the bill prints an explicit indicator ("NET
METERING CONNECTION", import/export meter rows, negative history units); `null` if no signal
either way is visible (never assumed false from absence alone — the brain explains this).

## 4. ValidationReport

```text
ValidationReport {
  checks: [{ id, status: pass|fail|skipped, fields: string[], detail }]
  flaggedFields: string[]      // fields still failing after the targeted re-read
  rereadPerformed: boolean
}
```

| Check id           | Rule (tolerance ±1 PKR or ±0.5% for money, exact for units)                   | Skipped when                    |
| ------------------ | ----------------------------------------------------------------------------- | ------------------------------- |
| `readings_units`   | `(current - previous) × MeterRow.multiplier ≈ units` for the billed meter row | any null, multi-meter net bills |
| `charges_total`    | Σ charges ≈ total_charges                                                     | total null                      |
| `taxes_total`      | Σ taxes ≈ total_taxes                                                         | taxes `[]` or total null        |
| `current_bill`     | total_charges + total_taxes ≈ current_bill (provider-specific)                | inputs null                     |
| `payable_within`   | current_bill + arrears ≈ payable_within_due_date                              | inputs null                     |
| `late_ge_within`   | payable_after ≥ payable_within (credit bills: skipped)                        | null or negative                |
| `date_order`       | reading ≤ issue ≤ due                                                         | any null                        |
| `month_vs_reading` | bill_month within ±1 month of reading_date                                    | any null                        |
| `history_current`  | current month in history (if listed) has same units                           | not listed                      |

Failures never alter values; they trigger a re-read (research R-3) and, if persisting, a flag.

## 5. Extraction mapping rules (from guide + training bills)

- **Multi-meter / net-metered bills** (e.g. LESCO_0005 with three meter rows): Level 1
  `previous_reading`/`current_reading`/`units_consumed` use the row the bill uses for billing
  (labelled or matching the billed units); if not determinable → those fields `null`, all
  rows kept in `meters`.
- **Late payment**: `payable_after_due_date` = highest printed late payable; if the bill prints
  "NOT TO BE PAID" or only surcharge columns with 0 → as printed number if present, else null.
- **Combined taxes only** (e.g. LESCO "Taxes 3,358.23"): `taxes: []`, `total_taxes` = amount.
- **KE**: "Fuel Charge Adjustment"/"FCA" → `fpa`; "Uniform Quarterly Adjustment" →
  `quarterly_adjustment`; "Additional Surcharge (PHL)" → `surcharge`; "KE MUCT (KMC)" →
  `municipal_tax` (taxes section).
- **IESCO/LESCO**: "F.C Surcharge" → `surcharge`; "FPA"/"Fuel Price Adjustment" → `fpa`;
  "Q.T.A" → `quarterly_adjustment`; "ED" → `electricity_duty`; "TV Fee", "Extra/Further Tax"
  → `other_tax`; "Income Tax" → `income_tax`.
- **Excluded always**: names, addresses, CNIC, reference/consumer/account/contract/invoice/
  meter numbers, feeder/transformer codes.

## 6. Session (in-memory)

```text
BillSession { id: uuid, createdAt, expiresAt (2h), facts: BillFacts, threadId }
```

States: `created → extracted` (or `failed`); expired sessions return `404 SESSION_NOT_FOUND`.

## 7. Question / Answer

```text
QuestionRequest { question: string (1..500 chars, trimmed) }
Answer {
  answer: string                 // English, PII-guarded
  grounded: boolean              // number-grounding verifier result
  usedTools: string[]
  isEstimate: boolean
}
```

## 8. Batch run

```text
BatchRunRequest { billsDir: string, templatesDir: string, outDir?: string, fresh?: boolean }
                // all resolved under BATCH_ROOT; traversal → 400 INVALID_PATH
BatchRun { id, status: queued|running|completed|failed, startedAt, finishedAt|null,
           bills: [{ billId, status: pending|extracting|answering|done|failed|cached,
                     answered: number, error: ErrorCode|null }],
           outputs: { level1Csv: path, level2Csv: path } | null }
```

Transitions: `queued → running → completed` (even with per-bill failures) or `failed`
(template missing/unreadable, output not writable). Only one run at a time (`409 BATCH_BUSY`).

## 9. Error codes

| Code                | HTTP | User message intent                                                                                                                 |
| ------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `INVALID_FILE_TYPE` | 415  | Only PNG or JPEG bill images                                                                                                        |
| `FILE_TOO_LARGE`    | 413  | Max 10 MB                                                                                                                           |
| `UNREADABLE_IMAGE`  | 422  | Image could not be decoded / is too small                                                                                           |
| `NOT_A_BILL`        | 422  | Doesn't look like a KE/LESCO/IESCO bill; also used for other utilities (e.g. MEPCO): "Only KE, LESCO and IESCO bills are supported" |
| `AI_NOT_CONFIGURED` | 503  | API key/provider missing — see README                                                                                               |
| `AI_AUTH_FAILED`    | 502  | API key rejected                                                                                                                    |
| `AI_RATE_LIMITED`   | 429  | Try again shortly                                                                                                                   |
| `AI_TIMEOUT`        | 504  | Model took too long                                                                                                                 |
| `AI_BAD_OUTPUT`     | 502  | Model returned unusable output after retry                                                                                          |
| `SESSION_NOT_FOUND` | 404  | Bill expired — upload again                                                                                                         |
| `VALIDATION_FAILED` | 400  | Request body invalid                                                                                                                |
| `INVALID_PATH`      | 400  | Folder outside allowed root / missing                                                                                               |
| `BATCH_BUSY`        | 409  | A run is already in progress                                                                                                        |
| `INTERNAL`          | 500  | Generic, no internals                                                                                                               |
