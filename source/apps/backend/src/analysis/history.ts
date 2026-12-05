import type { BillFacts } from '@bill-reader/contracts';
import {
  addMonths,
  missing,
  ok,
  r2,
  series,
  type Metric,
  type Point,
  type Result,
} from './common';

const SEASONS = { summer: [6, 7, 8], winter: [12, 1, 2] } as const;
export type Season = keyof typeof SEASONS;

function stats(points: Point[]) {
  const values = points.map((p) => p.value);
  const sum = r2(values.reduce((s, v) => s + v, 0));
  const max = points.reduce((a, b) => (b.value > a.value ? b : a));
  const min = points.reduce((a, b) => (b.value < a.value ? b : a));
  return {
    count: points.length,
    sum,
    mean: r2(sum / points.length),
    max,
    min,
    months: points,
  };
}

export function historyStats(
  facts: BillFacts,
  args: {
    metric: Metric;
    includeCurrent: boolean;
    from?: string;
    to?: string;
    lastN?: number;
  },
): Result<ReturnType<typeof stats>> {
  let points = series(facts, args.metric, args.includeCurrent).filter(
    (p) =>
      (!args.from || p.month >= args.from) && (!args.to || p.month <= args.to),
  );
  if (args.lastN) points = points.slice(-args.lastN);
  if (!points.length) return missing([`${args.metric} history`]);
  const notes = [
    `${points.length} months used (${points[0].month} to ${points.at(-1)!.month})`,
  ];
  if (!args.includeCurrent) notes.push('current bill month excluded');
  return ok(stats(points), [`history.${args.metric}`], notes);
}

export function countMonths(
  facts: BillFacts,
  args: {
    metric: Metric;
    op: 'gt' | 'gte' | 'lt' | 'lte';
    threshold: number;
    includeCurrent: boolean;
  },
): Result<{ count: number; months: Point[]; outOf: number }> {
  const points = series(facts, args.metric, args.includeCurrent);
  if (!points.length) return missing([`${args.metric} history`]);
  const test = {
    gt: (v: number) => v > args.threshold,
    gte: (v: number) => v >= args.threshold,
    lt: (v: number) => v < args.threshold,
    lte: (v: number) => v <= args.threshold,
  }[args.op];
  const months = points.filter((p) => test(p.value));
  return ok(
    { count: months.length, months, outOf: points.length },
    [`history.${args.metric}`],
    [args.includeCurrent ? 'current month included' : 'current month excluded'],
  );
}

function period(facts: BillFacts, spec: Season | string[]) {
  const points = series(facts, 'units', true);
  const chosen = Array.isArray(spec)
    ? points.filter((p) => spec.includes(p.month))
    : points.filter((p) =>
        (SEASONS[spec] as readonly number[]).includes(Number(p.month.slice(5))),
      );
  return chosen.length
    ? {
        ...stats(chosen),
        expectedMonths: Array.isArray(spec) ? spec.length : 3,
      }
    : null;
}

export function comparePeriods(
  facts: BillFacts,
  args: { a: Season | string[]; b: Season | string[] },
): Result<{
  a: ReturnType<typeof period>;
  b: ReturnType<typeof period>;
  meanDifference: number;
  sumDifference: number;
  meanPercentDifference: number | null;
}> {
  const a = period(facts, args.a);
  const b = period(facts, args.b);
  if (!a || !b)
    return missing([
      !a ? `units for ${String(args.a)}` : `units for ${String(args.b)}`,
    ]);
  const notes: string[] = [];
  for (const [name, p] of [
    ['a', a],
    ['b', b],
  ] as const) {
    if (p.count < p.expectedMonths)
      notes.push(
        `period ${name} has ${p.count} of ${p.expectedMonths} months in the history`,
      );
    if (p.count > p.expectedMonths)
      notes.push(
        `period ${name} includes the same calendar month from two years`,
      );
  }
  return ok(
    {
      a,
      b,
      meanDifference: r2(a.mean - b.mean),
      sumDifference: r2(a.sum - b.sum),
      meanPercentDifference:
        b.mean !== 0 ? r2(((a.mean - b.mean) / Math.abs(b.mean)) * 100) : null,
    },
    ['history.units'],
    ['summer = June-August, winter = December-February', ...notes],
  );
}

export function sameMonthLastYear(facts: BillFacts): Result<{
  currentMonth: string;
  currentUnits: number;
  lastYearMonth: string;
  lastYearUnits: number;
  difference: number;
  percentChange: number | null;
}> {
  const current = facts.level1.bill_month;
  const units = facts.level1.units_consumed;
  if (!current || units === null)
    return missing(['bill month or units consumed']);
  const lastYearMonth = addMonths(current, -12);
  const prior = facts.history.find(
    (h) => h.month === lastYearMonth && h.units !== null,
  );
  if (!prior) return missing([`units for ${lastYearMonth} in the history`]);
  const lastYearUnits = prior.units as number;
  return ok(
    {
      currentMonth: current,
      currentUnits: units,
      lastYearMonth,
      lastYearUnits,
      difference: r2(units - lastYearUnits),
      percentChange:
        lastYearUnits !== 0
          ? r2(((units - lastYearUnits) / Math.abs(lastYearUnits)) * 100)
          : null,
    },
    ['level1.units_consumed', 'history.units'],
  );
}

export function trend(
  facts: BillFacts,
  args: { lastN: number; includeCurrent: boolean },
): Result<{
  points: Point[];
  direction: 'up' | 'down' | 'flat' | 'mixed';
  change: number;
  percentChange: number | null;
}> {
  const points = series(facts, 'units', args.includeCurrent).slice(-args.lastN);
  if (points.length < 2) return missing(['at least two months of units']);
  const steps = points.slice(1).map((p, i) => p.value - points[i].value);
  const direction = steps.every((s) => s > 0)
    ? 'up'
    : steps.every((s) => s < 0)
      ? 'down'
      : steps.every((s) => s === 0)
        ? 'flat'
        : 'mixed';
  const first = points[0].value;
  const last = points.at(-1)!.value;
  return ok(
    {
      points,
      direction,
      change: r2(last - first),
      percentChange:
        first !== 0 ? r2(((last - first) / Math.abs(first)) * 100) : null,
    },
    ['history.units'],
    [
      args.includeCurrent
        ? 'includes the current bill month'
        : 'previous months only',
    ],
  );
}

export function forecastNextMonth(facts: BillFacts): Result<{
  nextMonth: string;
  primary: { method: string; units: number };
  methods: { method: string; units: number; monthsUsed: string[] }[];
}> {
  const current = facts.level1.bill_month;
  if (!current) return missing(['bill month']);
  const nextMonth = addMonths(current, 1);
  const points = series(facts, 'units', true);
  if (!points.length) return missing(['units history']);
  const methods: { method: string; units: number; monthsUsed: string[] }[] = [];
  const lastYear = points.find((p) => p.month === addMonths(nextMonth, -12));
  if (lastYear)
    methods.push({
      method: `same month last year (${lastYear.month})`,
      units: lastYear.value,
      monthsUsed: [lastYear.month],
    });
  const last12 = points.slice(-12);
  methods.push({
    method: `average of the last ${last12.length} months`,
    units: r2(last12.reduce((s, p) => s + p.value, 0) / last12.length),
    monthsUsed: last12.map((p) => p.month),
  });
  const last3 = points.slice(-3);
  methods.push({
    method: `average of the last ${last3.length} months`,
    units: r2(last3.reduce((s, p) => s + p.value, 0) / last3.length),
    monthsUsed: last3.map((p) => p.month),
  });
  const primary = methods[0];
  return ok(
    {
      nextMonth,
      primary: { method: primary.method, units: Math.round(primary.units) },
      methods,
    },
    ['history.units'],
    [
      'ESTIMATE only',
      lastYear
        ? 'same-month-last-year captures seasonal use, so it is the primary estimate'
        : 'no same month last year in the history, so the 12-month average is used',
    ],
  );
}

export function paymentSummary(facts: BillFacts): Result<{
  monthsWithData: number;
  paidInFull: string[];
  partlyPaid: { month: string; billed: number; paid: number }[];
  unpaid: { month: string; billed: number }[];
  overpaid: { month: string; billed: number; paid: number }[];
  noPaymentShown: string[];
}> {
  const rows = facts.history.filter(
    (h) => h.billed !== null || h.paid !== null,
  );
  if (!rows.some((h) => h.paid !== null))
    return missing(['payment history (not printed on this bill)']);
  const paidInFull: string[] = [];
  const partlyPaid: { month: string; billed: number; paid: number }[] = [];
  const unpaid: { month: string; billed: number }[] = [];
  const overpaid: { month: string; billed: number; paid: number }[] = [];
  const noPaymentShown: string[] = [];
  for (const h of rows) {
    if (h.billed === null || h.billed <= 0) continue;
    if (h.paid === null) noPaymentShown.push(h.month);
    else if (h.paid === 0) unpaid.push({ month: h.month, billed: h.billed });
    else if (h.paid < h.billed - 1)
      partlyPaid.push({ month: h.month, billed: h.billed, paid: h.paid });
    else if (h.paid > h.billed + 1)
      overpaid.push({ month: h.month, billed: h.billed, paid: h.paid });
    else paidInFull.push(h.month);
  }
  return ok(
    {
      monthsWithData: rows.length,
      paidInFull,
      partlyPaid,
      unpaid,
      overpaid,
      noPaymentShown,
    },
    ['history.billed', 'history.paid'],
    [
      'a blank payment cell means no payment is printed for that month',
      'an overpayment can cover an earlier unpaid month',
    ],
  );
}
