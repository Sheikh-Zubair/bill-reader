import { redactPii } from './pii-guard';

describe('redactPii', () => {
  it.each([
    ['CNIC 35202-1234567-1 on file', 'CNIC [redacted] on file'],
    ['Call 0300-1234567 now', 'Call [redacted] now'],
    ['Reference No: 12 11234 1234567 U', '[redacted]'],
    ['Meter No: S-1812742', '[redacted]'],
    ['Consumer ID 0412345678', '[redacted]'],
    ['id 123456789012', 'id [redacted]'],
  ])('redacts %s', (input, expected) => {
    const result = redactPii(input);
    expect(result.text).toBe(expected);
    expect(result.redactions).toBeGreaterThan(0);
  });

  it.each([
    'Your bill is PKR 3,430.24 due 2026-04-21.',
    'Units went from 8819 to 8970 (151 units).',
    'Meter 8819 to 8970 is the import meter.',
    'Taxes were 16.6% of the bill; arrears -75496.',
    'Payable after due date: 45263 (meter rent 25).',
  ])('keeps bill facts intact: %s', (input) => {
    expect(redactPii(input)).toEqual({ text: input, redactions: 0 });
  });
});
