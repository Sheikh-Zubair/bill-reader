import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AIMessage,
  HumanMessage,
  ToolMessage,
  type BaseMessage,
} from '@langchain/core/messages';
import { MemorySaver } from '@langchain/langgraph';
import { createAgent } from 'langchain';
import type { Answer, BillFacts } from '@bill-reader/contracts';
import { AppError } from '../common/app-error';
import { redactPii } from '../common/pii-guard';
import { APP_CONFIG, type AppConfig } from '../config/env';
import { ANSWER_MODEL, type AnswerModelProvider } from '../ai/ai.module';
import { toAiError } from '../ai/model.factory';
import { brainSystemPrompt, groundingRetryMessage } from '../ai/prompts/brain';
import { collectNumbers, internalNames, ungroundedNumbers } from './grounding';
import { buildTools } from './tools';

type Turn = { text: string; toolOutputs: string[]; toolNames: string[] };

function textOf(message: BaseMessage): string {
  const c = message.content;
  if (typeof c === 'string') return c;
  return c
    .map((block) =>
      typeof block === 'string'
        ? block
        : block.type === 'text'
          ? String(block['text'] ?? '')
          : '',
    )
    .join('');
}

@Injectable()
export class BrainService {
  private readonly logger = new Logger('Brain');
  // shortcut: threads of sessions that expire (not deleted) stay in memory until restart; move to the session store when history is persisted.
  private readonly memory = new MemorySaver();

  constructor(
    @Inject(ANSWER_MODEL) private readonly getModel: AnswerModelProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async answer(
    facts: BillFacts,
    question: string,
    threadId: string,
  ): Promise<Answer> {
    if (!this.config.aiConfigured) throw new AppError('AI_NOT_CONFIGURED');
    const started = Date.now();
    let model;
    try {
      model = await this.getModel();
    } catch (err) {
      throw toAiError(err);
    }
    const agent = createAgent({
      model,
      tools: buildTools(facts),
      systemPrompt: brainSystemPrompt(facts),
      checkpointer: this.memory,
    });
    const run = async (content: string): Promise<Turn> => {
      try {
        const result = await agent.invoke(
          { messages: [new HumanMessage(content)] },
          {
            configurable: { thread_id: threadId },
            recursionLimit: 20,
            timeout: this.config.modelTimeoutMs,
          },
        );
        return lastTurn(result.messages as BaseMessage[]);
      } catch (err) {
        throw toAiError(err);
      }
    };

    const first = await run(question);
    const factNumbers = collectNumbers(facts);
    const pool = (turns: Turn[]) => [
      ...factNumbers,
      ...collectNumbers(question),
      ...turns.flatMap((t) => collectNumbers(t.toolOutputs)),
    ];
    let turns = [first];
    let final = first;
    let ungrounded = ungroundedNumbers(first.text, pool(turns));
    const jargon = internalNames(first.text);
    if (ungrounded.length || jargon.length) {
      final = await run(groundingRetryMessage(ungrounded, jargon));
      turns = [first, final];
      ungrounded = ungroundedNumbers(final.text, pool(turns));
    }
    if (!final.text.trim()) throw new AppError('AI_BAD_OUTPUT');

    const answer = redactPii(final.text.trim()).text;
    this.logger.log(
      `answered in ${Date.now() - started} ms, tools: ${turns.flatMap((t) => t.toolNames).join(',') || 'none'}, grounded: ${ungrounded.length === 0}`,
    );
    return {
      answer,
      grounded: ungrounded.length === 0,
      usedTools: [...new Set(turns.flatMap((t) => t.toolNames))],
      isEstimate: /\bestimat/i.test(answer),
    };
  }

  /** Drops a conversation's memory (session deleted or batch question done). */
  async forget(threadId: string): Promise<void> {
    await this.memory.deleteThread(threadId);
  }
}

/** Messages after the last human message: tool outputs, tool names and the final AI text. */
function lastTurn(messages: BaseMessage[]): Turn {
  let start = 0;
  messages.forEach((m, i) => {
    if (HumanMessage.isInstance(m)) start = i + 1;
  });
  const turn = messages.slice(start);
  const toolOutputs = turn.filter((m) => ToolMessage.isInstance(m)).map(textOf);
  const toolNames = turn.flatMap((m) =>
    AIMessage.isInstance(m) ? (m.tool_calls ?? []).map((c) => c.name) : [],
  );
  const lastAi = [...turn]
    .reverse()
    .find((m) => AIMessage.isInstance(m) && !(m.tool_calls ?? []).length);
  return { text: lastAi ? textOf(lastAi) : '', toolOutputs, toolNames };
}
