import {
  LEVEL1_KEYS,
  emptyLevel1,
  level1Schema,
  questionRequestSchema,
  serializeLevel1,
} from './index';

describe('level1 contract', () => {
  it('keeps the official key order', () => {
    expect(LEVEL1_KEYS[0]).toBe('provider');
    expect(LEVEL1_KEYS.at(-1)).toBe('payable_after_due_date');
    expect(LEVEL1_KEYS).toHaveLength(18);
  });

  it('emptyLevel1 is valid and serialises on one line in order', () => {
    const empty = emptyLevel1();
    expect(level1Schema.parse(empty)).toEqual(empty);
    const json = serializeLevel1({ ...empty, provider: 'KE' });
    expect(json).not.toContain('\n');
    expect(json.startsWith('{"provider":"KE","tariff":null')).toBe(true);
  });

  it('rejects unknown charge types and providers', () => {
    expect(() =>
      level1Schema.parse({
        ...emptyLevel1(),
        charges: [{ type: 'tax', amount: 1 }],
      }),
    ).toThrow();
    expect(() =>
      level1Schema.parse({ ...emptyLevel1(), provider: 'KESC' }),
    ).toThrow();
  });

  it('rejects malformed dates', () => {
    expect(() =>
      level1Schema.parse({ ...emptyLevel1(), due_date: '21 Apr 2026' }),
    ).toThrow();
    expect(() =>
      level1Schema.parse({ ...emptyLevel1(), bill_month: '2026-13' }),
    ).toThrow();
  });
});

describe('question contract', () => {
  it('trims and bounds length to 1..500', () => {
    expect(questionRequestSchema.parse({ question: '  hi  ' }).question).toBe(
      'hi',
    );
    expect(questionRequestSchema.safeParse({ question: '   ' }).success).toBe(
      false,
    );
    expect(
      questionRequestSchema.safeParse({ question: 'x'.repeat(501) }).success,
    ).toBe(false);
    expect(
      questionRequestSchema.safeParse({ question: 'x'.repeat(500) }).success,
    ).toBe(true);
  });
});
