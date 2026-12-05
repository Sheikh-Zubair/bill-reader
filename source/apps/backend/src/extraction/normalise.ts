const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function toAsciiDigits(s: string): string {
  return s
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * Printed amount → number. Credits ("CR", leading/trailing minus, brackets) become negative.
 * Anything that is not clearly a single number returns null.
 */
export function parseAmount(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  let s = toAsciiDigits(raw).trim();
  if (!s) return null;
  let negative = false;
  if (/\bCR\.?$/i.test(s) || /\d\s*CR\b/i.test(s)) {
    negative = true;
    s = s.replace(/\s*CR\.?\b/i, '');
  }
  s = s
    .replace(/\b(rs|pkr)\.?/gi, '')
    .replace(/\/-$/, '')
    .replace(/[,\s]/g, '');
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (/^[-−–]/.test(s)) {
    negative = !negative;
    s = s.slice(1);
  } else if (/\d[-−–]$/.test(s)) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const value = Number(s);
  return negative && value !== 0 ? -value : value;
}

/** Like parseAmount but also accepts trailing unit labels ("151 Units", "3 kW"). */
export function parseNumber(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  return parseAmount(raw.replace(/\b(units?|kwh|kw|k\.w)\.?\s*$/i, ''));
}

function monthIndex(token: string): number | null {
  const i = MONTHS.indexOf(token.slice(0, 3).toLowerCase());
  return i === -1 ? null : i + 1;
}

function fullYear(y: string): number {
  return y.length === 2 ? 2000 + Number(y) : Number(y);
}

function iso(y: number, m: number, d?: number): string | null {
  if (m < 1 || m > 12 || y < 2000 || y > 2100) return null;
  const mm = String(m).padStart(2, '0');
  if (d === undefined) return `${y}-${mm}`;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${mm}-${String(d).padStart(2, '0')}`;
}

/** Printed date → YYYY-MM-DD (day-first for numeric dates, as printed on Pakistani bills). */
export function parseDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = toAsciiDigits(raw).trim().replace(/\s+/g, ' ');
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(
    /^(\d{1,2})(?:st|nd|rd|th)?[\s\-./]+([A-Za-z]{3,9})\.?[\s\-./,]+(\d{2}|\d{4})$/,
  );
  if (m) {
    const month = monthIndex(m[2]);
    return month ? iso(fullYear(m[3]), month, +m[1]) : null;
  }
  m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/);
  if (m) {
    const month = monthIndex(m[1]);
    return month ? iso(+m[3], month, +m[2]) : null;
  }
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) return iso(fullYear(m[3]), +m[2], +m[1]);
  return null;
}

/** Printed billing/history month → YYYY-MM. */
export function parseMonth(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = toAsciiDigits(raw).trim().replace(/\s+/g, ' ');
  let m = s.match(/^(\d{4})-(\d{2})$/);
  if (m) return iso(+m[1], +m[2]);
  m = s.match(/^([A-Za-z]{3,9})\.?[\s\-'/,]*(\d{2}|\d{4})$/);
  if (m) {
    const month = monthIndex(m[1]);
    return month ? iso(fullYear(m[2]), month) : null;
  }
  m = s.match(/^(\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) return iso(fullYear(m[2]), +m[1]);
  return null;
}

/** "2025-07" → "July 2025" */
export function formatMonth(isoMonth: string): string {
  const [y, m] = isoMonth.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}
