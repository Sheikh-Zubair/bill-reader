# AI prompts (LLM trajectory)

Every prompt the solution sends to a model lives in this folder and is used verbatim at runtime.

| File                             | Used by           | Purpose                                                                                                                                                                                                                 |
| -------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`extraction.ts`](extraction.ts) | `LlmVisionReader` | System prompt for bill transcription (as-printed values + evidence, null-on-doubt, no identifiers), per-provider layout guides (KE, LESCO, IESCO), and the targeted re-read prompt sent when a consistency check fails. |
| [`brain.ts`](brain.ts)           | `BrainService`    | System prompt for the question-answering agent (answer rules, tool guidance) with the bill facts appended as JSON, and the correction message sent when an answer contains ungrounded numbers.                          |

Structured-output schemas sent with the extraction prompts: [`../../extraction/transcription.schema.ts`](../../extraction/transcription.schema.ts).
Tool definitions given to the agent: [`../../brain/tools.ts`](../../brain/tools.ts).

Coding-agent prompts and the development trajectory (Spec Kit specification, plan, tasks and analysis) are in
[`specs/001-utility-bill-decoder/`](../../../../../../specs/001-utility-bill-decoder/).
