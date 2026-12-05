import { useEffect, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  batchBillSchema,
  batchRunSchema,
  type BatchBill,
  type BatchRun,
  type BatchRunRequest,
} from '@bill-reader/contracts';
import { CheckIcon, DownloadIcon } from '../../components/icons';
import { Badge, Button, Card } from '../../components/ui';
import { api } from '../../lib/api';
import { friendlyError } from '../../lib/error-messages';

const STATUS_TONE = {
  pending: 'neutral',
  extracting: 'info',
  answering: 'info',
  done: 'good',
  cached: 'good',
  failed: 'bad',
} as const;

function useBatchEvents(runId: string | null) {
  const [run, setRun] = useState<BatchRun | null>(null);
  useEffect(() => {
    if (!runId) return;
    const source = new EventSource(api.batchEventsUrl(runId));
    const replace = (e: MessageEvent) => {
      const parsed = batchRunSchema.safeParse(JSON.parse(e.data));
      if (parsed.success) setRun(parsed.data);
    };
    source.addEventListener('snapshot', replace);
    source.addEventListener('completed', (e) => {
      replace(e as MessageEvent);
      source.close();
    });
    source.addEventListener('failed', () => {
      source.close();
      void api.getBatch(runId).then(setRun);
    });
    source.addEventListener('progress', (e) => {
      const bill = batchBillSchema.safeParse(
        JSON.parse((e as MessageEvent).data),
      );
      if (!bill.success) return;
      setRun((prev) =>
        prev
          ? {
              ...prev,
              bills: prev.bills.map((b) =>
                b.billId === bill.data.billId ? bill.data : b,
              ),
            }
          : prev,
      );
    });
    source.onerror = () => {
      // The server closes the stream when the run ends; fetch the final state once.
      source.close();
      void api
        .getBatch(runId)
        .then(setRun)
        .catch(() => undefined);
    };
    return () => source.close();
  }, [runId]);
  return run;
}

function Field({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label htmlFor={id} className="grid gap-1 text-sm">
      <span className="font-medium">{label}</span>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        className="h-10 rounded-md border border-line bg-canvas px-3 font-mono text-sm outline-none focus:border-accent"
      />
    </label>
  );
}

function BillRow({ bill, questions }: { bill: BatchBill; questions: number }) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-line/60 py-2.5 text-sm">
      <span className="font-mono">{bill.billId}</span>
      <span className="flex items-center gap-3">
        {bill.status !== 'pending' && bill.status !== 'extracting' && (
          <span className="tabular text-muted">
            {bill.answered}/{questions} answers
          </span>
        )}
        <Badge tone={STATUS_TONE[bill.status]}>
          {bill.error && bill.status === 'failed'
            ? `failed · ${bill.error}`
            : bill.status}
        </Badge>
      </span>
    </li>
  );
}

export function BatchPage() {
  const [billsDir, setBillsDir] = useState('docs/test/bills');
  const [templatesDir, setTemplatesDir] = useState('docs/test/csv');
  const [outDir, setOutDir] = useState('output');
  const [fresh, setFresh] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const run = useBatchEvents(runId);
  const start = useMutation({
    mutationFn: (body: BatchRunRequest) => api.startBatch(body),
    onSuccess: (r) => setRunId(r.runId),
  });

  const running =
    !!runId && (!run || run.status === 'running' || run.status === 'queued');
  const total = run ? run.bills.length * Math.max(1, run.questionsPerBill) : 0;
  const answered = run ? run.bills.reduce((s, b) => s + b.answered, 0) : 0;
  const pct = total ? Math.round((answered / total) * 100) : 0;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setRunId(null);
    start.mutate({ billsDir, templatesDir, outDir, fresh });
  };

  const error = start.isError ? friendlyError(start.error) : null;
  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <div className="animate-rise">
        <h1 className="font-serif text-4xl tracking-tight">Batch results</h1>
        <p className="mt-2 max-w-2xl text-muted">
          Run the same reader and question engine on a folder of bills to
          produce <code>level1.csv</code> and <code>level2.csv</code> from the
          challenge templates. Folders are relative to the project root.
        </p>
      </div>
      <Card className="p-5">
        <form onSubmit={onSubmit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              id="bills"
              label="Bills folder"
              value={billsDir}
              onChange={setBillsDir}
            />
            <Field
              id="templates"
              label="Templates folder"
              value={templatesDir}
              onChange={setTemplatesDir}
            />
            <Field
              id="out"
              label="Output folder"
              value={outDir}
              onChange={setOutDir}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={fresh}
                onChange={(e) => setFresh(e.target.checked)}
                className="size-4 accent-[var(--color-accent)]"
              />
              Ignore cached results (re-read every bill)
            </label>
            <Button type="submit" disabled={start.isPending || running}>
              {running ? 'Running…' : 'Generate CSV files'}
            </Button>
          </div>
          {error && (
            <div
              role="alert"
              className="rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad"
            >
              <p className="font-medium">{error.title}</p>
              {error.action && <p>{error.action}</p>}
            </div>
          )}
        </form>
      </Card>

      {run && (
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl">
              {run.status === 'completed'
                ? 'Finished'
                : run.status === 'failed'
                  ? 'Run failed'
                  : 'In progress'}
            </h2>
            <span className="tabular text-sm text-muted" aria-live="polite">
              {answered}/{total} answers · {pct}%
            </span>
          </div>
          <div
            className="mb-4 h-1.5 overflow-hidden rounded-full bg-sunken"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Batch progress"
          >
            <div
              className="h-full bg-accent transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          {run.error && (
            <p role="alert" className="mb-3 text-sm text-bad">
              {run.error.message}
            </p>
          )}
          <ul aria-label="Bills">
            {run.bills.map((b) => (
              <BillRow
                key={b.billId}
                bill={b}
                questions={run.questionsPerBill}
              />
            ))}
          </ul>
          {run.status === 'completed' && run.outputs && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="mr-2 flex items-center gap-1 text-sm text-good">
                <CheckIcon /> Saved to {outDir}
              </span>
              {(['level1.csv', 'level2.csv'] as const).map((name) => (
                <a
                  key={name}
                  href={api.batchFileUrl(run.id, name)}
                  download={name}
                  className="inline-flex h-9 items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm hover:bg-sunken"
                >
                  <DownloadIcon /> {name}
                </a>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
