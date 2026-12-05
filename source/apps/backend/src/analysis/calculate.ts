import { missing, ok, r2, type Result } from './common';

export const CALC_OPS = [
  'add',
  'subtract',
  'multiply',
  'divide',
  'mean',
  'percent',
  'percent_change',
] as const;
export type CalcOp = (typeof CALC_OPS)[number];

/** Arithmetic on numbers only (no expression strings, so nothing to inject). */
export function calculate(args: {
  op: CalcOp;
  values: number[];
}): Result<{ result: number }> {
  const v = args.values;
  if (!v.length || v.some((x) => !Number.isFinite(x)))
    return missing(['finite input values']);
  const [a, b] = v;
  const needTwo = ['divide', 'percent', 'percent_change', 'subtract'].includes(
    args.op,
  );
  if (needTwo && v.length < 2) return missing(['two values']);
  let result: number;
  switch (args.op) {
    case 'add':
      result = v.reduce((s, x) => s + x, 0);
      break;
    case 'subtract':
      result = v.slice(1).reduce((s, x) => s - x, a);
      break;
    case 'multiply':
      result = v.reduce((s, x) => s * x, 1);
      break;
    case 'mean':
      result = v.reduce((s, x) => s + x, 0) / v.length;
      break;
    case 'divide':
      if (b === 0) return missing(['a non-zero divisor']);
      result = a / b;
      break;
    case 'percent':
      if (b === 0) return missing(['a non-zero base']);
      result = (a / b) * 100;
      break;
    case 'percent_change':
      if (a === 0) return missing(['a non-zero starting value']);
      result = ((b - a) / Math.abs(a)) * 100;
      break;
  }
  return ok({ result: r2(result) });
}
