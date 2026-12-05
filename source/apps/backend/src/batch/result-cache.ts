import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { billFactsSchema, type BillFacts } from '@bill-reader/contracts';

const short = (s: string) =>
  createHash('sha256').update(s).digest('hex').slice(0, 16);

/** On-disk cache of non-identifying facts and answers keyed by image SHA-256. Never stores images. */
export class ResultCache {
  constructor(private readonly root = resolve('.cache')) {}

  private path(kind: 'extractions' | 'answers', name: string): string {
    return join(this.root, kind, `${name}.json`);
  }

  private read(file: string): unknown {
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      return null;
    }
  }

  private write(file: string, value: unknown): void {
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify(value), 'utf8');
  }

  getFacts(sha: string): BillFacts | null {
    const parsed = billFactsSchema.safeParse(
      this.read(this.path('extractions', sha)),
    );
    return parsed.success ? parsed.data : null;
  }

  setFacts(sha: string, facts: BillFacts): void {
    this.write(this.path('extractions', sha), facts);
  }

  getAnswer(sha: string, questionId: string, question: string): string | null {
    const v = this.read(
      this.path('answers', `${sha}-${questionId}-${short(question)}`),
    ) as { answer?: unknown } | null;
    return typeof v?.answer === 'string' ? v.answer : null;
  }

  setAnswer(
    sha: string,
    questionId: string,
    question: string,
    answer: string,
  ): void {
    this.write(
      this.path('answers', `${sha}-${questionId}-${short(question)}`),
      { answer },
    );
  }

  clear(): void {
    rmSync(join(this.root, 'extractions'), { recursive: true, force: true });
    rmSync(join(this.root, 'answers'), { recursive: true, force: true });
  }
}
