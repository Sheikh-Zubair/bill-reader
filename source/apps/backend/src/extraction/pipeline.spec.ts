import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfig } from '../config/env';
import { FakeVisionReader } from '../ai/fake-models';
import { loadReference } from '../../test/helpers';
import { ExtractionService } from './extraction.service';
import { compareLevel1 } from '../eval/compare';

const REPO = resolve(__dirname, '../../../../..');
const BILLS = [
  'KESC_0008',
  'KESC_0004',
  'IESCO_0004',
  'LESCO_0005',
  'LESCO_0006',
];
const imagePath = (id: string) =>
  ['png', 'jpg']
    .map((ext) => resolve(REPO, 'docs/train/bills', `${id}.${ext}`))
    .find(existsSync);

const config = loadConfig({ AI_MODE: 'fake' });
const service = new ExtractionService(
  new FakeVisionReader(REPO, resolve(__dirname, '../../test/fixtures/fake-ai')),
  config,
);

describe('extraction pipeline on recorded training transcriptions', () => {
  it.each(BILLS)(
    '%s matches the hand-verified reference (excluding uncertain fields)',
    async (id) => {
      const path = imagePath(id);
      if (!path) return; // training images are not part of every checkout
      const facts = await service.extract(readFileSync(path), {
        billId: id,
        fileName: path,
      });
      const ref = loadReference(id);
      const result = compareLevel1(facts.level1, ref.level1, ref.uncertain);
      expect(result.mismatches).toEqual([]);
      expect(result.invented).toEqual([]);
    },
  );

  it('fixes a misread with the targeted re-read (LESCO_0006)', async () => {
    const path = imagePath('LESCO_0006');
    if (!path) return;
    const facts = await service.extract(readFileSync(path), {
      billId: 'LESCO_0006',
      fileName: path,
    });
    expect(facts.level1.units_consumed).toBe(65);
    expect(facts.validation.rereadPerformed).toBe(true);
    expect(facts.validation.flaggedFields).not.toContain('units_consumed');
    // Arrears are printed as "39411 / 2" and left null, so the payable check stays flagged.
    expect(facts.validation.flaggedFields).toContain('payable_within_due_date');
  });
});
