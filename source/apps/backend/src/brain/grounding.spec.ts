import {
  collectNumbers,
  internalNames,
  numbersIn,
  ungroundedNumbers,
} from './grounding';

describe('internalNames', () => {
  it('finds field and tool names', () => {
    expect(
      internalNames(
        'The netMetering section shows isNetMetered is null (get_bill_section, units_consumed).',
      ),
    ).toEqual([
      'netMetering',
      'isNetMetered',
      'null',
      'get_bill_section',
      'units_consumed',
    ]);
  });

  it('passes plain answers', () => {
    expect(
      internalNames(
        'This is a standard connection: one meter, 371 units, no export units printed.',
      ),
    ).toEqual([]);
  });
});

describe('numbersIn', () => {
  it('reads money, units and percentages with separators', () => {
    expect(
      numbersIn('PKR 3,430.24 for 151 units (16.6%), credit -54,770').map(
        (t) => t.value,
      ),
    ).toEqual([3430.24, 151, 16.6, -54770]);
  });

  it('ignores dates, months and years', () => {
    expect(
      numbersIn(
        'Due 21 Apr 2026 (2026-04-21); July 2025 and Aug-26; paid on 16/03/2026 in 2025',
      ).map((t) => t.value),
    ).toEqual([]);
  });
});

describe('ungroundedNumbers', () => {
  const pool = collectNumbers({
    current: 3430.24,
    taxes: 569.62,
    pct: 16.61,
    units: [239, 203],
    credit: -54770,
  });

  it('accepts numbers from the pool, rounded as displayed', () => {
    expect(
      ungroundedNumbers(
        'Taxes are PKR 569.62 of PKR 3,430.24, about 16.6% (or 17%).',
        pool,
      ),
    ).toEqual([]);
    expect(ungroundedNumbers('You have a credit of PKR 54,770.', pool)).toEqual(
      [],
    );
    expect(
      ungroundedNumbers('Months: July 2025 (239) and August 2025 (203).', pool),
    ).toEqual([]);
  });

  it('ignores small counts', () => {
    expect(
      ungroundedNumbers('Two of the 12 months, over the last 3 months.', pool),
    ).toEqual([]);
  });

  it('flags invented numbers', () => {
    expect(
      ungroundedNumbers('Your bill is PKR 3,500 and you used 180 units.', pool),
    ).toEqual(['3,500', '180']);
  });

  it('collects numbers from nested JSON strings', () => {
    expect(collectNumbers({ a: 'value 12.5', b: [{ c: 7 }] })).toEqual([
      12.5, 7,
    ]);
  });
});
