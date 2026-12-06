import type {
  BillFacts,
  CheckId,
  Level1,
  ValidationCheck,
  ValidationReport,
} from '@bill-reader/contracts';

type Facts = Omit<BillFacts, 'validation'>;

const near = (a: number, b: number) =>
  Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.005);
const sum = (xs: { amount: number }[]) =>
  Math.round(xs.reduce((s, x) => s + x.amount, 0) * 100) / 100;
const monthNo = (iso: string) =>
  Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));

/** Level 1 fields to re-read when a check fails. `lines` = re-read the charge/tax lists too. */
export const CHECK_FIELDS: Record<
  CheckId,
  { fields: (keyof Level1)[]; lines?: boolean }
> = {
  readings_units: {
    fields: ['previous_reading', 'current_reading', 'units_consumed'],
  },
  charges_total: { fields: ['total_charges'], lines: true },
  taxes_total: { fields: ['total_taxes'], lines: true },
  current_bill: { fields: ['total_charges', 'total_taxes', 'current_bill'] },
  payable_within: {
    fields: ['current_bill', 'arrears', 'payable_within_due_date'],
  },
  late_ge_within: {
    fields: ['payable_within_due_date', 'payable_after_due_date'],
  },
  date_order: { fields: ['reading_date', 'issue_date', 'due_date'] },
  month_vs_reading: { fields: ['bill_month', 'reading_date'] },
  history_current: { fields: ['units_consumed'] },
};

function check(
  id: CheckId,
  applicable: boolean,
  ok: boolean,
  detail: string,
): ValidationCheck {
  return {
    id,
    status: !applicable ? 'skipped' : ok ? 'pass' : 'fail',
    fields: CHECK_FIELDS[id].fields,
    detail: !applicable ? 'Not enough printed values to check.' : detail,
  };
}

/** Cross-checks printed values against each other. Never changes values. */
export function validateFacts(f: Facts): ValidationCheck[] {
  const l = f.level1;
  const checks: ValidationCheck[] = [];

  const multiMeter =
    f.meters.filter((m) => m.previous !== null).length > 1 ||
    f.netMetering.isNetMetered === true;
  const mf = f.meters.length === 1 ? f.meters[0].multiplier : 1;
  const readingsOk =
    l.previous_reading !== null &&
    l.current_reading !== null &&
    l.units_consumed !== null &&
    !multiMeter;
  const readingUnits = readingsOk
    ? (l.current_reading! - l.previous_reading!) * mf
    : 0;
  checks.push(
    check(
      'readings_units',
      readingsOk,
      readingsOk && Math.abs(readingUnits - l.units_consumed!) <= 1,
      `(current ${l.current_reading} − previous ${l.previous_reading}) × ${mf} = ${readingUnits}, printed units ${l.units_consumed}`,
    ),
  );

  const chargesOk = l.charges.length > 0 && l.total_charges !== null;
  // LESCO/IESCO summary tables print FPA outside the Net Electricity Charges subtotal.
  const noFpa = sum(l.charges.filter((c) => c.type !== 'fpa'));
  checks.push(
    check(
      'charges_total',
      chargesOk && l.charges.length > 1,
      chargesOk &&
        (near(sum(l.charges), l.total_charges!) ||
          near(noFpa, l.total_charges!)),
      `charge lines add to ${sum(l.charges)}, printed total ${l.total_charges}`,
    ),
  );

  const taxesOk = l.taxes.length > 0 && l.total_taxes !== null;
  checks.push(
    check(
      'taxes_total',
      taxesOk,
      taxesOk && near(sum(l.taxes), l.total_taxes!),
      `tax lines add to ${sum(l.taxes)}, printed total ${l.total_taxes}`,
    ),
  );

  const billOk =
    l.total_charges !== null &&
    l.total_taxes !== null &&
    l.current_bill !== null;
  const billSum = billOk ? l.total_charges! + l.total_taxes! : 0;
  checks.push(
    check(
      'current_bill',
      billOk,
      billOk && near(billSum, l.current_bill!),
      `charges + taxes = ${billSum.toFixed(2)}, printed current bill ${l.current_bill}`,
    ),
  );

  const payOk = l.current_bill !== null && l.payable_within_due_date !== null;
  const base = payOk ? l.current_bill! + (l.arrears ?? 0) : 0;
  const fpa = f.fuelAdjustment.amount ?? 0;
  checks.push(
    check(
      'payable_within',
      payOk,
      payOk &&
        (near(base, l.payable_within_due_date!) ||
          near(base + fpa, l.payable_within_due_date!)),
      `current bill + arrears = ${base.toFixed(2)}, printed payable ${l.payable_within_due_date}`,
    ),
  );

  const lateOk =
    l.payable_within_due_date !== null &&
    l.payable_after_due_date !== null &&
    l.payable_within_due_date > 0;
  checks.push(
    check(
      'late_ge_within',
      lateOk,
      lateOk && l.payable_after_due_date! >= l.payable_within_due_date!,
      `after due ${l.payable_after_due_date} vs within due ${l.payable_within_due_date}`,
    ),
  );

  const dates = [l.reading_date, l.issue_date, l.due_date].filter(
    (d): d is string => d !== null,
  );
  checks.push(
    check(
      'date_order',
      dates.length >= 2,
      dates.every((d, i) => i === 0 || dates[i - 1] <= d),
      `reading ${l.reading_date}, issue ${l.issue_date}, due ${l.due_date}`,
    ),
  );

  const monthOk = l.bill_month !== null && l.reading_date !== null;
  checks.push(
    check(
      'month_vs_reading',
      monthOk,
      monthOk &&
        Math.abs(monthNo(l.bill_month!) - monthNo(l.reading_date!)) <= 1,
      `bill month ${l.bill_month}, reading date ${l.reading_date}`,
    ),
  );

  const current = l.bill_month
    ? f.history.find((h) => h.month === l.bill_month)
    : undefined;
  const histOk =
    current?.units != null && l.units_consumed !== null && !multiMeter;
  checks.push(
    check(
      'history_current',
      histOk,
      histOk && current!.units === l.units_consumed,
      `history ${l.bill_month} shows ${current?.units} units, printed units ${l.units_consumed}`,
    ),
  );

  return checks;
}

export function buildReport(
  checks: ValidationCheck[],
  rereadPerformed: boolean,
): ValidationReport {
  const flagged = new Set<string>();
  for (const c of checks)
    if (c.status === 'fail') c.fields.forEach((f) => flagged.add(f));
  return { checks, flaggedFields: [...flagged], rereadPerformed };
}
