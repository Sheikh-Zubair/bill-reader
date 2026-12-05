import {
  formatMonth,
  parseAmount,
  parseDate,
  parseMonth,
  parseNumber,
  toAsciiDigits,
} from './normalise';

describe('toAsciiDigits', () => {
  it('converts Urdu and Arabic-Indic digits', () => {
    expect(toAsciiDigits('۱۵۱')).toBe('151');
    expect(toAsciiDigits('٣٤٣٠')).toBe('3430');
  });
});

describe('parseAmount', () => {
  it.each([
    ['Rs. 19,964', 19964],
    ['19,964/-', 19964],
    ['3,430.24', 3430.24],
    ['PKR 569.62', 569.62],
    ['38209CR', -38209],
    ['54770 CR', -54770],
    ['-0.53', -0.53],
    ['−75496', -75496],
    ['(120)', -120],
    ['1,442.74-', -1442.74],
    ['۳۵۳۵', 3535],
    ['0', 0],
  ])('%s → %s', (raw, expected) => {
    expect(parseAmount(raw)).toBe(expected);
  });

  it.each([
    null,
    '',
    '  ',
    '-',
    '--',
    'N/A',
    'NOT TO BE PAID',
    '39411 / 2',
    '1.2.3',
    'abc',
  ])('%s → null', (raw) => {
    expect(parseAmount(raw)).toBeNull();
  });
});

describe('parseNumber', () => {
  it('strips units and load labels', () => {
    expect(parseNumber('151 Units')).toBe(151);
    expect(parseNumber('3 kW')).toBe(3);
    expect(parseNumber('1,017')).toBe(1017);
    expect(parseNumber('-152')).toBe(-152);
  });
});

describe('parseDate', () => {
  it.each([
    ['21st Apr 2026', '2026-04-21'],
    ['03 Apr 2026', '2026-04-03'],
    ['07-Apr-2026', '2026-04-07'],
    ['17 JUL 26', '2026-07-17'],
    ['12-OCT-26', '2026-10-12'],
    ['22nd Sep 2026', '2026-09-22'],
    ['2026-04-21', '2026-04-21'],
    ['21/04/2026', '2026-04-21'],
    ['03/08/26', '2026-08-03'],
    ['September 2, 2026', '2026-09-02'],
  ])('%s → %s', (raw, expected) => {
    expect(parseDate(raw)).toBe(expected);
  });

  it.each([null, '', '31 Feb 2026', '45/01/2026', 'tomorrow', 'APR 2026'])(
    '%s → null',
    (raw) => {
      expect(parseDate(raw)).toBeNull();
    },
  );
});

describe('parseMonth', () => {
  it.each([
    ['APR 2026', '2026-04'],
    ['MAR 2026', '2026-03'],
    ['SEP 26', '2026-09'],
    ['Apr-26', '2026-04'],
    ['Feb-26', '2026-02'],
    ['Sep25', '2025-09'],
    ['JUL 25', '2025-07'],
    ['2026-03', '2026-03'],
    ['03/26', '2026-03'],
    ['September 2025', '2025-09'],
  ])('%s → %s', (raw, expected) => {
    expect(parseMonth(raw)).toBe(expected);
  });

  it.each([null, '', '13/26', 'Month', '2026'])('%s → null', (raw) => {
    expect(parseMonth(raw)).toBeNull();
  });
});

describe('formatMonth', () => {
  it('formats ISO months for humans', () => {
    expect(formatMonth('2025-07')).toBe('July 2025');
  });
});
