import { z } from 'zod';
import { CHARGE_TYPES, METER_KINDS, TAX_TYPES } from '@bill-reader/contracts';

/** Level 1 scalar fields the model transcribes as printed text. */
export const SCALAR_FIELDS = [
  'tariff',
  'sanctioned_load_kw',
  'bill_month',
  'reading_date',
  'issue_date',
  'due_date',
  'previous_reading',
  'current_reading',
  'units_consumed',
  'total_charges',
  'total_taxes',
  'current_bill',
  'arrears',
  'payable_within_due_date',
  'payable_after_due_date',
] as const;
export type ScalarField = (typeof SCALAR_FIELDS)[number];

const text = z.string().nullable();

const printedValue = z
  .object({
    raw: text.describe(
      'Value exactly as printed, or null if not printed/blank/covered/unreadable',
    ),
    evidence: text.describe(
      'The printed label and value as seen, e.g. "Due Date 21 Apr 2026"',
    ),
  })
  .describe('A printed value with its evidence');

const lineItem = z.object({
  label: z.string().describe('Line label as printed (English part)'),
  raw: z.string().describe('Amount as printed, keep CR / minus / brackets'),
  section: text.describe('Heading of the section the line is printed under'),
});

export const transcriptionSchema = z.object({
  isElectricityBill: z
    .boolean()
    .describe('True only for a KE / LESCO / IESCO electricity bill'),
  providerPrinted: text.describe(
    'Company name as printed, e.g. "LAHORE ELECTRIC SUPPLY COMPANY"',
  ),
  fields: z.object(
    Object.fromEntries(SCALAR_FIELDS.map((f) => [f, printedValue])) as Record<
      ScalarField,
      typeof printedValue
    >,
  ),
  charges: z.array(lineItem.extend({ suggestedType: z.enum(CHARGE_TYPES) })),
  taxes: z.array(lineItem.extend({ suggestedType: z.enum(TAX_TYPES) })),
  meters: z.array(
    z.object({
      kind: z.enum(METER_KINDS),
      previous: text,
      current: text,
      units: text,
      multiplier: text.describe('MF as printed, null if not printed'),
    }),
  ),
  history: z.array(
    z.object({
      month: z
        .string()
        .describe('Month as printed, e.g. "APR 25", "Sep25", "MAR 2026"'),
      units: text,
      billed: text,
      paid: text,
      paidOn: text.describe('Payment date as printed, null if not shown'),
    }),
  ),
  latePayment: z.array(
    z.object({
      label: z.string(),
      raw: z
        .string()
        .describe(
          'Total payable after the due date, or the surcharge if only that is printed',
        ),
      untilDate: text,
      isSurchargeOnly: z
        .boolean()
        .describe(
          'True when the amount is only the late surcharge, not the total payable',
        ),
    }),
  ),
  fuelAdjustment: z.object({
    raw: text.describe('FPA / FCA amount as printed'),
    referenceMonth: text.describe(
      'Month the adjustment relates to, as printed',
    ),
  }),
  netMetering: z.object({
    printedIndicator: text.describe(
      'Text that shows a net-metering / solar connection, verbatim',
    ),
  }),
  printedSplit: z
    .object({ energyPct: z.string(), taxPct: z.string() })
    .nullable()
    .describe('Energy vs tax percentage split if printed'),
  monthsBilled: text.describe('Number of months billed if printed, e.g. "2"'),
  notes: z
    .array(z.string())
    .describe('Short notes on anything unclear; no personal data'),
});
export type Transcription = z.infer<typeof transcriptionSchema>;

export const rereadSchema = z.object({
  fields: z.array(
    z.object({
      field: z.enum(SCALAR_FIELDS),
      raw: text,
      evidence: text,
    }),
  ),
  charges: transcriptionSchema.shape.charges
    .nullable()
    .describe('Full charge list if asked, else null'),
  taxes: transcriptionSchema.shape.taxes
    .nullable()
    .describe('Full tax list if asked, else null'),
});
export type Reread = z.infer<typeof rereadSchema>;
