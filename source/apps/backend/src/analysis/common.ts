import type { BillFacts } from '@bill-reader/contracts';

export type Ok<T> = {
  available: true;
  value: T;
  inputsUsed: string[];
  notes: string[];
};
export type Missing = { available: false; missing: string[]; notes: string[] };
export type Result<T> = Ok<T> | Missing;

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const ok = <T>(
  value: T,
  inputsUsed: string[] = [],
  notes: string[] = [],
): Ok<T> => ({
  available: true,
  value,
  inputsUsed,
  notes,
});
export const missing = (what: string[], notes: string[] = []): Missing => ({
  available: false,
  missing: what,
  notes,
});

export function addMonths(isoMonth: string, n: number): string {
  const [y, m] = isoMonth.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export type Metric = 'units' | 'billed' | 'paid';
export type Point = { month: string; value: number };

/**
 * Monthly series from the history table. The current bill month comes from the history row if printed,
 * otherwise from the bill itself (units only).
 */
export function series(
  facts: BillFacts,
  metric: Metric,
  includeCurrent: boolean,
): Point[] {
  const current = facts.level1.bill_month;
  const points = facts.history
    .filter(
      (h) => h[metric] !== null && (includeCurrent || h.month !== current),
    )
    .map((h) => ({ month: h.month, value: h[metric] as number }));
  if (
    includeCurrent &&
    current &&
    metric === 'units' &&
    facts.level1.units_consumed !== null
  ) {
    if (!points.some((p) => p.month === current))
      points.push({ month: current, value: facts.level1.units_consumed });
  }
  return points.sort((a, b) => a.month.localeCompare(b.month));
}
