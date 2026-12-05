# Contract: Batch Generation CLI

Run from `source/`:

```bash
npx nx run backend:generate -- \
  --bills ../docs/test/bills \
  --templates ../docs/test/csv \
  --out ../output \
  [--fresh] [--concurrency 3]
```

| Option          | Default                     | Meaning                                                   |
| --------------- | --------------------------- | --------------------------------------------------------- |
| `--bills`       | `../docs/test/bills`        | Folder of `<bill_id>.png\|.jpg` images                    |
| `--templates`   | `../docs/test/csv`          | Folder containing `level1.csv` and `level2.csv` templates |
| `--out`         | `../output`                 | Output folder (created if missing)                        |
| `--fresh`       | off                         | Ignore `.cache/` and recompute everything                 |
| `--concurrency` | `MODEL_MAX_CONCURRENCY` env | Bills processed in parallel                               |

Behaviour:

- Rows, row order, `bill_id`, `question_id`, `question` and column names are copied from the
  templates unchanged; only `json` / `answer` are filled.
- A template `bill_id` with no matching image → failure row (all-null JSON; answers state the
  bill image was not found). Images not in the template are ignored with a warning.
- Output: UTF-8, CSV-library quoting, Level 1 JSON on one line. Files are written atomically
  (temp file + rename) so an interrupted run never leaves a half-written CSV.
- stdout: one line per bill status; final summary `bills ok/failed, answers ok/failed, files`.
- Exit codes: `0` all bills ok · `1` completed with per-bill failures · `2` fatal (missing
  template, AI not configured, unwritable output).
- Never prints personal identifiers or API keys.
