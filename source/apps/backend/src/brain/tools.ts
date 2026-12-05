import { tool } from 'langchain';
import { z } from 'zod';
import type { BillFacts } from '@bill-reader/contracts';
import {
  CALC_OPS,
  SECTIONS,
  SHARE_PARTS,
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
} from '../analysis';

const metric = z
  .enum(['units', 'billed', 'paid'])
  .describe('units consumed, billed amount or paid amount');
const includeCurrent = z
  .boolean()
  .describe(
    'Include the current bill month. History tables often list 12 previous months plus the current one.',
  );
const month = z
  .string()
  .regex(/^\d{4}-\d{2}$/)
  .describe('YYYY-MM');
const periodSpec = z.union([
  z.enum(['summer', 'winter']),
  z.array(month).min(1),
]);

const json = (value: unknown) => JSON.stringify(value);

/** Deterministic tools bound to one bill. Every number the agent states must come from these or the facts. */
export function buildTools(facts: BillFacts) {
  return [
    tool(({ section }) => json(billSection(facts, section)), {
      name: 'get_bill_section',
      description:
        'Look up printed bill facts by section: summary, charges, taxes, dates, meters, latePayment (incl. extra amount if paid late), fuelAdjustment (FPA/FCA and its month), netMetering (solar indicators), history, validation (uncertain fields).',
      schema: z.object({ section: z.enum(SECTIONS) }),
    }),
    tool((args) => json(historyStats(facts, args)), {
      name: 'history_stats',
      description:
        'Count, sum, average, highest and lowest month of a history metric, optionally over a month range or the last N months.',
      schema: z.object({
        metric,
        includeCurrent,
        from: month.optional(),
        to: month.optional(),
        lastN: z.number().int().min(1).max(24).optional(),
      }),
    }),
    tool((args) => json(countMonths(facts, args)), {
      name: 'count_months',
      description:
        'Count months whose metric is above/below a threshold, listing them.',
      schema: z.object({
        metric,
        op: z.enum(['gt', 'gte', 'lt', 'lte']),
        threshold: z.number(),
        includeCurrent,
      }),
    }),
    tool((args) => json(comparePeriods(facts, args)), {
      name: 'compare_periods',
      description:
        'Compare units between two periods: "summer" (Jun-Aug), "winter" (Dec-Feb) or explicit month lists. Returns sums, averages and differences (a minus b).',
      schema: z.object({ a: periodSpec, b: periodSpec }),
    }),
    tool(() => json(sameMonthLastYear(facts)), {
      name: 'same_month_last_year',
      description: 'Current month units vs the same month one year earlier.',
      schema: z.object({}),
    }),
    tool((args) => json(trend(facts, args)), {
      name: 'trend',
      description: 'Direction and change of units over the last N months.',
      schema: z.object({
        lastN: z.number().int().min(2).max(13),
        includeCurrent,
      }),
    }),
    tool(() => json(forecastNextMonth(facts)), {
      name: 'forecast_next_month',
      description:
        'Estimate next month units by several methods (same month last year, 12-month and 3-month averages).',
      schema: z.object({}),
    }),
    tool(() => json(paymentSummary(facts)), {
      name: 'payment_summary',
      description:
        'Which months were paid in full, partly, not paid or overpaid, from the printed payment history.',
      schema: z.object({}),
    }),
    tool((args) => json(billShare(facts, args)), {
      name: 'bill_share',
      description:
        'Amount and percentage of the current bill for taxes, charges or one charge/tax type.',
      schema: z.object({ part: z.enum(SHARE_PARTS) }),
    }),
    tool((args) => json(estimateBillForUnits(facts, args)), {
      name: 'estimate_bill_for_units',
      description:
        "Estimate this month's bill for a different number of units, using this bill's own rates.",
      schema: z.object({ units: z.number().min(0).max(100_000) }),
    }),
    tool(() => json(annualSetAside(facts)), {
      name: 'annual_set_aside',
      description:
        'Estimate how much to set aside each month to spread the yearly electricity cost evenly.',
      schema: z.object({}),
    }),
    tool((args) => json(calculate(args)), {
      name: 'calculate',
      description:
        'Arithmetic on numbers: add, subtract (first minus the rest), multiply, divide (a/b), mean, percent (a as % of b), percent_change (from a to b).',
      schema: z.object({
        op: z.enum(CALC_OPS),
        values: z.array(z.number()).min(1).max(50),
      }),
    }),
  ];
}
