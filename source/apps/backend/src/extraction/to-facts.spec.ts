import {
  factsFor,
  loadFakeTranscription,
  loadReference,
  makeTranscription,
} from '../../test/helpers';
import { providerFromFileName, providerFromPrinted, toFacts } from './to-facts';

const ids = { billId: 'X', imageSha256: 'a'.repeat(64), providerHint: null };

describe('toFacts', () => {
  it('maps KESC_0008 to the hand-verified Level 1 reference', () => {
    const facts = toFacts(loadFakeTranscription('KESC_0008'), {
      ...ids,
      providerHint: 'KE',
    });
    expect(facts.level1).toEqual(loadReference('KESC_0008').level1);
  });

  it('skips zero and blank lines but keeps repeated types', () => {
    const facts = toFacts(
      makeTranscription(
        {},
        {
          charges: [
            {
              label: 'Variable 1',
              raw: '1,054.00',
              section: null,
              suggestedType: 'energy',
            },
            {
              label: 'Variable 2',
              raw: '663.51',
              section: null,
              suggestedType: 'energy',
            },
            {
              label: 'Meter Rent',
              raw: '0.00',
              section: null,
              suggestedType: 'meter_rent',
            },
            { label: 'TV', raw: '', section: null, suggestedType: 'other' },
          ],
        },
      ),
      ids,
    );
    expect(facts.level1.charges).toEqual([
      { type: 'energy', amount: 1054 },
      { type: 'energy', amount: 663.51 },
    ]);
  });

  it('records subsidies as negative', () => {
    const facts = toFacts(
      makeTranscription(
        {},
        {
          charges: [
            {
              label: 'Subsidies',
              raw: '3332',
              section: null,
              suggestedType: 'subsidy',
            },
          ],
        },
      ),
      ids,
    );
    expect(facts.level1.charges).toEqual([{ type: 'subsidy', amount: -3332 }]);
  });

  it('keeps a combined tax amount as total with an empty list', () => {
    const facts = toFacts(makeTranscription({ total_taxes: '1,723.51' }), ids);
    expect(facts.level1.taxes).toEqual([]);
    expect(facts.level1.total_taxes).toBe(1723.51);
  });

  it('uses the highest late payable amount and ignores surcharge-only rows', () => {
    const facts = toFacts(
      makeTranscription(
        { payable_after_due_date: '45088' },
        {
          latePayment: [
            {
              label: 'L.P surcharge',
              raw: '351',
              untilDate: null,
              isSurchargeOnly: true,
            },
            {
              label: 'Upto 14/09/26',
              raw: '45088',
              untilDate: '14/09/26',
              isSurchargeOnly: false,
            },
            {
              label: 'After 14/09/26',
              raw: '45263',
              untilDate: null,
              isSurchargeOnly: false,
            },
          ],
        },
      ),
      ids,
    );
    expect(facts.level1.payable_after_due_date).toBe(45263);
    expect(facts.latePayment).toHaveLength(3);
  });

  it('returns null for values without evidence', () => {
    const t = makeTranscription({ tariff: 'A1-R' });
    t.fields.tariff.evidence = null;
    expect(toFacts(t, ids).level1.tariff).toBeNull();
  });

  it('maps credits to negative values', () => {
    const facts = toFacts(
      makeTranscription({
        payable_within_due_date: '54770CR',
        arrears: '-75496',
      }),
      ids,
    );
    expect(facts.level1.payable_within_due_date).toBe(-54770);
    expect(facts.level1.arrears).toBe(-75496);
  });

  it('nulls readings on multi-meter bills unless one row matches the billed units', () => {
    const meters = [
      {
        kind: 'import' as const,
        previous: '11561',
        current: '12578',
        units: '1,017',
        multiplier: '1',
      },
      {
        kind: 'export' as const,
        previous: '3260',
        current: '3562',
        units: '302',
        multiplier: '1',
      },
    ];
    const ambiguous = toFacts(
      makeTranscription(
        { previous_reading: '11561', current_reading: '12578' },
        { meters },
      ),
      ids,
    );
    expect(ambiguous.level1.previous_reading).toBeNull();
    expect(ambiguous.netMetering.isNetMetered).toBe(true);

    const matched = toFacts(
      makeTranscription({ units_consumed: '302' }, { meters }),
      ids,
    );
    expect(matched.level1.previous_reading).toBe(3260);
    expect(matched.level1.current_reading).toBe(3562);
  });

  it('records months billed without changing printed Level 1 values', () => {
    const facts = toFacts(
      makeTranscription(
        { units_consumed: '420', current_bill: '9,000' },
        { monthsBilled: '2' },
      ),
      ids,
    );
    expect(facts.monthsBilled).toBe(2);
    expect(facts.level1.units_consumed).toBe(420);
    expect(facts.level1.current_bill).toBe(9000);
  });

  it('parses, dedupes and sorts history', () => {
    const facts = toFacts(
      makeTranscription(
        {},
        {
          history: [
            {
              month: 'MAR 26',
              units: '115',
              billed: '2,577.31',
              paid: '2,577',
              paidOn: '16 Mar 2026',
            },
            {
              month: 'JAN 26',
              units: '96',
              billed: null,
              paid: null,
              paidOn: null,
            },
            {
              month: 'MAR 26',
              units: '999',
              billed: null,
              paid: null,
              paidOn: null,
            },
            {
              month: 'Total',
              units: '1',
              billed: null,
              paid: null,
              paidOn: null,
            },
          ],
        },
      ),
      ids,
    );
    expect(facts.history.map((h) => [h.month, h.units])).toEqual([
      ['2026-01', 96],
      ['2026-03', 115],
    ]);
    expect(facts.history[1]).toMatchObject({
      billed: 2577.31,
      paid: 2577,
      paidOn: '2026-03-16',
    });
  });

  it('merges units and payment rows printed in separate tables', () => {
    const facts = toFacts(
      makeTranscription(
        {},
        {
          history: [
            {
              month: 'Mar 2026',
              units: '115',
              billed: null,
              paid: null,
              paidOn: null,
            },
            {
              month: '03/26',
              units: null,
              billed: '2,577.31',
              paid: '2577.00',
              paidOn: '16-Mar-26',
            },
          ],
        },
      ),
      ids,
    );
    expect(facts.history).toEqual([
      {
        month: '2026-03',
        units: 115,
        billed: 2577.31,
        paid: 2577,
        paidOn: '2026-03-16',
      },
    ]);
  });

  it('detects net metering from negative history units', () => {
    const facts = factsFor('KESC_0008');
    expect(facts.netMetering.isNetMetered).toBeNull();
    const t = makeTranscription(
      {},
      {
        history: [
          {
            month: 'JUN 26',
            units: '-152',
            billed: null,
            paid: null,
            paidOn: null,
          },
        ],
      },
    );
    expect(toFacts(t, ids).netMetering.isNetMetered).toBe(true);
  });

  it('reads the printed tax split and fuel adjustment month', () => {
    const facts = factsFor('KESC_0008');
    expect(facts.printedSplit).toEqual({ energyPct: 83.39, taxPct: 16.61 });
    expect(facts.fuelAdjustment).toEqual({
      amount: 125.27,
      referenceMonth: '2026-02',
    });
  });
});

describe('provider detection', () => {
  it.each([
    ['KESC_0002.png', 'KE'],
    ['LESCO_0001.png', 'LESCO'],
    ['iesco_0003.jpg', 'IESCO'],
    ['photo.jpg', null],
  ])('%s → %s', (name, provider) => {
    expect(providerFromFileName(name)).toBe(provider);
  });

  it('prefers the printed company name', () => {
    expect(providerFromPrinted('LAHORE ELECTRIC SUPPLY COMPANY')).toBe('LESCO');
    expect(providerFromPrinted('ISLAMABAD ELECTRIC SUPPLY COMPANY')).toBe(
      'IESCO',
    );
    expect(providerFromPrinted('K-Electric')).toBe('KE');
    expect(providerFromPrinted('MULTAN ELECTRIC POWER COMPANY')).toBeNull();
  });
});
