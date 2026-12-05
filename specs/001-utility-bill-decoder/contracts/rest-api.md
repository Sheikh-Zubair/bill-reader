# Contract: REST API

Base path `/api`. JSON unless noted. Every response body is parsed with the matching zod schema
from `libs/contracts` on the frontend. Errors always use:

```json
{
  "error": {
    "code": "AI_TIMEOUT",
    "message": "The model took too long. Please try again."
  }
}
```

Codes and statuses: [data-model.md §9](../data-model.md#9-error-codes). Messages never contain
stack traces, keys, file-system paths outside `BATCH_ROOT`, or bill identifiers.

## GET /api/health

`200 { "status": "ok", "aiConfigured": true, "provider": "anthropic", "extractionModel": "…", "answerModel": "…" }`

## POST /api/bills

Upload and extract one bill. `multipart/form-data`, field `file` (PNG/JPEG, ≤ 10 MB).
Throttled (default 10/min/IP).

- `201` → `{ "sessionId": "uuid", "imageSha256": "hex", "facts": BillFacts }`
  (`facts.level1` is the official Level 1 object; `facts.validation.flaggedFields` drive UI
  badges; evidence is not included)
- `413 FILE_TOO_LARGE`, `415 INVALID_FILE_TYPE`, `422 UNREADABLE_IMAGE | NOT_A_BILL`,
  `429`, `502`, `503 AI_NOT_CONFIGURED`, `504 AI_TIMEOUT`

## GET /api/bills/:sessionId

`200 { "sessionId", "imageSha256", "facts" }` · `404 SESSION_NOT_FOUND`

## POST /api/bills/:sessionId/questions

Body `{ "question": string }` (trimmed, 1–500 chars). Throttled (default 30/min/IP).
Follow-ups share the session's agent thread.

- `200` → `{ "answer": string, "grounded": boolean, "isEstimate": boolean, "usedTools": string[] }`
- `400 VALIDATION_FAILED`, `404 SESSION_NOT_FOUND`, `429`, `502`, `503`, `504`

## DELETE /api/bills/:sessionId

Discard session data now. `204` (idempotent).

## POST /api/batch-runs

Body `{ "billsDir": "docs/test/bills", "templatesDir": "docs/test/csv", "outDir": "output", "fresh": false }`
— paths relative to `BATCH_ROOT` (default: repository root). Only one run at a time.

- `202` → `{ "runId": "uuid" }`
- `400 INVALID_PATH | VALIDATION_FAILED`, `409 BATCH_BUSY`, `503 AI_NOT_CONFIGURED`

## GET /api/batch-runs/:runId

`200 BatchRun` ([data-model.md §8](../data-model.md#8-batch-run)) · `404`

## GET /api/batch-runs/:runId/events

`text/event-stream`. Events:

- `progress` → `{ billId, status, answered }`
- `completed` → `BatchRun`
- `failed` → `{ error: { code, message } }`

Stream closes after `completed`/`failed`. Reconnecting clients receive the current state first.

## GET /api/batch-runs/:runId/files/:name

`name ∈ { level1.csv, level2.csv }` → `text/csv; charset=utf-8` attachment. `404` until written.
