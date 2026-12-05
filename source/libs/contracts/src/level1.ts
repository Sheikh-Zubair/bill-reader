import { z } from 'zod';

export const PROVIDERS = ['KE', 'LESCO', 'IESCO'] as const;
export const CHARGE_TYPES = [
  'energy',
  'fixed',
  'fpa',
  'quarterly_adjustment',
  'surcharge',
  'meter_rent',
  'subsidy',
  'other',
] as const;
export const TAX_TYPES = [
  'gst',
  'electricity_duty',
  'income_tax',
  'municipal_tax',
  'other_tax',
] as const;

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const isoMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const amount = z.number().finite();

export const chargeLineSchema = z.object({
  type: z.enum(CHARGE_TYPES),
  amount,
});
export const taxLineSchema = z.object({ type: z.enum(TAX_TYPES), amount });

// Key order is the official order from guide §5.1 and is preserved on serialisation.
export const level1Schema = z.object({
  provider: z.enum(PROVIDERS).nullable(),
  tariff: z.string().min(1).nullable(),
  sanctioned_load_kw: z.number().finite().nonnegative().nullable(),
  bill_month: isoMonthSchema.nullable(),
  reading_date: isoDateSchema.nullable(),
  issue_date: isoDateSchema.nullable(),
  due_date: isoDateSchema.nullable(),
  previous_reading: z.number().finite().nullable(),
  current_reading: z.number().finite().nullable(),
  units_consumed: z.number().finite().nullable(),
  charges: z.array(chargeLineSchema),
  total_charges: amount.nullable(),
  taxes: z.array(taxLineSchema),
  total_taxes: amount.nullable(),
  current_bill: amount.nullable(),
  arrears: amount.nullable(),
  payable_within_due_date: amount.nullable(),
  payable_after_due_date: amount.nullable(),
});

export type Provider = (typeof PROVIDERS)[number];
export type ChargeType = (typeof CHARGE_TYPES)[number];
export type TaxType = (typeof TAX_TYPES)[number];
export type ChargeLine = z.infer<typeof chargeLineSchema>;
export type TaxLine = z.infer<typeof taxLineSchema>;
export type Level1 = z.infer<typeof level1Schema>;

export const LEVEL1_KEYS = Object.keys(level1Schema.shape) as (keyof Level1)[];

export function emptyLevel1(): Level1 {
  return {
    provider: null,
    tariff: null,
    sanctioned_load_kw: null,
    bill_month: null,
    reading_date: null,
    issue_date: null,
    due_date: null,
    previous_reading: null,
    current_reading: null,
    units_consumed: null,
    charges: [],
    total_charges: null,
    taxes: [],
    total_taxes: null,
    current_bill: null,
    arrears: null,
    payable_within_due_date: null,
    payable_after_due_date: null,
  };
}

/** Single-line JSON in the official key order. */
export function serializeLevel1(level1: Level1): string {
  const ordered: Record<string, unknown> = {};
  for (const key of LEVEL1_KEYS) ordered[key] = level1[key];
  return JSON.stringify(ordered);
}
