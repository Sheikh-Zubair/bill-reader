import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BillFacts, Provider } from '@bill-reader/contracts';
import {
  SCALAR_FIELDS,
  transcriptionSchema,
  type Transcription,
} from '../src/extraction/transcription.schema';
import { toFacts } from '../src/extraction/to-facts';
import { buildReport, validateFacts } from '../src/extraction/validators';

export const FIXTURES = join(__dirname, 'fixtures');

type FieldOverrides = Partial<
  Record<(typeof SCALAR_FIELDS)[number], string | null>
>;

/** Transcription with every field empty, plus printed values given as `field: raw`. */
export function makeTranscription(
  fields: FieldOverrides = {},
  rest: Partial<Omit<Transcription, 'fields'>> = {},
): Transcription {
  const f = Object.fromEntries(
    SCALAR_FIELDS.map((k) => {
      const raw = fields[k] ?? null;
      return [k, { raw, evidence: raw === null ? null : `${k} ${raw}` }];
    }),
  ) as Transcription['fields'];
  return transcriptionSchema.parse({
    isElectricityBill: true,
    providerPrinted: null,
    fields: f,
    charges: [],
    taxes: [],
    meters: [],
    history: [],
    latePayment: [],
    fuelAdjustment: { raw: null, referenceMonth: null },
    netMetering: { printedIndicator: null },
    printedSplit: null,
    monthsBilled: null,
    notes: [],
    ...rest,
  });
}

export function loadFakeTranscription(billId: string): Transcription {
  const json = JSON.parse(
    readFileSync(join(FIXTURES, 'fake-ai', `${billId}.json`), 'utf8'),
  );
  return transcriptionSchema.parse(json.transcription);
}

/** Full BillFacts for a training bill, built from its recorded transcription. */
export function factsFor(
  billId: string,
  provider: Provider | null = null,
): BillFacts {
  const base = toFacts(loadFakeTranscription(billId), {
    billId,
    imageSha256: '0'.repeat(64),
    providerHint: provider,
  });
  return { ...base, validation: buildReport(validateFacts(base), false) };
}

export function loadReference(billId: string): {
  level1: BillFacts['level1'];
  uncertain: string[];
  answers: {
    question: string;
    mustInclude?: string[];
    mustIncludeAny?: string[];
  }[];
} {
  return JSON.parse(
    readFileSync(join(FIXTURES, 'references', `${billId}.json`), 'utf8'),
  );
}
