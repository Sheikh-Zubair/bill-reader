import { answerSchema } from '@bill-reader/contracts';
import { API, billFile, json, upload } from './support/api';

const ask = (sessionId: string, body: unknown) =>
  fetch(`${API}/bills/${sessionId}/questions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('POST /api/bills/:id/questions', () => {
  let sessionId: string;

  beforeAll(async () => {
    sessionId = (
      await json(
        await upload(
          billFile('docs/train/bills/KESC_0008.png'),
          'KESC_0008.png',
          'image/png',
        ),
      )
    ).sessionId;
  });

  it('answers from the bill facts using a tool', async () => {
    const res = await ask(sessionId, { question: 'What do I owe?' });
    expect(res.status).toBe(200);
    const answer = answerSchema.parse(await res.json());
    expect(answer.answer).toContain('3430.24');
    expect(answer.grounded).toBe(true);
    expect(answer.usedTools).toEqual(['get_bill_section']);
  });

  it.each([
    [{ question: '' }, 'empty'],
    [{ question: '   ' }, 'blank'],
    [{ question: 'x'.repeat(501) }, 'too long'],
    [{}, 'missing'],
    [{ question: 42 }, 'wrong type'],
  ])('rejects %j (%s) with 400', async (body: unknown, _case: string) => {
    const res = await ask(sessionId, body);
    expect(res.status).toBe(400);
    expect((await json(res)).error.code).toBe('VALIDATION_FAILED');
  });

  it('returns 404 for unknown sessions', async () => {
    const res = await ask('00000000-0000-4000-8000-000000000000', {
      question: 'hi',
    });
    expect(res.status).toBe(404);
    expect((await json(res)).error.code).toBe('SESSION_NOT_FOUND');
  });

  it('rejects oversized JSON bodies', async () => {
    const res = await ask(sessionId, {
      question: 'a',
      pad: 'x'.repeat(200_000),
    });
    expect(res.status).toBe(413);
  });

  it('rate-limits question floods with 429', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 32; i++)
      statuses.push((await ask(sessionId, { question: `q${i}` })).status);
    expect(statuses).toContain(429);
    const res = await ask(sessionId, { question: 'again' });
    expect((await json(res)).error.code).toBe('RATE_LIMITED');
  });
});
