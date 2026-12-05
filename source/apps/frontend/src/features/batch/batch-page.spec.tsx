import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import type { BatchRun } from '@bill-reader/contracts';
import { api, ApiError } from '../../lib/api';
import { BatchPage } from './batch-page';

class FakeEventSource {
  static last: FakeEventSource;
  listeners = new Map<string, ((e: MessageEvent) => void)[]>();
  onerror: (() => void) | null = null;
  closed = false;
  constructor(readonly url: string) {
    FakeEventSource.last = this;
  }
  addEventListener(type: string, fn: (e: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  emit(type: string, data: unknown) {
    act(() =>
      this.listeners
        .get(type)
        ?.forEach((fn) =>
          fn(new MessageEvent(type, { data: JSON.stringify(data) })),
        ),
    );
  }
  close() {
    this.closed = true;
  }
}

const run = (patch: Partial<BatchRun> = {}): BatchRun => ({
  id: 'r1',
  status: 'running',
  startedAt: '2026-12-05T00:00:00Z',
  finishedAt: null,
  bills: [
    { billId: 'KESC_0002', status: 'pending', answered: 0, error: null },
    { billId: 'LESCO_0001', status: 'pending', answered: 0, error: null },
  ],
  questionsPerBill: 12,
  outputs: null,
  error: null,
  ...patch,
});

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <BatchPage />
    </QueryClientProvider>,
  );
}

describe('BatchPage', () => {
  beforeEach(() => {
    vi.stubGlobal('EventSource', FakeEventSource);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('starts a run with the default folders and streams progress to completion', async () => {
    const start = vi
      .spyOn(api, 'startBatch')
      .mockResolvedValue({ runId: 'r1' });
    renderPage();
    await userEvent.click(
      screen.getByRole('button', { name: 'Generate CSV files' }),
    );
    expect(start).toHaveBeenCalledWith({
      billsDir: 'docs/test/bills',
      templatesDir: 'docs/test/csv',
      outDir: 'output',
      fresh: false,
    });
    await screen.findByRole('button', { name: 'Running…' });
    const es = FakeEventSource.last;
    expect(es.url).toBe('/api/batch-runs/r1/events');

    es.emit('snapshot', run());
    es.emit('progress', {
      billId: 'KESC_0002',
      status: 'answering',
      answered: 6,
      error: null,
    });
    expect(screen.getByText('6/24 answers · 25%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '25',
    );

    es.emit(
      'completed',
      run({
        status: 'completed',
        bills: [
          { billId: 'KESC_0002', status: 'done', answered: 12, error: null },
          {
            billId: 'LESCO_0001',
            status: 'failed',
            answered: 12,
            error: 'NOT_A_BILL',
          },
        ],
        outputs: { level1Csv: 'x', level2Csv: 'y' },
      }),
    );
    expect(screen.getByText('Finished')).toBeInTheDocument();
    expect(screen.getByText('failed · NOT_A_BILL')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /level1.csv/ })).toHaveAttribute(
      'href',
      '/api/batch-runs/r1/files/level1.csv',
    );
    expect(es.closed).toBe(true);
  });

  it('shows a busy error with guidance', async () => {
    vi.spyOn(api, 'startBatch').mockRejectedValue(
      new ApiError('BATCH_BUSY', 'A batch run is already in progress.', 409),
    );
    renderPage();
    await userEvent.click(
      screen.getByRole('button', { name: 'Generate CSV files' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A batch run is already in progress.Wait for the current run to finish.',
    );
  });

  it('requires folder fields', async () => {
    const start = vi.spyOn(api, 'startBatch');
    renderPage();
    await userEvent.clear(screen.getByLabelText('Bills folder'));
    await userEvent.click(
      screen.getByRole('button', { name: 'Generate CSV files' }),
    );
    expect(start).not.toHaveBeenCalled();
  });
});
