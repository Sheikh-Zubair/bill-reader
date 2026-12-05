import { batchRunSchema, level1Schema } from '@bill-reader/contracts';
import { API, json } from './support/api';

const RUN = {
  billsDir: 'docs/train/bills',
  templatesDir: 'source/apps/backend-e2e/fixtures/train-csv',
  outDir: 'source/tmp/e2e-output',
  fresh: true,
};

const start = (body: unknown) =>
  fetch(`${API}/batch-runs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

async function readEvents(runId: string): Promise<string> {
  const res = await fetch(`${API}/batch-runs/${runId}/events`);
  expect(res.headers.get('content-type')).toMatch(/text\/event-stream/);
  return await res.text();
}

describe('/api/batch-runs', () => {
  it('runs a batch, streams progress and serves the CSV files', async () => {
    const [first, second] = await Promise.all([start(RUN), start(RUN)]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([202, 409]);
    const busy = statuses[1] === second.status ? second : first;
    expect((await json(busy)).error.code).toBe('BATCH_BUSY');
    const { runId } = await json(first.status === 202 ? first : second);

    const stream = await readEvents(runId);
    expect(stream).toMatch(/event: snapshot/);
    expect(stream).toMatch(/event: completed/);

    const run = batchRunSchema.parse(
      await json(await fetch(`${API}/batch-runs/${runId}`)),
    );
    expect(run.status).toBe('completed');
    expect(run.bills).toHaveLength(5);

    const csv = await fetch(`${API}/batch-runs/${runId}/files/level1.csv`);
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toMatch(/text\/csv/);
    const lines = (await csv.text()).trim().split('\n');
    expect(lines[0]).toBe('bill_id,json');
    expect(lines).toHaveLength(6);
    const firstJson = lines[1]
      .slice('KESC_0008,'.length)
      .slice(1, -1)
      .replace(/""/g, '"');
    expect(level1Schema.parse(JSON.parse(firstJson)).provider).toBe('KE');

    expect(
      (await fetch(`${API}/batch-runs/${runId}/files/secrets.txt`)).status,
    ).toBe(404);
  });

  it.each([
    { ...RUN, billsDir: '../..' },
    { ...RUN, templatesDir: 'C:/Windows' },
    { ...RUN, billsDir: 'docs/nope' },
  ])(
    'rejects folders outside the allowed root or missing: %j',
    async (body) => {
      const res = await start(body);
      expect(res.status).toBe(400);
      expect((await json(res)).error.code).toBe('INVALID_PATH');
    },
  );

  it('validates the body and unknown runs', async () => {
    expect((await start({ billsDir: '' })).status).toBe(400);
    expect(
      (await fetch(`${API}/batch-runs/00000000-0000-4000-8000-000000000000`))
        .status,
    ).toBe(404);
  });
});
