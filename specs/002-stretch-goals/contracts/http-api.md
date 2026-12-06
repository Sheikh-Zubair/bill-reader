# HTTP API changes (feature 002)

All under the `/api` prefix. Schemas live in `libs/contracts/src/api.ts`; errors use the existing
`{ error: { code, message } }` shape and `ERROR_CODES`.

## Changed: `POST /bills/:id/questions`

```ts
questionRequestSchema = z.object({
  question: z.string().trim().min(1).max(500),          // unchanged
  language: z.enum(['en', 'ur']).default('en'),          // NEW (US8)
});
```

Response unchanged (`answerSchema`). With `language: 'ur'` the `answer` is Urdu with Western digits.
The batch runner never sends `language`.

## New: `POST /bills/restore` (US5)

Re-opens a saved bill for questions without an AI reading.

- Body (JSON, limit 256 KB): `restoreRequestSchema = z.object({ facts: billFactsSchema })`
- 201 → `billSessionResponseSchema` (new `sessionId`; `facts.billId` replaced by the new id)
- 400 `VALIDATION_FAILED` when facts do not match the schema
- 429 when throttled (same limit as uploads)
- Server re-runs the PII scrub on free-text fields before storing the session.

## New: `POST /bills/jobs` (US10)

Same multipart body as `POST /bills` (`file`, optional `fileName`).

- 202 → `uploadJobCreatedSchema = z.object({ jobId: z.string().uuid() })`
- Same validation errors as `POST /bills` (type, size) are returned immediately.
- 403 `DEMO_ONLY` when an access code is configured, none/invalid is given, and the image is not a
  bundled sample.
- 429 `DAILY_LIMIT_REACHED` when the daily upload limit is reached (message: "The demo has reached
  today's limit. Try again tomorrow or run it locally.").

## New: `GET /bills/jobs/:jobId` (US10)

- 200 → `uploadJobSchema`:

```ts
z.object({
  jobId: z.string().uuid(),
  status: z.enum(['queued', 'reading', 'checking', 'done', 'failed']),
  result: billSessionResponseSchema.optional(),     // when done
  error: z.object({ code: z.enum(ERROR_CODES), message: z.string() }).optional(), // when failed
})
```

- 404 `NOT_FOUND` when unknown or expired (10 min).

## Changed: `GET /health`

Adds `publicMode: { accessCodeRequired: boolean, dailyLimit: number, uploadsLeftToday: number | null }`
so the UI can show demo-mode messaging. No secrets are returned.

## Request headers

- `X-Access-Code` (optional): checked on `POST /bills`, `POST /bills/jobs` and `POST /bills/restore`
  when `ACCESS_CODE` is set. Wrong codes are throttled at 5/min per IP.

## New environment variables (`.env.example`)

| Variable | Default | Meaning |
| --- | --- | --- |
| `ACCESS_CODE` | (unset) | When set, real AI uploads require this code; otherwise demo mode |
| `DAILY_UPLOAD_LIMIT` | `0` | Real-AI uploads allowed per UTC day; 0 = unlimited |
| `SERVE_FRONTEND` | `false` | Serve the built SPA from the backend (single container) |
