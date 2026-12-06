import { factsFor } from '../../test/helpers';
import {
  annualSetAside,
  billSection,
  billShare,
  calculate,
  comparePeriods,
  countMonths,
  estimateBillForUnits,
  forecastNextMonth,
  historyStats,
  paymentSummary,
  sameMonthLastYear,
  trend,
  type Result,
} from './index';

const KE = factsFor('KESC_0008', 'KE');
const IESCO = factsFor('IESCO_0004', 'IESCO');
const LESCO_NM = factsFor('LESCO_0005', 'LESCO');
const LESCO = factsFor('LESCO_0006', 'LESCO');

function value<T>(r: Result<T>): T {
  if (!r.available) throw new Error(`missing: ${r.missing.join(', ')}`);
  return r.value;
}

describe('history analysis (KESC_0008, hand-calculated)', () => {
  it('counts months above 200 units with or without the current month', () => {
    for (const includeCurrent of [true, false]) {
      const r = value(
        countMonths(KE, {
          metric: 'units',
          op: 'gt',
          threshold: 200,
          includeCurrent,
        }),
      );
      expect(r.count).toBe(2);
      expect(r.months).toEqual([
        { month: '2025-07', value: 239 },
        { month: '2025-08', value: 203 },
      ]);
    }
  });

  it('averages the 12 previous months', () => {
    const r = value(
      historyStats(KE, { metric: 'units', includeCurrent: false }),
    );
    expect(r).toMatchObject({
      count: 12,
      sum: 1877,
      mean: 156.42,
      max: { month: '2025-07', value: 239 },
    });
  });

  it('compares with the same month last year', () => {
    expect(value(sameMonthLastYear(KE))).toEqual({
      currentMonth: '2026-04',
      currentUnits: 151,
      lastYearMonth: '2025-04',
      lastYearUnits: 141,
      difference: 10,
      percentChange: 7.09,
    });
  });

  it('compares summer and winter', () => {
    const r = value(comparePeriods(KE, { a: 'summer', b: 'winter' }));
    expect(r.a).toMatchObject({ count: 3, sum: 639, mean: 213 });
    expect(r.b).toMatchObject({ count: 3, sum: 308, mean: 102.67 });
    expect(r.meanDifference).toBe(110.33);
    expect(r.sumDifference).toBe(331);
  });

  it('notes missing season months', () => {
    const gappy = {
      ...KE,
      history: KE.history.filter((h) => h.month !== '2025-06'),
    };
    const r = comparePeriods(gappy, { a: 'summer', b: 'winter' });
    expect(r.available).toBe(true);
    if (r.available) expect(r.value.a?.count).toBe(2);
    expect(r.available && r.notes.join(' ')).toMatch(/2 of 3 months/);
  });

  it('describes the last 3 months trend', () => {
    expect(value(trend(KE, { lastN: 3, includeCurrent: true }))).toMatchObject({
      direction: 'up',
      change: 63,
      points: [
        { month: '2026-02', value: 88 },
        { month: '2026-03', value: 115 },
        { month: '2026-04', value: 151 },
      ],
    });
    expect(
      value(trend(LESCO, { lastN: 3, includeCurrent: true })).direction,
    ).toBe('down');
    expect(value(trend(KE, { lastN: 4, includeCurrent: true })).direction).toBe(
      'mixed',
    );
  });

  it('forecasts next month with the same month last year as the primary estimate', () => {
    const r = forecastNextMonth(KE);
    expect(value(r).nextMonth).toBe('2026-05');
    expect(value(r).primary).toEqual({
      method: 'same month last year (2025-05)',
      units: 138,
    });
    expect(r.available && r.notes[0]).toBe('ESTIMATE only');
  });

  it('reports missing data instead of guessing', () => {
    expect(sameMonthLastYear(LESCO_NM).available).toBe(false);
  });
});

describe('payments', () => {
  it('reports KE payments as paid in full', () => {
    expect(value(paymentSummary(KE))).toMatchObject({
      paidInFull: ['2026-01', '2026-02', '2026-03'],
      unpaid: [],
      partlyPaid: [],
    });
  });

  it('finds unpaid and overpaid months on IESCO_0004', () => {
    const r = value(paymentSummary(IESCO));
    expect(r.unpaid).toEqual([{ month: '2026-07', billed: 566 }]);
    expect(r.overpaid).toEqual([{ month: '2026-06', billed: 894, paid: 3600 }]);
    expect(r.paidInFull).toHaveLength(10);
  });

  it('says payment history is not printed when absent', () => {
    expect(paymentSummary(LESCO_NM)).toMatchObject({ available: false });
  });

  it('separates months with no payment shown', () => {
    expect(value(paymentSummary(LESCO)).noPaymentShown).toContain('2025-10');
  });
});

describe('bill analysis', () => {
  it('computes the tax share of KESC_0008 (guide sample)', () => {
    expect(value(billShare(KE, { part: 'taxes' }))).toMatchObject({
      amount: 569.62,
      base: 3430.24,
      percent: 16.61,
    });
    expect(value(billShare(KE, { part: 'gst' })).amount).toBe(520.21);
  });

  it('reproduces the current bill for the same units', () => {
    expect(value(estimateBillForUnits(KE, { units: 151 })).estimate).toBe(
      3430.24,
    );
  });

  it('scales unit-based charges for other units', () => {
    const r = value(estimateBillForUnits(KE, { units: 115 }));
    // 900 fixed + 1960.62/151*115 variable, taxes at 569.62/2860.62 of charges
    expect(r.estimate).toBeCloseTo(
      (900 + (1960.62 / 151) * 115) * (1 + 569.62 / 2860.62),
      1,
    );
  });

  it('estimates a monthly set-aside from billed amounts', () => {
    expect(value(annualSetAside(KE))).toMatchObject({ monthly: 2892.65 });
    expect(value(annualSetAside(LESCO)).monthsUsed).toHaveLength(12);
  });

  it('returns sections and late-payment difference', () => {
    expect(value(billSection(KE, 'latePayment'))).toMatchObject({
      extra_if_paid_late: 286,
    });
    expect(value(billSection(KE, 'fuelAdjustment'))).toMatchObject({
      amount: 125.27,
      reference_month: '2026-02',
    });
    expect(value(billSection(LESCO_NM, 'netMetering'))).toMatchObject({
      connection: 'net-metered (solar)',
    });
    expect(value(billSection(KE, 'netMetering'))).toMatchObject({
      connection: 'standard (no net-metering indicator printed)',
    });
    expect(billSection(LESCO_NM, 'latePayment').available).toBe(false);
  });
});

describe('calculate', () => {
  it.each([
    ['add', [1, 2.5], 3.5],
    ['subtract', [3716, 3430], 286],
    ['multiply', [3, 1.5], 4.5],
    ['divide', [10, 4], 2.5],
    ['mean', [1, 2, 4], 2.33],
    ['percent', [569.62, 3430.24], 16.61],
    ['percent_change', [141, 151], 7.09],
  ] as const)('%s %j = %s', (op, values, result) => {
    expect(value(calculate({ op, values: [...values] })).result).toBe(result);
  });

  it('refuses division by zero and bad input', () => {
    expect(calculate({ op: 'divide', values: [1, 0] }).available).toBe(false);
    expect(calculate({ op: 'percent', values: [1] }).available).toBe(false);
    expect(calculate({ op: 'add', values: [Number.NaN] }).available).toBe(
      false,
    );
  });
});
