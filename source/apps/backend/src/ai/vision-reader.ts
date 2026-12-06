import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import type { Provider } from '@bill-reader/contracts';
import type { PreparedImage } from '../extraction/image-prep';
import { zoomTiles } from '../extraction/image-prep';
import {
  rereadSchema,
  transcriptionSchema,
  type Reread,
  type ScalarField,
  type Transcription,
} from '../extraction/transcription.schema';
import {
  EXTRACTION_SYSTEM_PROMPT,
  extractionUserPrompt,
  rereadUserPrompt,
} from './prompts/extraction';
import { toAiError } from './model.factory';
import { AppError } from '../common/app-error';

export type RereadRequest = {
  fields: ScalarField[];
  lines: boolean;
  discrepancies: string[];
};

export interface VisionReader {
  transcribe(
    image: PreparedImage,
    providerHint: Provider | null,
  ): Promise<Transcription>;
  reread(image: PreparedImage, request: RereadRequest): Promise<Reread>;
}

export const VISION_READER = Symbol('VISION_READER');

function parseOrBadOutput<T>(
  schema: {
    safeParse(v: unknown): { success: true; data: T } | { success: false };
  },
  raw: unknown,
): T {
  const result = schema.safeParse(raw);
  if (!result.success) throw new AppError('AI_BAD_OUTPUT');
  return result.data;
}

export class LlmVisionReader implements VisionReader {
  constructor(
    private readonly getModel: () => Promise<BaseChatModel>,
    private readonly timeoutMs: number,
  ) {}

  async transcribe(
    image: PreparedImage,
    providerHint: Provider | null,
  ): Promise<Transcription> {
    const raw = await this.call(
      transcriptionSchema,
      'bill_transcription',
      image,
      extractionUserPrompt(providerHint),
    );
    return parseOrBadOutput(transcriptionSchema, raw);
  }

  async reread(image: PreparedImage, request: RereadRequest): Promise<Reread> {
    const prompt = rereadUserPrompt(
      request.fields,
      request.lines,
      request.discrepancies,
    );
    const zoomed = { ...image, tiles: await zoomTiles(image) };
    const raw = await this.call(rereadSchema, 'bill_reread', zoomed, prompt);
    return parseOrBadOutput(rereadSchema, raw);
  }

  private async call(
    schema: typeof transcriptionSchema | typeof rereadSchema,
    name: string,
    image: PreparedImage,
    prompt: string,
  ): Promise<unknown> {
    try {
      const model = await this.getModel();
      const structured = model.withStructuredOutput(schema, { name });
      const imageBlock = (buf: Buffer) => ({
        type: 'image_url' as const,
        image_url: {
          url: `data:${image.mimeType};base64,${buf.toString('base64')}`,
          detail: 'high' as const,
        },
      });
      const tileNote = image.tiles.length
        ? `\n\nThe first image is the whole bill. The next ${image.tiles.length} images are overlapping zoomed sections of the same bill (left to right, top to bottom). Use them to read small print and exact digits; never count a value twice.`
        : '';
      return await structured.invoke(
        [
          new SystemMessage(EXTRACTION_SYSTEM_PROMPT),
          new HumanMessage({
            content: [
              { type: 'text', text: prompt + tileNote },
              imageBlock(image.data),
              ...image.tiles.map(imageBlock),
            ],
          }),
        ],
        { timeout: this.timeoutMs },
      );
    } catch (err) {
      throw toAiError(err);
    }
  }
}
