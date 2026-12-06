import {
  emptyLevel1,
  type BillFacts,
  type CheckId,
} from '@bill-reader/contracts';
import { factsFor } from '../../test/helpers';
import { buildReport, validateFacts } from './validators';

type Facts = Omit<BillFacts, 'validation'>;

function facts(
  level1: Partial<BillFacts['level1']>,
  extra: Partial<Facts> = {},
): Facts {
  return {
    billId: 'x',
    imageSha256: 'a'.repeat(64),
    level1: { ...emptyLevel1(), ...level1 },
    meters: [],
    history: [],
    latePayment: [],
    fuelAdjustment: { amount: null, referenceMonth: null },
    netMetering: { isNetMetered: null, indicators: [] },
    printedSplit: null,
    monthsBilled: null,
    ...extra,
  };
}

const status = (f: Facts, id: CheckId) =>
  validateFacts(f).find((c) => c.id === id)?.status;

describe('validateFacts', () => {
  it('passes every applicable check on KESC_0008', () => {
    const checks = validateFacts(factsFor('KESC_0008', 'KE'));
    expect(checks.filter((c) => c.status === 'fail')).toEqual([]);
    expect(
      checks.filter((c) => c.status === 'pass').length,
    ).toBeGreaterThanOrEqual(7);
  });

  it('accepts a LESCO/IESCO net subtotal that excludes the FPA line', () => {
    const f = facts({
      charges: [
        { type: 'energy', amount: 7348 },
        { type: 'subsidy', amount: -566 },
        { type: 'fpa', amount: 471 },
      ],
      total_charges: 6782,
    });
    expect(status(f, 'charges_total')).toBe('pass');
  });

  it.each<
    [CheckId, Partial<BillFacts['level1']>, Partial<BillFacts['level1']>]
  >([
    [
      'readings_units',
      { previous_reading: 8819, current_reading: 8970, units_consumed: 151 },
      { previous_reading: 8819, current_reading: 8970, units_consumed: 115 },
    ],
    [
      'charges_total',
      {
        charges: [
          { type: 'fixed', amount: 900 },
          { type: 'energy', amount: 100.5 },
        ],
        total_charges: 1000.5,
      },
      {
        charges: [
          { type: 'fixed', amount: 900 },
          { type: 'energy', amount: 100.5 },
        ],
        total_charges: 1900.5,
      },
    ],
    [
      'taxes_total',
      {
        taxes: [
          { type: 'gst', amount: 520.21 },
          { type: 'electricity_duty', amount: 29.41 },
        ],
        total_taxes: 549.62,
      },
      { taxes: [{ type: 'gst', amount: 520.21 }], total_taxes: 5520.21 },
    ],
    [
      'current_bill',
      { total_charges: 3777.49, total_taxes: 1723.51, current_bill: 5501 },
      { total_charges: 3777.49, total_taxes: 1723.51, current_bill: 5801 },
    ],
    [
      'payable_within',
      { current_bill: 20726, arrears: -75496, payable_within_due_date: -54770 },
      { current_bill: 20726, arrears: -75496, payable_within_due_date: 54770 },
    ],
    [
      'late_ge_within',
      { payable_within_due_date: 3430, payable_after_due_date: 3716 },
      { payable_within_due_date: 3430, payable_after_due_date: 3016 },
    ],
    [
      'date_order',
      {
        reading_date: '2026-04-03',
        issue_date: '2026-04-07',
        due_date: '2026-04-21',
      },
      {
        reading_date: '2026-04-03',
        issue_date: '2026-04-07',
        due_date: '2026-03-21',
      },
    ],
    [
      'month_vs_reading',
      { bill_month: '2026-04', reading_date: '2026-04-03' },
      { bill_month: '2025-04', reading_date: '2026-04-03' },
    ],
  ])('%s passes and fails', (id, good, bad) => {
    expect(status(facts(good), id)).toBe('pass');
    expect(status(facts(bad), id)).toBe('fail');
  });

  it('allows the separately printed fuel adjustment in the payable check (IESCO)', () => {
    const f = facts(
      { current_bill: 3267, arrears: 0, payable_within_due_date: 3535 },
      { fuelAdjustment: { amount: 267, referenceMonth: null } },
    );
    expect(status(f, 'payable_within')).toBe('pass');
  });

  it('applies the meter multiplier', () => {
    const f = facts(
      { previous_reading: 100, current_reading: 110, units_consumed: 400 },
      {
        meters: [
          {
            kind: 'single',
            previous: 100,
            current: 110,
            units: 400,
            multiplier: 40,
          },
        ],
      },
    );
    expect(status(f, 'readings_units')).toBe('pass');
  });

  it('skips checks with missing values', () => {
    const checks = validateFacts(facts({}));
    expect(checks.every((c) => c.status === 'skipped')).toBe(true);
  });

  it('skips reading and late checks for net-metered credit bills', () => {
    const f = facts(
      {
        previous_reading: 1,
        current_reading: 2,
        units_consumed: 500,
        payable_within_due_date: -54770,
        payable_after_due_date: null,
      },
      {
        netMetering: {
          isNetMetered: true,
          indicators: ['NET METERING CONNECTION'],
        },
      },
    );
    expect(status(f, 'readings_units')).toBe('skipped');
    expect(status(f, 'late_ge_within')).toBe('skipped');
  });

  it('flags the fields of failing checks', () => {
    const report = buildReport(
      validateFacts(
        facts({ payable_within_due_date: 3430, payable_after_due_date: 3016 }),
      ),
      true,
    );
    expect(report.flaggedFields.sort()).toEqual([
      'payable_after_due_date',
      'payable_within_due_date',
    ]);
    expect(report.rereadPerformed).toBe(true);
  });
});
