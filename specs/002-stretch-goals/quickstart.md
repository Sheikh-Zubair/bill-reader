# Quickstart: validating feature 002

Prerequisites: feature 001 setup (see the repository README). From `source/`:

```bash
npm ci
npx nx run-many -t lint typecheck test            # includes libs/analysis unit tests
npx playwright install chromium                   # once
npx nx run-many -t e2e                            # API + browser e2e (fake-AI mode)
```

Manual runs use the app (`npx nx run-many -t serve -p backend frontend`, then <http://localhost:4200>).
Use `AI_MODE=fake` for the training bills when no API key is available.

| # | Story | Steps | Expected |
| --- | --- | --- | --- |
| V0 | Foundation | Run all 001 tests after moving `analysis` to `libs/analysis` | Same pass count as before; eval unchanged except estimate numbers |
| V1 | US1 | Decode KESC_0008 → Charges & taxes → switch to Urdu | 6 charge + 3 tax lines each explained; FCA line names its month; Urdu right-to-left, amounts identical |
| V2 | US2 | Decode KESC_0008, then "Compare" with KESC_0004; then compare KESC_0008 with itself; then with LESCO_0005 | Differences match manual calculation; self-compare says "same bill"; cross-provider note shown; missing values show "Not shown on bill" |
| V3 | US3 reminder | On KESC_0008 click "Add to calendar"; open the file in a calendar app | All-day event on the due date with both payable amounts, alarm 1 day before; no identifiers; for a past due date an "Overdue" note replaces the button |
| V4 | US3 estimate | Move the slider to this month's units on each training bill | Shows exactly the printed current bill, labelled "Estimate"; LESCO_0005 shows the net-metering note |
| V5 | US4 | Decode IESCO_0004 and KESC_0008 | IESCO_0004 alerts the unpaid July 2026; KESC_0008 shows no false alarms |
| V6 | US5 | Decode a bill → restart backend and frontend → open "My bills" → reopen it → ask a question; upload the same file again; delete it; turn history off and decode another | Reopens < 2 s with no AI call and answers work; re-upload offers "Open saved bill" before any AI call; deleted bill gone; nothing saved while off |
| V7 | US6 | Decode LESCO_0005 and KESC_0008 | Solar panel with import/export/net units and credit for LESCO_0005 (estimate labelled); none for KESC_0008 |
| V8 | US7 | "Download summary" on KESC_0008 → Save as PDF; repeat in dark mode | One A4 page with figures, lines, chart, alerts; light colours; no identifiers |
| V9 | US8 | Urdu answers on; ask "How much of my bill is taxes?" on KESC_0008; run `npx nx run backend:eval -- --answers --lang ur` | Urdu answer with the same numbers as English; eval reports 100% number match; batch CSVs still English |
| V10 | US9 | Browser devtools, 390 px phone emulation: "Take photo" → choose a training bill → crop → upload; then choose a blurred copy | Crop applied (only cropped area uploaded); blurred copy prompts a retake (can override) |
| V11 | US10 local container | `docker build -t bill-reader .` then `docker run -p 3000:3000 --env-file <your env file> -e DAILY_UPLOAD_LIMIT=1 -e ACCESS_CODE=demo bill-reader`; open <http://localhost:3000> | App served from one container; without the code only sample bills decode; with the code one upload works, the second shows the daily-limit message |
| V12 | US10 public | Deploy to Render (Docker), open the public URL, decode a sample bill, add the URL to the README | Full flow works; slow readings show progress and complete via the job API |

Automated checks per story (must exist before a story is done): unit tests for each `libs/analysis`
function and the glossary, `.ics` builder, blur score, crop clamp, IndexedDB wrapper (fake
IndexedDB in tests); Playwright journeys V1–V10 with axe at desktop and 390 px (SC-009); API e2e for
restore, jobs, access code, daily limit and `language`.
