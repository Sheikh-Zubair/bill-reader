import {
  daysUntil,
  formatDate,
  formatMonth,
  formatNumber,
  formatPkr,
  humanize,
  NOT_SHOWN,
} from './format';

describe('format', () => {
  it('formats PKR with separators and credits', () => {
    expect(formatPkr(3430.24)).toBe('PKR 3,430.24');
    expect(formatPkr(19964)).toBe('PKR 19,964');
    expect(formatPkr(-54770)).toBe('−PKR 54,770 CR');
    expect(formatPkr(0)).toBe('PKR 0');
  });

  it('shows nulls as not shown on bill', () => {
    expect(formatPkr(null)).toBe(NOT_SHOWN);
    expect(formatNumber(undefined)).toBe(NOT_SHOWN);
    expect(formatMonth(null)).toBe(NOT_SHOWN);
    expect(formatDate(null)).toBe(NOT_SHOWN);
  });

  it('formats months, dates and units', () => {
    expect(formatMonth('2026-04')).toBe('Apr 2026');
    expect(formatDate('2026-04-21')).toBe('21 Apr 2026');
    expect(formatNumber(1017, 'units')).toBe('1,017 units');
  });

  it('counts days to a due date', () => {
    expect(daysUntil('2026-04-21', new Date(2026, 3, 18))).toBe(3);
    expect(daysUntil('2026-04-21', new Date(2026, 3, 23))).toBe(-2);
  });

  it('humanizes types', () => {
    expect(humanize('fpa')).toBe('Fuel price adjustment');
    expect(humanize('energy')).toBe('Energy');
  });
});
