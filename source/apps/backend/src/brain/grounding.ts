const MONTH =
  '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const DATE_PATTERNS = [
  /\b\d{4}-\d{2}(?:-\d{2})?\b/g,
  /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g,
  new RegExp(
    `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\s*,?\\s*(?:\\d{4}|\\d{2})?\\b`,
    'gi',
  ),
  new RegExp(`\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?,\\s*\\d{4}\\b`, 'gi'),
  new RegExp(`\\b${MONTH}[\\s'-]*(?:\\d{4}|\\d{2})\\b`, 'gi'),
  /\b(?:19|20)\d{2}\b/g,
];
const NUMBER = /-?\d[\d,]*(?:\.\d+)?/g;
// Field and tool names from the facts schema that must not reach a customer.
const JARGON =
  /\b(?:null|undefined|is[A-Z]\w+|[a-z]+[A-Z]\w*|[a-z]+_[a-z_]+|level1|get_\w+)\b/g;

export function internalNames(answer: string): string[] {
  return [...new Set(answer.match(JARGON) ?? [])];
}
// Small whole numbers are counts in prose ("3 months", "12 months"); they are not checked.
const SMALL_INT_MAX = 12;

export type NumberToken = { text: string; value: number; decimals: number };

export function numbersIn(text: string): NumberToken[] {
  let s = text;
  for (const p of DATE_PATTERNS) s = s.replace(p, ' ');
  return [...s.matchAll(NUMBER)].map((m) => {
    const raw = m[0].replace(/,/g, '');
    return {
      text: m[0],
      value: Number(raw),
      decimals: raw.split('.')[1]?.length ?? 0,
    };
  });
}

/** Every finite number found anywhere in a JSON-like value or text. */
export function collectNumbers(input: unknown, into: number[] = []): number[] {
  if (typeof input === 'number' && Number.isFinite(input)) into.push(input);
  else if (typeof input === 'string')
    numbersIn(input).forEach((t) => into.push(t.value));
  else if (Array.isArray(input)) input.forEach((x) => collectNumbers(x, into));
  else if (input && typeof input === 'object')
    Object.values(input).forEach((x) => collectNumbers(x, into));
  return into;
}

/** Numbers in an answer that cannot be traced to the bill facts, tool results or the question. */
export function ungroundedNumbers(answer: string, pool: number[]): string[] {
  const values = pool.map(Math.abs);
  return numbersIn(answer)
    .filter(
      (t) => !(Number.isInteger(t.value) && Math.abs(t.value) <= SMALL_INT_MAX),
    )
    .filter((t) => {
      const v = Math.abs(t.value);
      // Allow the shown precision: "16.6" matches 16.61, "3,430" matches 3430.24.
      const tolerance = 0.5 * 10 ** -t.decimals + 0.01;
      return !values.some((p) => Math.abs(p - v) <= tolerance);
    })
    .map((t) => t.text);
}
