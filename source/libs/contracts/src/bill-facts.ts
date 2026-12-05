import { z } from 'zod';
import { isoDateSchema, isoMonthSchema, level1Schema } from './level1';

export const METER_KINDS = [
  'import',
  'export',
  'net',
  'peak',
  'offpeak',
  'single',
  'unknown',
] as const;

export const CHECK_IDS = [
  'readings_units',
  'charges_total',
  'taxes_total',
  'current_bill',
  'payable_within',
  'late_ge_within',
  'date_order',
  'month_vs_reading',
  'history_current',
] as const;

const num = z.number().finite();

export const meterRowSchema = z.object({
  kind: z.enum(METER_KINDS),
  previous: num.nullable(),
  current: num.nullable(),
  units: num.nullable(),
  multiplier: num.positive(),
});

export const historyMonthSchema = z.object({
  month: isoMonthSchema,
  units: num.nullable(),
  billed: num.nullable(),
  paid: num.nullable(),
  paidOn: isoDateSchema.nullable(),
});

export const latePaymentRowSchema = z.object({
  label: z.string(),
  amount: num,
  untilDate: isoDateSchema.nullable(),
});

export const validationCheckSchema = z.object({
  id: z.enum(CHECK_IDS),
  status: z.enum(['pass', 'fail', 'skipped']),
  fields: z.array(z.string()),
  detail: z.string(),
});

export const validationReportSchema = z.object({
  checks: z.array(validationCheckSchema),
  flaggedFields: z.array(z.string()),
  rereadPerformed: z.boolean(),
});

export const billFactsSchema = z.object({
  billId: z.string().min(1),
  imageSha256: z.string().regex(/^[a-f0-9]{64}$/),
  level1: level1Schema,
  meters: z.array(meterRowSchema),
  history: z.array(historyMonthSchema),
  latePayment: z.array(latePaymentRowSchema),
  fuelAdjustment: z.object({
    amount: num.nullable(),
    referenceMonth: isoMonthSchema.nullable(),
  }),
  netMetering: z.object({
    isNetMetered: z.boolean().nullable(),
    indicators: z.array(z.string()),
  }),
  printedSplit: z.object({ energyPct: num, taxPct: num }).nullable(),
  monthsBilled: num.int().positive().nullable(),
  validation: validationReportSchema,
});

export type MeterKind = (typeof METER_KINDS)[number];
export type CheckId = (typeof CHECK_IDS)[number];
export type MeterRow = z.infer<typeof meterRowSchema>;
export type HistoryMonth = z.infer<typeof historyMonthSchema>;
export type LatePaymentRow = z.infer<typeof latePaymentRowSchema>;
export type ValidationCheck = z.infer<typeof validationCheckSchema>;
export type ValidationReport = z.infer<typeof validationReportSchema>;
export type BillFacts = z.infer<typeof billFactsSchema>;
