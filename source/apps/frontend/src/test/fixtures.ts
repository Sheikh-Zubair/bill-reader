import type { BillFacts } from '@bill-reader/contracts';

export const kescFacts: BillFacts = {
  billId: '11111111-1111-4111-8111-111111111111',
  imageSha256: 'a'.repeat(64),
  level1: {
    provider: 'KE',
    tariff: 'A1-R',
    sanctioned_load_kw: 3,
    bill_month: '2026-04',
    reading_date: '2026-04-03',
    issue_date: '2026-04-07',
    due_date: '2026-04-21',
    previous_reading: 8819,
    current_reading: 8970,
    units_consumed: 151,
    charges: [
      { type: 'fixed', amount: 900 },
      { type: 'energy', amount: 1054 },
      { type: 'energy', amount: 663.51 },
      { type: 'quarterly_adjustment', amount: 52.91 },
      { type: 'fpa', amount: 125.27 },
      { type: 'surcharge', amount: 64.93 },
    ],
    total_charges: 2860.62,
    taxes: [
      { type: 'electricity_duty', amount: 29.41 },
      { type: 'gst', amount: 520.21 },
      { type: 'municipal_tax', amount: 20 },
    ],
    total_taxes: 569.62,
    current_bill: 3430.24,
    arrears: -0.53,
    payable_within_due_date: 3430,
    payable_after_due_date: 3716,
  },
  meters: [
    {
      kind: 'single',
      previous: 8819,
      current: 8970,
      units: 151,
      multiplier: 1,
    },
  ],
  history: [
    {
      month: '2026-02',
      units: 88,
      billed: 2782.51,
      paid: 2783,
      paidOn: '2026-02-19',
    },
    { month: '2026-03', units: 115, billed: 2577.31, paid: null, paidOn: null },
    { month: '2026-04', units: 151, billed: null, paid: null, paidOn: null },
  ],
  latePayment: [],
  fuelAdjustment: { amount: 125.27, referenceMonth: '2026-02' },
  netMetering: { isNetMetered: null, indicators: [] },
  printedSplit: { energyPct: 83.39, taxPct: 16.61 },
  monthsBilled: null,
  validation: { checks: [], flaggedFields: [], rereadPerformed: false },
};

export function withFlag(
  facts: BillFacts,
  field: string,
  detail: string,
): BillFacts {
  return {
    ...facts,
    validation: {
      checks: [
        { id: 'payable_within', status: 'fail', fields: [field], detail },
      ],
      flaggedFields: [field],
      rereadPerformed: true,
    },
  };
}
