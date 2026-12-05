import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import type { ReactNode } from 'react';
import { ApiError } from '../../lib/api';
import { ChatPanel, SUGGESTIONS } from './chat-panel';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

function wrap(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

const answer = (text: string, extra = {}) => ({
  answer: text,
  grounded: true,
  usedTools: [],
  isEstimate: false,
  ...extra,
});

describe('ChatPanel', () => {
  it('asks a suggested question and shows the answer in the live log', async () => {
    const ask = vi
      .fn()
      .mockResolvedValue(answer('Taxes are PKR 569.62, about 16.6%.'));
    wrap(<ChatPanel sessionId="s1" ask={ask} />);
    await userEvent.click(screen.getByRole('button', { name: SUGGESTIONS[0] }));
    expect(ask).toHaveBeenCalledWith('s1', SUGGESTIONS[0]);
    expect(
      await screen.findByText('Taxes are PKR 569.62, about 16.6%.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('log')).toHaveAttribute('aria-live', 'polite');
  });

  it('disables sending for empty or too long questions', async () => {
    wrap(<ChatPanel sessionId="s1" ask={vi.fn()} />);
    const send = screen.getByRole('button', { name: 'Send question' });
    expect(send).toBeDisabled();
    const box = screen.getByLabelText('Your question');
    await userEvent.type(box, '   ');
    expect(send).toBeDisabled();
    await userEvent.clear(box);
    await userEvent.click(box);
    await userEvent.paste('x'.repeat(501));
    expect(send).toBeDisabled();
    expect(screen.getByText('501/500')).toBeInTheDocument();
  });

  it('sends on Enter and shows a pending indicator', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    const ask = vi.fn().mockReturnValue(new Promise((r) => (resolve = r)));
    wrap(<ChatPanel sessionId="s1" ask={ask} />);
    await userEvent.type(
      screen.getByLabelText('Your question'),
      'When is it due?{Enter}',
    );
    expect(screen.getByText('Working it out…')).toBeInTheDocument();
    expect(screen.getByText('When is it due?')).toBeInTheDocument();
    resolve(answer('Due 21 Apr 2026.'));
    expect(await screen.findByText('Due 21 Apr 2026.')).toBeInTheDocument();
  });

  it('labels estimates and ungrounded answers', async () => {
    const ask = vi.fn().mockResolvedValue(
      answer('About 138 units (estimate).', {
        isEstimate: true,
        grounded: false,
      }),
    );
    wrap(<ChatPanel sessionId="s1" ask={ask} />);
    await userEvent.type(
      screen.getByLabelText('Your question'),
      'Next month?{Enter}',
    );
    expect(await screen.findByText('Estimate')).toBeInTheDocument();
    expect(screen.getByText('Check numbers')).toBeInTheDocument();
  });

  it('shows errors with the recommended action', async () => {
    const ask = vi
      .fn()
      .mockRejectedValue(
        new ApiError('AI_RATE_LIMITED', 'The AI service is busy.', 429),
      );
    wrap(<ChatPanel sessionId="s1" ask={ask} />);
    await userEvent.type(screen.getByLabelText('Your question'), 'Hi{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The AI service is busy. Wait a minute, then try again.',
    );
  });
});
