import { LEVEL1_KEYS, type Level1 } from '@bill-reader/contracts';

export type FieldResult = {
  correct: string[];
  mismatches: { field: string; expected: unknown; actual: unknown }[];
  /** Non-null values where the reference is null. Counted as invented. */
  invented: string[];
  /** Null values where the reference has a value. */
  missing: string[];
  uncertainSkipped: string[];
};

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Field-by-field comparison of an extraction against a hand-verified reference. */
export function compareLevel1(
  actual: Level1,
  expected: Level1,
  uncertain: string[] = [],
): FieldResult {
  const r: FieldResult = {
    correct: [],
    mismatches: [],
    invented: [],
    missing: [],
    uncertainSkipped: [],
  };
  for (const key of LEVEL1_KEYS) {
    const a = actual[key];
    const e = expected[key];
    if (uncertain.includes(key)) {
      r.uncertainSkipped.push(key);
    } else if (same(a, e)) {
      r.correct.push(key);
    } else if (e === null && a !== null) {
      r.invented.push(key);
    } else if (a === null && e !== null) {
      r.missing.push(key);
    } else {
      r.mismatches.push({ field: key, expected: e, actual: a });
    }
  }
  return r;
}
