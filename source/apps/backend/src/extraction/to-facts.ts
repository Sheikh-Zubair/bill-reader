import {
  CHARGE_TYPES,
  TAX_TYPES,
  emptyLevel1,
  type BillFacts,
  type ChargeLine,
  type HistoryMonth,
  type Level1,
  type MeterRow,
  type Provider,
  type TaxLine,
} from '@bill-reader/contracts';
import { parseAmount, parseDate, parseMonth, parseNumber } from './normalise';
import type { ScalarField, Transcription } from './transcription.schema';

export function providerFromFileName(
  name: string | undefined,
): Provider | null {
  const prefix = name?.toUpperCase() ?? '';
  if (prefix.startsWith('KESC') || prefix.startsWith('KE_')) return 'KE';
  if (prefix.startsWith('LESCO')) return 'LESCO';
  if (prefix.startsWith('IESCO')) return 'IESCO';
  return null;
}

export function providerFromPrinted(printed: string | null): Provider | null {
  if (!printed) return null;
  if (/k[\s-]?electric|karachi|\bKE\b|\bKESC\b/i.test(printed)) return 'KE';
  if (/lahore|\bLESCO\b/i.test(printed)) return 'LESCO';
  if (/islamabad|\bIESCO\b/i.test(printed)) return 'IESCO';
  return null;
}

/** Raw text of a scalar field, or null when the model gave no evidence for it. */
function rawOf(t: Transcription, field: ScalarField): string | null {
  const f = t.fields[field];
  return f.raw && f.evidence?.trim() ? f.raw : null;
}

function lines<T extends string>(
  items: { raw: string; suggestedType: string }[],
  allowed: readonly T[],
  fallback: T,
): { type: T; amount: number }[] {
  const out: { type: T; amount: number }[] = [];
  for (const item of items) {
    const amount = parseAmount(item.raw);
    if (amount === null || amount === 0) continue;
    const type = (allowed as readonly string[]).includes(item.suggestedType)
      ? (item.suggestedType as T)
      : fallback;
    out.push({ type, amount });
  }
  return out;
}

function meters(t: Transcription): MeterRow[] {
  return t.meters.map((m) => ({
    kind: m.kind,
    previous: parseNumber(m.previous),
    current: parseNumber(m.current),
    units: parseNumber(m.units),
    multiplier: parseNumber(m.multiplier) || 1,
  }));
}

function history(t: Transcription): HistoryMonth[] {
  // Units and payments are often printed in separate tables, so rows for one month are merged.
  const byMonth = new Map<string, HistoryMonth>();
  for (const row of t.history) {
    const month = parseMonth(row.month);
    if (!month) continue;
    const next: HistoryMonth = {
      month,
      units: parseNumber(row.units),
      billed: parseAmount(row.billed),
      paid: parseAmount(row.paid),
      paidOn: parseDate(row.paidOn),
    };
    const prev = byMonth.get(month);
    byMonth.set(
      month,
      prev
        ? {
            month,
            units: prev.units ?? next.units,
            billed: prev.billed ?? next.billed,
            paid: prev.paid ?? next.paid,
            paidOn: prev.paidOn ?? next.paidOn,
          }
        : next,
    );
  }
  return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
}

function pct(raw: string): number | null {
  return parseAmount(raw.replace('%', ''));
}

/** Deterministic mapping from the model's transcription to normalised facts (validation added later). */
export function toFacts(
  t: Transcription,
  ids: { billId: string; imageSha256: string; providerHint: Provider | null },
): Omit<BillFacts, 'validation'> {
  const level1: Level1 = emptyLevel1();
  level1.provider = providerFromPrinted(t.providerPrinted) ?? ids.providerHint;
  level1.tariff = rawOf(t, 'tariff')?.trim() || null;
  level1.sanctioned_load_kw = parseNumber(rawOf(t, 'sanctioned_load_kw'));
  level1.bill_month = parseMonth(rawOf(t, 'bill_month'));
  level1.reading_date = parseDate(rawOf(t, 'reading_date'));
  level1.issue_date = parseDate(rawOf(t, 'issue_date'));
  level1.due_date = parseDate(rawOf(t, 'due_date'));
  level1.previous_reading = parseNumber(rawOf(t, 'previous_reading'));
  level1.current_reading = parseNumber(rawOf(t, 'current_reading'));
  level1.units_consumed = parseNumber(rawOf(t, 'units_consumed'));
  level1.charges = lines<ChargeLine['type']>(
    t.charges,
    CHARGE_TYPES,
    'other',
  ).map((c) =>
    c.type === 'subsidy' ? { ...c, amount: -Math.abs(c.amount) } : c,
  );
  level1.total_charges = parseAmount(rawOf(t, 'total_charges'));
  level1.taxes = lines<TaxLine['type']>(t.taxes, TAX_TYPES, 'other_tax');
  level1.total_taxes = parseAmount(rawOf(t, 'total_taxes'));
  level1.current_bill = parseAmount(rawOf(t, 'current_bill'));
  level1.arrears = parseAmount(rawOf(t, 'arrears'));
  level1.payable_within_due_date = parseAmount(
    rawOf(t, 'payable_within_due_date'),
  );

  const latePayment = t.latePayment
    .map((r) => ({
      label: r.label,
      amount: parseAmount(r.raw),
      untilDate: parseDate(r.untilDate),
      surchargeOnly: r.isSurchargeOnly,
    }))
    .filter((r): r is typeof r & { amount: number } => r.amount !== null);
  const lateTotals = latePayment
    .filter((r) => !r.surchargeOnly)
    .map((r) => r.amount);
  const printedAfter = parseAmount(rawOf(t, 'payable_after_due_date'));
  const candidates = [
    ...lateTotals,
    ...(printedAfter === null ? [] : [printedAfter]),
  ];
  level1.payable_after_due_date = candidates.length
    ? Math.max(...candidates)
    : null;

  const meterRows = meters(t);
  const withReadings = meterRows.filter(
    (m) => m.previous !== null && m.current !== null,
  );
  if (withReadings.length > 1) {
    // Several meters: only keep readings when exactly one row matches the billed units.
    const match = withReadings.filter(
      (m) => m.units !== null && m.units === level1.units_consumed,
    );
    level1.previous_reading = match.length === 1 ? match[0].previous : null;
    level1.current_reading = match.length === 1 ? match[0].current : null;
  }

  const hist = history(t);
  const indicators: string[] = [];
  if (t.netMetering.printedIndicator?.trim())
    indicators.push(t.netMetering.printedIndicator.trim());
  if (meterRows.some((m) => m.kind === 'export' || m.kind === 'import'))
    indicators.push('Import/export meter rows');
  if (hist.some((h) => h.units !== null && h.units < 0))
    indicators.push('Negative units in billing history');

  const split = t.printedSplit;
  const energyPct = split ? pct(split.energyPct) : null;
  const taxPct = split ? pct(split.taxPct) : null;
  const monthsBilled = parseNumber(t.monthsBilled);

  return {
    billId: ids.billId,
    imageSha256: ids.imageSha256,
    level1,
    meters: meterRows,
    history: hist,
    latePayment: latePayment.map(({ label, amount, untilDate }) => ({
      label,
      amount,
      untilDate,
    })),
    fuelAdjustment: {
      amount: parseAmount(t.fuelAdjustment.raw),
      referenceMonth: parseMonth(t.fuelAdjustment.referenceMonth),
    },
    netMetering: { isNetMetered: indicators.length ? true : null, indicators },
    printedSplit:
      energyPct !== null && taxPct !== null ? { energyPct, taxPct } : null,
    monthsBilled:
      monthsBilled && Number.isInteger(monthsBilled) && monthsBilled > 0
        ? monthsBilled
        : null,
  };
}
