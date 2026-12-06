# Data Model: Stretch Goals and Value-Add Features

All amounts are PKR numbers; credits are negative. All entities are derived from `BillFacts`
(`libs/contracts/src/bill-facts.ts`), which is already free of personal identifiers. Nothing below
adds identifier fields.

## LineExplanation (US1, client-side)

| Field | Type | Rule |
| --- | --- | --- |
| kind | `'charge' \| 'tax'` | from the line's list |
| type | `ChargeType \| TaxType` | from the line |
| label | string \| null | printed label from `BillFacts.lineLabels` (see below), else humanised type |
| en | string | one sentence, glossary template filled with printed values only |
| ur | string | same meaning in Urdu |

Validation: every charge and tax line produces exactly one explanation (SC-001). Templates may only
reference `{amount}`, `{month}` (FPA reference month), `{label}`.

### Contract change: `BillFacts.lineLabels`

`Level1` charge/tax lines only carry `type` and `amount` (challenge schema, unchanged). The printed
labels the model already transcribes are currently dropped in `toFacts`. Add to `billFactsSchema`:

```text
lineLabels: { charges: (string | null)[], taxes: (string | null)[] }   // same order and length as level1 lists
```

Labels pass through `redactPii` and are capped at 80 characters. Never written to `level1.csv`.
Facts without `lineLabels` (older cache entries, restored bills) default to all-null.

## BillComparison (US2, `libs/analysis/compare.ts`)

```text
compareBills(a: BillFacts, b: BillFacts) → {
  sameBill: boolean                      // a.imageSha256 === b.imageSha256
  providersDiffer: boolean
  netMeteringDiffers: boolean
  rows: ComparisonRow[]
}
ComparisonRow = {
  key: 'units' | `charge:${ChargeType}` | 'total_taxes' | 'current_bill' | 'payable_within' | 'payable_after'
  a: number | null, b: number | null
  diff: number | null                    // b − a, null if either missing
  pct: number | null                     // (b − a)/|a| × 100, null if either missing or a === 0
}
```

Charge rows sum lines of the same type per bill; a type present on only one bill has `null` on the
other side.

## DueReminder (US3, client-side → .ics)

| Field | Source | Rule |
| --- | --- | --- |
| dueDate | `level1.due_date` | required; reminder hidden if null |
| payableWithin / payableAfter | `level1.payable_*` | omitted from text if null |
| provider, billMonth | `level1` | for the title |
| uid | first 16 hex of `imageSha256` | stable per bill |
| state | derived | `upcoming` (due ≥ today), `overdue` (due < today), `nothing_to_pay` (payable ≤ 0) |

## UsageEstimate (US3, `libs/analysis/bill.ts`)

```text
estimateBillForUnits(facts, { units }) → Result<{
  units, estimate, fixedPart, variablePart, perUnitRate, calibratedTo: 'current_bill'
}>
```

Slider range `0 … max(3 × highest history units, 2 × units_consumed)`, step 1. Invariant:
`estimate(units_consumed) === current_bill` (± 0.01 rounding). `missing` when units ≤ 0, charges ≤ 0
or current bill is null.

## Alert (US4, `libs/analysis/alerts.ts`)

```text
billAlerts(facts) → Alert[]
Alert = {
  kind: 'usage_spike' | 'payment_gap' | 'fuel_adjustment'
  severity: 'warning' | 'info'
  numbers: Record<string, number | string>   // every value shown in the message
  months?: string[]                          // YYYY-MM for payment gaps
}
```

Message text is rendered by the UI from `kind` + `numbers` (so numbers always come from code,
FR-011). Rules in research R5.

## SavedBill (US5, IndexedDB `bill-reader` / store `bills`)

| Field | Type | Rule |
| --- | --- | --- |
| imageSha256 | string (64 hex) | primary key |
| factsFingerprint | string \| null | indexed; see research R6 |
| facts | `BillFacts` | as returned by the server (already PII-scrubbed) |
| thumbnail | Blob (JPEG ≤ 160 px wide, blurred) | never the original image |
| savedAt | ISO datetime | set on save |
| schemaVersion | 1 | for future migrations |

State: `absent → saved → deleted (removed)`. Turning history off stops writes; existing entries stay
until the user deletes them (the toggle offers "Delete all").

## SolarSummary (US6, `libs/analysis/solar.ts`)

```text
solarSummary(facts) → null | {
  importUnits: number | null, exportUnits: number | null, netUnits: number | null
  creditBalance: number | null           // negative payable or arrears printed as CR
  monthsOfCredit: number | null          // |credit| / mean billed of positive history months; estimate
  source: 'meters' | 'history'           // where net metering was detected
  method: string                         // shown with the estimate
}
```

Returns `null` for standard bills (no netMetering indicator, no import/export/net meter rows, no
negative history units).

## PublicLimits (US10, server memory)

| Field | Type | Rule |
| --- | --- | --- |
| day | `YYYY-MM-DD` (UTC) | resets counter when it changes |
| uploads | number | incremented per accepted real-AI upload |
| limit | number | `DAILY_UPLOAD_LIMIT`, 0 = unlimited |

## UploadJob (US10, server memory, TTL 10 min)

| Field | Type |
| --- | --- |
| id | UUID |
| status | `queued → reading → checking → done \| failed` |
| result | `BillSessionResponse` when done |
| error | `{ code, message }` when failed |
| createdAt | number (ms) |
