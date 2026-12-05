export const NOT_SHOWN = 'Not shown on bill';

const money = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** "PKR 3,430.24"; credits keep a minus sign and a "CR" marker. */
export function formatPkr(value: number | null | undefined): string {
  if (value === null || value === undefined) return NOT_SHOWN;
  const text = `PKR ${money.format(Math.abs(value))}`;
  return value < 0 ? `−${text} CR` : text;
}

export function formatNumber(
  value: number | null | undefined,
  unit = '',
): string {
  if (value === null || value === undefined) return NOT_SHOWN;
  return `${integer.format(value)}${unit ? ` ${unit}` : ''}`;
}

/** "2026-04" → "Apr 2026" */
export function formatMonth(value: string | null | undefined): string {
  if (!value) return NOT_SHOWN;
  const [y, m] = value.split('-').map(Number);
  return MONTHS[m - 1] ? `${MONTHS[m - 1]} ${y}` : value;
}

/** "2026-04-21" → "21 Apr 2026" */
export function formatDate(value: string | null | undefined): string {
  if (!value) return NOT_SHOWN;
  const [y, m, d] = value.split('-').map(Number);
  return MONTHS[m - 1] ? `${d} ${MONTHS[m - 1]} ${y}` : value;
}

/** Whole days from `today` until an ISO date (negative when past). */
export function daysUntil(isoDate: string, today = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - now) / 86_400_000);
}

export function humanize(type: string): string {
  const special: Record<string, string> = {
    fpa: 'Fuel price adjustment',
    gst: 'Sales tax (GST)',
    quarterly_adjustment: 'Quarterly adjustment',
    meter_rent: 'Meter rent',
    electricity_duty: 'Electricity duty',
    income_tax: 'Income tax',
    municipal_tax: 'Municipal tax',
    other_tax: 'Other tax',
  };
  return (
    special[type] ??
    type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' ')
  );
}
