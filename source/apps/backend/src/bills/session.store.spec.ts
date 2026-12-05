import { factsFor } from '../../test/helpers';
import { SessionStore } from './session.store';

describe('SessionStore', () => {
  const facts = factsFor('KESC_0008');
  let clock = 0;
  const store = () => {
    const s = new SessionStore({ sessionTtlMs: 1000, sessionMax: 2 });
    s.now = () => clock;
    return s;
  };

  beforeEach(() => (clock = 0));

  it('saves and returns sessions with a separate thread id', () => {
    const s = store();
    const id = s.newId();
    const saved = s.save(id, facts);
    expect(s.get(id)).toBe(saved);
    expect(saved.threadId).not.toBe(id);
  });

  it('expires sessions after the TTL', () => {
    const s = store();
    s.save('a', facts);
    clock = 1000;
    expect(() => s.get('a')).toThrow(
      expect.objectContaining({ code: 'SESSION_NOT_FOUND' }),
    );
  });

  it('evicts the oldest session at the cap', () => {
    const s = store();
    s.save('a', facts);
    s.save('b', facts);
    s.save('c', facts);
    expect(() => s.get('a')).toThrow();
    expect(s.get('c').id).toBe('c');
  });

  it('deletes idempotently', () => {
    const s = store();
    s.save('a', facts);
    s.delete('a');
    s.delete('a');
    expect(() => s.get('a')).toThrow();
  });
});
