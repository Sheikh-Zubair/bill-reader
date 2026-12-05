import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { QUESTION_MAX_LENGTH, type Answer } from '@bill-reader/contracts';
import { SendIcon } from '../../components/icons';
import { Badge, Button, Card, cn } from '../../components/ui';
import { api } from '../../lib/api';
import { friendlyError } from '../../lib/error-messages';

export const SUGGESTIONS = [
  'How much of my bill is taxes?',
  'Is this a net-metered (solar) connection?',
  'What late payment surcharges will be added if I pay late?',
  'Am I using more units than the same month last year?',
  'What is my average monthly usage, and how does this month compare?',
  'How many units should I expect next month?',
];

type Message =
  | { role: 'user'; text: string }
  | { role: 'assistant'; answer: Answer }
  | { role: 'error'; text: string };

export function ChatPanel({
  sessionId,
  ask = api.ask,
}: {
  sessionId: string;
  ask?: typeof api.ask;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const mutation = useMutation({
    mutationFn: (question: string) => ask(sessionId, question),
    onSuccess: (answer) =>
      setMessages((m) => [...m, { role: 'assistant', answer }]),
    onError: (err) => {
      const e = friendlyError(err);
      setMessages((m) => [
        ...m,
        { role: 'error', text: [e.title, e.action].filter(Boolean).join(' ') },
      ]);
      toast.error(e.title);
    },
  });

  useEffect(() => {
    list.current?.scrollTo?.({
      top: list.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, mutation.isPending]);

  const trimmed = draft.trim();
  const tooLong = draft.length > QUESTION_MAX_LENGTH;
  const canSend = trimmed.length > 0 && !tooLong && !mutation.isPending;

  const send = (question: string) => {
    if (!question.trim() || mutation.isPending) return;
    setMessages((m) => [...m, { role: 'user', text: question.trim() }]);
    setDraft('');
    mutation.mutate(question.trim());
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (canSend) send(draft);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) send(draft);
    }
  };

  return (
    <Card className="flex flex-col">
      <div className="border-b border-line px-5 py-3">
        <h2 className="font-serif text-xl">Ask about this bill</h2>
        <p className="text-sm text-muted">
          Answers use only what is printed on your bill. Numbers are calculated,
          not guessed.
        </p>
      </div>
      <div
        ref={list}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        className="max-h-[420px] min-h-[140px] space-y-4 overflow-y-auto px-5 py-4"
      >
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                className="rounded-md border border-line bg-canvas px-3 py-1.5 text-left text-sm text-ink transition hover:bg-sunken"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) =>
          m.role === 'user' ? (
            <div
              key={i}
              className="ml-auto w-fit max-w-[85%] rounded-lg bg-ink px-3.5 py-2 text-sm text-canvas"
            >
              {m.text}
            </div>
          ) : m.role === 'error' ? (
            <div
              key={i}
              role="alert"
              className="w-fit max-w-[85%] rounded-lg bg-bad-soft px-3.5 py-2 text-sm text-bad"
            >
              {m.text}
            </div>
          ) : (
            <div key={i} className="max-w-[92%] animate-rise">
              <p className="whitespace-pre-line text-[15px] leading-relaxed">
                {m.answer.answer}
              </p>
              <div className="mt-1.5 flex gap-1.5">
                {m.answer.isEstimate && <Badge tone="info">Estimate</Badge>}
                {!m.answer.grounded && (
                  <Badge
                    tone="warn"
                    title="Some numbers could not be matched to the bill. Check them against the bill."
                  >
                    Check numbers
                  </Badge>
                )}
              </div>
            </div>
          ),
        )}
        {mutation.isPending && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <span className="inline-flex gap-1" aria-hidden>
              <span className="size-1.5 animate-pulse rounded-full bg-muted" />
              <span className="size-1.5 animate-pulse rounded-full bg-muted [animation-delay:150ms]" />
              <span className="size-1.5 animate-pulse rounded-full bg-muted [animation-delay:300ms]" />
            </span>
            Working it out…
          </p>
        )}
      </div>
      <form onSubmit={onSubmit} className="border-t border-line p-3">
        <label htmlFor="question" className="sr-only">
          Your question
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="question"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="e.g. Which month had the highest units?"
            aria-describedby="question-count"
            className="min-h-[44px] flex-1 resize-none rounded-md border border-line bg-canvas px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <Button type="submit" disabled={!canSend} aria-label="Send question">
            <SendIcon />
          </Button>
        </div>
        <p
          id="question-count"
          className={cn(
            'mt-1 text-right text-xs',
            tooLong ? 'text-bad' : 'text-muted',
          )}
        >
          {draft.length}/{QUESTION_MAX_LENGTH}
        </p>
      </form>
    </Card>
  );
}
