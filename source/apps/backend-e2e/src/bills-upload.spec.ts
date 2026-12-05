import { billSessionResponseSchema } from '@bill-reader/contracts';
import { API, billFile, json, upload } from './support/api';

const KESC_0008 = 'docs/train/bills/KESC_0008.png';

describe('POST /api/bills', () => {
  it('extracts KESC_0008 into the expected Level 1 values', async () => {
    const res = await upload(billFile(KESC_0008), 'KESC_0008.png', 'image/png');
    expect(res.status).toBe(201);
    const body = billSessionResponseSchema.parse(await res.json());
    expect(body.facts.level1).toMatchObject({
      provider: 'KE',
      tariff: 'A1-R',
      sanctioned_load_kw: 3,
      bill_month: '2026-04',
      units_consumed: 151,
      total_taxes: 569.62,
      current_bill: 3430.24,
      payable_after_due_date: 3716,
    });
    expect(body.facts.level1.charges).toHaveLength(6);
    expect(body.facts.level1.taxes).toHaveLength(3);
    expect(body.facts.validation.flaggedFields).toEqual([]);
  });

  it('gives the same image hash for a duplicate upload but a new session', async () => {
    const a = await json(
      await upload(billFile(KESC_0008), 'a.png', 'image/png'),
    );
    const b = await json(
      await upload(billFile(KESC_0008), 'b.png', 'image/png'),
    );
    expect(a.imageSha256).toBe(b.imageSha256);
    expect(a.sessionId).not.toBe(b.sessionId);
  });

  it('rejects non-image file types', async () => {
    const res = await upload(
      Buffer.from('%PDF-1.7'),
      'bill.pdf',
      'application/pdf',
    );
    expect(res.status).toBe(415);
    expect((await json(res)).error.code).toBe('INVALID_FILE_TYPE');
  });

  it('rejects files over the size limit', async () => {
    const res = await upload(
      Buffer.alloc(11 * 1024 * 1024, 1),
      'big.png',
      'image/png',
    );
    expect(res.status).toBe(413);
    expect((await json(res)).error.code).toBe('FILE_TOO_LARGE');
  });

  it('rejects corrupt images', async () => {
    const res = await upload(
      Buffer.from('definitely not a png'),
      'bad.png',
      'image/png',
    );
    expect(res.status).toBe(422);
    expect((await json(res)).error.code).toBe('UNREADABLE_IMAGE');
  });

  it('rejects requests without a file', async () => {
    const res = await fetch(`${API}/bills`, {
      method: 'POST',
      body: new FormData(),
    });
    expect(res.status).toBe(400);
    expect((await json(res)).error.code).toBe('VALIDATION_FAILED');
  });

  it('returns 503 when no AI key is configured', async () => {
    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(billFile(KESC_0008))], { type: 'image/png' }),
      'x.png',
    );
    const res = await fetch('http://localhost:3334/api/bills', {
      method: 'POST',
      body: form,
    });
    expect(res.status).toBe(503);
    const body = await json(res);
    expect(body.error.code).toBe('AI_NOT_CONFIGURED');
    expect(JSON.stringify(body)).not.toMatch(/api[_-]?key=|sk-/i);
  });
});

describe('GET/DELETE /api/bills/:id', () => {
  it('returns a saved session and forgets it after delete', async () => {
    const { sessionId } = await json(
      await upload(billFile(KESC_0008), 'KESC_0008.png', 'image/png'),
    );
    expect((await fetch(`${API}/bills/${sessionId}`)).status).toBe(200);
    expect(
      (await fetch(`${API}/bills/${sessionId}`, { method: 'DELETE' })).status,
    ).toBe(204);
    const gone = await fetch(`${API}/bills/${sessionId}`);
    expect(gone.status).toBe(404);
    expect((await json(gone)).error.code).toBe('SESSION_NOT_FOUND');
  });

  it('returns 404 for unknown sessions and 400 for malformed ids', async () => {
    expect(
      (await fetch(`${API}/bills/00000000-0000-4000-8000-000000000000`)).status,
    ).toBe(404);
    expect((await fetch(`${API}/bills/not-a-uuid`)).status).toBe(400);
  });
});
