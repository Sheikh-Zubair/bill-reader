import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import {
  AIMessage,
  ToolMessage,
  type BaseMessage,
} from '@langchain/core/messages';
import type { ChatResult } from '@langchain/core/outputs';
import type { Provider } from '@bill-reader/contracts';
import type { PreparedImage } from '../extraction/image-prep';
import { sha256 } from '../extraction/image-prep';
import {
  transcriptionSchema,
  type Reread,
  type Transcription,
} from '../extraction/transcription.schema';
import type { RereadRequest, VisionReader } from './vision-reader';

type Fixture = {
  sourceImage: string;
  transcription: Transcription;
  reread?: Reread;
};

export const FAKE_FIXTURES_DIR = 'apps/backend/test/fixtures/fake-ai';

/** Replays recorded transcriptions keyed by the SHA-256 of the original image (AI_MODE=fake). */
export class FakeVisionReader implements VisionReader {
  private readonly byHash = new Map<string, Fixture>();

  constructor(batchRoot: string, fixturesDir = resolve(FAKE_FIXTURES_DIR)) {
    if (!existsSync(fixturesDir)) return;
    for (const file of readdirSync(fixturesDir).filter((f) =>
      f.endsWith('.json'),
    )) {
      const fixture = JSON.parse(
        readFileSync(join(fixturesDir, file), 'utf8'),
      ) as Fixture;
      const imagePath = resolve(batchRoot, fixture.sourceImage);
      if (!existsSync(imagePath)) continue;
      fixture.transcription = transcriptionSchema.parse(fixture.transcription);
      this.byHash.set(sha256(readFileSync(imagePath)), fixture);
    }
  }

  async transcribe(
    image: PreparedImage,
    _hint: Provider | null,
  ): Promise<Transcription> {
    return this.byHash.get(image.sha256)?.transcription ?? NOT_A_BILL;
  }

  async reread(image: PreparedImage, _request: RereadRequest): Promise<Reread> {
    return (
      this.byHash.get(image.sha256)?.reread ?? {
        fields: [],
        charges: null,
        taxes: null,
      }
    );
  }
}

/** Deterministic tool-calling chat model for AI_MODE=fake: looks up the bill summary, then answers from it. */
export class ScriptedAnswerModel extends BaseChatModel {
  constructor() {
    super({});
  }

  _llmType(): string {
    return 'scripted-answer';
  }

  override bindTools(): this {
    return this;
  }

  async _generate(messages: BaseMessage[]): Promise<ChatResult> {
    const last = messages.at(-1);
    const message =
      last instanceof ToolMessage
        ? new AIMessage(answerFromSummary(String(last.content)))
        : new AIMessage({
            content: '',
            tool_calls: [
              {
                id: 'call_1',
                name: 'get_bill_section',
                args: { section: 'summary' },
                type: 'tool_call',
              },
            ],
          });
    return { generations: [{ text: String(message.content), message }] };
  }
}

function answerFromSummary(toolOutput: string): string {
  const s = JSON.parse(toolOutput) as { value?: Record<string, unknown> };
  const v = s.value ?? {};
  return `According to your bill, the current bill is PKR ${v['current_bill'] ?? 'not shown'} and the amount payable by the due date is PKR ${v['payable_within_due_date'] ?? 'not shown'}.`;
}

const empty = { raw: null, evidence: null };
const NOT_A_BILL: Transcription = {
  isElectricityBill: false,
  providerPrinted: null,
  fields: {
    tariff: empty,
    sanctioned_load_kw: empty,
    bill_month: empty,
    reading_date: empty,
    issue_date: empty,
    due_date: empty,
    previous_reading: empty,
    current_reading: empty,
    units_consumed: empty,
    total_charges: empty,
    total_taxes: empty,
    current_bill: empty,
    arrears: empty,
    payable_within_due_date: empty,
    payable_after_due_date: empty,
  },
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
};
