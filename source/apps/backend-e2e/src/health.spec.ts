import { healthSchema } from '@bill-reader/contracts';
import { API } from './support/api';

describe('GET /api/health', () => {
  it('reports status and fake AI configuration', async () => {
    const res = await fetch(`${API}/health`);
    expect(res.status).toBe(200);
    const body = healthSchema.parse(await res.json());
    expect(body).toMatchObject({
      status: 'ok',
      aiConfigured: true,
      provider: 'fake',
    });
  });

  it('sets security headers and hides the framework', async () => {
    const res = await fetch(`${API}/health`);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-powered-by')).toBeNull();
  });

  it('returns the error envelope for unknown routes', async () => {
    const res = await fetch(`${API}/nope`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Not found.' },
    });
  });
});
