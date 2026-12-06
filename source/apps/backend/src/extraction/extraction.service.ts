import { Inject, Injectable, Logger } from '@nestjs/common';
import type { BillFacts, ValidationCheck } from '@bill-reader/contracts';
import { AppError } from '../common/app-error';
import { redactPii } from '../common/pii-guard';
import { APP_CONFIG, type AppConfig } from '../config/env';
import { VISION_READER, type VisionReader } from '../ai/vision-reader';
import { prepareImage } from './image-prep';
import { providerFromFileName, toFacts } from './to-facts';
import {
  SCALAR_FIELDS,
  type Reread,
  type ScalarField,
  type Transcription,
} from './transcription.schema';
import { buildReport, CHECK_FIELDS, validateFacts } from './validators';

const UNSUPPORTED =
  'Only K-Electric, LESCO and IESCO electricity bills are supported.';

@Injectable()
export class ExtractionService {
  private readonly logger = new Logger('Extraction');

  constructor(
    @Inject(VISION_READER) private readonly reader: VisionReader,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Image bytes → validated, PII-free facts. Values are never recalculated. */
  async extract(
    input: Buffer,
    opts: { billId: string; fileName?: string },
  ): Promise<BillFacts> {
    if (!this.config.aiConfigured) throw new AppError('AI_NOT_CONFIGURED');
    const started = Date.now();
    const image = await prepareImage(input);
    const providerHint = providerFromFileName(opts.fileName);
    const transcription = await this.reader.transcribe(image, providerHint);
    if (!transcription.isElectricityBill)
      throw new AppError('NOT_A_BILL', UNSUPPORTED);

    const ids = {
      billId: opts.billId,
      imageSha256: image.sha256,
      providerHint,
    };
    let facts = toFacts(transcription, ids);
    if (!facts.level1.provider) throw new AppError('NOT_A_BILL', UNSUPPORTED);

    let checks = validateFacts(facts);
    const failing = checks.filter((c) => c.status === 'fail');
    if (failing.length) {
      const fields = [
        ...new Set(failing.flatMap((c) => CHECK_FIELDS[c.id].fields)),
      ].filter((f): f is ScalarField =>
        (SCALAR_FIELDS as readonly string[]).includes(f),
      );
      const lines = failing.some((c) => CHECK_FIELDS[c.id].lines);
      try {
        const reread = await this.reader.reread(image, {
          fields,
          lines,
          discrepancies: failing.map((c) => c.detail),
        });
        facts = toFacts(applyReread(transcription, reread, fields, lines), ids);
        checks = validateFacts(facts);
      } catch (err) {
        // Keep the first reading; the failing fields stay flagged for the user to verify.
        this.logger.warn(
          `re-read failed for ${opts.billId}: ${(err as AppError).code ?? 'error'}`,
        );
      }
    }

    const report = buildReport(checks, failing.length > 0);
    let best = { facts, checks, report };
    if (needsSecondReading(facts, checks)) {
      try {
        const second = toFacts(
          await this.reader.transcribe(image, providerHint),
          ids,
        );
        const secondChecks = validateFacts(second);
        if (score(second, secondChecks) > score(facts, checks)) {
          best = {
            facts: second,
            checks: secondChecks,
            report: buildReport(secondChecks, true),
          };
        }
      } catch (err) {
        this.logger.warn(
          `second reading failed for ${opts.billId}: ${(err as AppError).code ?? 'error'}`,
        );
      }
    }
    this.logger.log(
      `${opts.billId}: ${Date.now() - started} ms, ${failing.length ? 're-read' : 'single pass'}, ${best.report.flaggedFields.length} flagged`,
    );
    return scrub({ ...best.facts, validation: best.report });
  }
}

type Facts = Omit<BillFacts, 'validation'>;
const failed = (checks: ValidationCheck[]) =>
  checks.filter((c) => c.status === 'fail').length;
const historyUnits = (f: Facts) =>
  f.history.filter((h) => h.units !== null).length;

/** Still-failing checks or a history that lost most of its units get one more full reading. */
export function needsSecondReading(f: Facts, checks: ValidationCheck[]) {
  const weakHistory =
    f.history.length >= 6 && historyUnits(f) < f.history.length / 2;
  return failed(checks) > 0 || weakHistory;
}

/** Fewer failing checks wins; then more history months with units. */
export function score(f: Facts, checks: ValidationCheck[]) {
  return -failed(checks) * 100 + historyUnits(f);
}

/** Replaces only the re-read values that come with evidence. */
export function applyReread(
  t: Transcription,
  r: Reread,
  fields: ScalarField[],
  lines: boolean,
): Transcription {
  const next: Transcription = { ...t, fields: { ...t.fields } };
  for (const item of r.fields) {
    if (fields.includes(item.field) && item.raw && item.evidence?.trim()) {
      next.fields[item.field] = { raw: item.raw, evidence: item.evidence };
    }
  }
  if (lines && r.charges?.length) next.charges = r.charges;
  if (lines && r.taxes?.length) next.taxes = r.taxes;
  return next;
}

/** Defence in depth: no identifier-like text may leave through free-text fields. */
function scrub(facts: BillFacts): BillFacts {
  const clean = (s: string) => redactPii(s).text;
  const tariff = facts.level1.tariff;
  return {
    ...facts,
    level1: {
      ...facts.level1,
      tariff: tariff && redactPii(tariff).redactions ? null : tariff,
    },
    latePayment: facts.latePayment.map((r) => ({
      ...r,
      label: clean(r.label),
    })),
    netMetering: {
      ...facts.netMetering,
      indicators: facts.netMetering.indicators.map(clean),
    },
  };
}
