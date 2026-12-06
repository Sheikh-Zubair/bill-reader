import {
  CHARGE_TYPES,
  TAX_TYPES,
  type BillFacts,
} from '@bill-reader/contracts';
import { addMonths, missing, ok, r2, series, type Result } from './common';

export const SECTIONS = [
  'summary',
  'charges',
  'taxes',
  'dates',
  'meters',
  'latePayment',
  'fuelAdjustment',
  'netMetering',
  'history',
  'validation',
] as const;
export type Section = (typeof SECTIONS)[number];

const sum = (xs: { amount: number }[]) =>
  r2(xs.reduce((s, x) => s + x.amount, 0));

export function billSection(
  facts: BillFacts,
  section: Section,
): Result<unknown> {
  const l = facts.level1;
  switch (section) {
    case 'summary':
      return ok({
        provider: l.provider,
        tariff: l.tariff,
        sanctioned_load_kw: l.sanctioned_load_kw,
        bill_month: l.bill_month,
        units_consumed: l.units_consumed,
        total_charges: l.total_charges,
        total_taxes: l.total_taxes,
        current_bill: l.current_bill,
        arrears: l.arrears,
        payable_within_due_date: l.payable_within_due_date,
        due_date: l.due_date,
        payable_after_due_date: l.payable_after_due_date,
        months_billed: facts.monthsBilled,
        uncertain_fields: facts.validation.flaggedFields,
      });
    case 'charges':
      return ok({
        lines: l.charges,
        printed_total: l.total_charges,
        sum_of_lines: sum(l.charges),
      });
    case 'taxes':
      return ok({
        lines: l.taxes,
        printed_total: l.total_taxes,
        sum_of_lines: sum(l.taxes),
        printed_split: facts.printedSplit,
      });
    case 'dates':
      return ok({
        bill_month: l.bill_month,
        reading_date: l.reading_date,
        issue_date: l.issue_date,
        due_date: l.due_date,
      });
    case 'meters':
      return ok({
        previous_reading: l.previous_reading,
        current_reading: l.current_reading,
        units_consumed: l.units_consumed,
        meter_rows: facts.meters,
      });
    case 'latePayment': {
      const within = l.payable_within_due_date;
      const after = l.payable_after_due_date;
      if (after === null && facts.latePayment.length === 0) {
        return missing(['late payment amounts (not printed on this bill)']);
      }
      return ok({
        payable_within_due_date: within,
        due_date: l.due_date,
        payable_after_due_date: after,
        late_rows: facts.latePayment,
        extra_if_paid_late:
          within !== null && after !== null ? r2(after - within) : null,
      });
    }
    case 'fuelAdjustment': {
      const lines = l.charges.filter((c) => c.type === 'fpa');
      if (!lines.length && facts.fuelAdjustment.amount === null)
        return missing(['fuel adjustment (FPA/FCA) line']);
      return ok({
        fpa_lines: lines,
        amount: facts.fuelAdjustment.amount ?? sum(lines),
        reference_month: facts.fuelAdjustment.referenceMonth,
      });
    }
    case 'netMetering':
      // Plain wording so answers don't echo internal field names like "isNetMetered = null".
      return ok(
        {
          connection: facts.netMetering.isNetMetered
            ? 'net-metered (solar)'
            : 'standard (no net-metering indicator printed)',
          printed_indicators: facts.netMetering.indicators,
          meter_rows: facts.meters.map((m) => ({
            kind: m.kind,
            units: m.units,
          })),
        },
        ['meters', 'history.units', 'printed text'],
        [
          facts.netMetering.isNetMetered
            ? 'net-metering indicators are printed on the bill'
            : 'no net-metering indicator is printed (no import/export meters, no negative units, no net-metering text)',
        ],
      );
    case 'history':
      return facts.history.length
        ? ok(facts.history)
        : missing(['billing history table']);
    case 'validation':
      return ok(facts.validation);
  }
}

export const SHARE_PARTS = [
  'taxes',
  'charges',
  ...CHARGE_TYPES,
  ...TAX_TYPES,
] as const;
export type SharePart = (typeof SHARE_PARTS)[number];

export function billShare(
  facts: BillFacts,
  args: { part: SharePart },
): Result<{
  part: string;
  amount: number;
  base: number;
  percent: number;
  printedSplit: BillFacts['printedSplit'];
}> {
  const l = facts.level1;
  if (l.current_bill === null || l.current_bill === 0)
    return missing(['current bill amount']);
  let amount: number | null;
  if (args.part === 'taxes')
    amount = l.total_taxes ?? (l.taxes.length ? sum(l.taxes) : null);
  else if (args.part === 'charges')
    amount = l.total_charges ?? (l.charges.length ? sum(l.charges) : null);
  else {
    const lines = [...l.charges, ...l.taxes].filter(
      (x) => x.type === args.part,
    );
    amount = lines.length ? sum(lines) : null;
  }
  if (amount === null) return missing([`${args.part} amount`]);
  return ok(
    {
      part: args.part,
      amount,
      base: l.current_bill,
      percent: r2((amount / l.current_bill) * 100),
      printedSplit: facts.printedSplit,
    },
    ['level1'],
    ['percentage of the current bill (excludes arrears)'],
  );
}

export function estimateBillForUnits(
  facts: BillFacts,
  args: { units: number },
): Result<{
  units: number;
  estimate: number;
  fixedPart: number;
  variablePart: number;
  taxes: number;
  perUnitRate: number;
}> {
  const l = facts.level1;
  if (!l.units_consumed || l.units_consumed <= 0)
    return missing(['units consumed this month']);
  const charges = l.charges.length ? sum(l.charges) : l.total_charges;
  if (charges === null || l.current_bill === null)
    return missing(['charges and current bill']);
  const fixed = sum(
    l.charges.filter((c) => c.type === 'fixed' || c.type === 'meter_rent'),
  );
  const variable = r2(charges - fixed);
  const taxes =
    l.total_taxes ??
    (l.taxes.length ? sum(l.taxes) : r2(l.current_bill - charges));
  const taxRatio = charges !== 0 ? taxes / charges : 0;
  const perUnit = variable / l.units_consumed;
  const newCharges = fixed + perUnit * args.units;
  const newTaxes = newCharges * taxRatio;
  return ok(
    {
      units: args.units,
      estimate: r2(newCharges + newTaxes),
      fixedPart: r2(fixed),
      variablePart: r2(perUnit * args.units),
      taxes: r2(newTaxes),
      perUnitRate: r2(perUnit),
    },
    ['level1.charges', 'level1.total_taxes', 'level1.units_consumed'],
    [
      "ESTIMATE using this bill's own rates: fixed charges stay the same, unit-based charges scale with units, taxes keep the same share of charges",
      'excludes arrears and late surcharges; slab or tariff changes are not modelled',
      ...(l.charges.length
        ? []
        : [
            'no itemised charges printed, so all charges are treated as unit-based',
          ]),
    ],
  );
}

export function annualSetAside(
  facts: BillFacts,
): Result<{ monthly: number; monthsUsed: string[]; method: string }> {
  const billed = series(facts, 'billed', true).slice(-12);
  const current = facts.level1.bill_month;
  if (
    current &&
    facts.level1.current_bill !== null &&
    !billed.some((p) => p.month === current)
  ) {
    billed.push({ month: current, value: facts.level1.current_bill });
  }
  const window = billed.slice(-12);
  if (window.length >= 3) {
    const mean = r2(window.reduce((s, p) => s + p.value, 0) / window.length);
    return ok(
      {
        monthly: mean,
        monthsUsed: window.map((p) => p.month),
        method: `average billed amount over ${window.length} months`,
      },
      ['history.billed', 'level1.current_bill'],
      ['ESTIMATE based on past bills; future tariffs may differ'],
    );
  }
  const units = series(facts, 'units', true).slice(-12);
  if (
    facts.level1.current_bill !== null &&
    units.length >= 3 &&
    facts.level1.units_consumed
  ) {
    const meanUnits = units.reduce((s, p) => s + p.value, 0) / units.length;
    const est = estimateBillForUnits(facts, { units: meanUnits });
    if (est.available) {
      return ok(
        {
          monthly: est.value.estimate,
          monthsUsed: units.map((p) => p.month),
          method: `bill estimate for the average of ${units.length} months of units (${r2(meanUnits)} units) at this bill's rates`,
        },
        ['history.units', 'level1'],
        [
          "ESTIMATE: past bill amounts are not printed, so the average usage is priced at this bill's rates",
        ],
      );
    }
  }
  if (facts.level1.current_bill === null) return missing(['bill amounts']);
  return ok(
    {
      monthly: facts.level1.current_bill,
      monthsUsed: current ? [current] : [],
      method: 'current bill only',
    },
    ['level1.current_bill'],
    ['ESTIMATE: history amounts are not printed, so only this month is used'],
  );
}

export function nextMonthOf(facts: BillFacts): string | null {
  return facts.level1.bill_month ? addMonths(facts.level1.bill_month, 1) : null;
}
