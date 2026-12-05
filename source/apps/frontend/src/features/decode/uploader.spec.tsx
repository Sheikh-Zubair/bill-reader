import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { checkFile, Uploader } from './uploader';

const png = (bytes = 10, type = 'image/png', name = 'bill.png') =>
  new File([new Uint8Array(bytes)], name, { type });

describe('checkFile', () => {
  it('accepts PNG and JPEG within the limit', () => {
    expect(checkFile(png(), 10)).toBeNull();
    expect(checkFile(png(10, 'image/jpeg', 'b.jpg'), 10)).toBeNull();
  });

  it('rejects other types, empty and oversized files', () => {
    expect(checkFile(png(10, 'application/pdf', 'b.pdf'), 10)).toMatch(
      /PNG or JPEG/,
    );
    expect(checkFile(png(0), 10)).toMatch(/empty/);
    expect(checkFile(png(2 * 1024 * 1024), 1)).toMatch(/larger than 1 MB/);
  });
});

describe('Uploader', () => {
  it('sends a valid file picked with the keyboard-accessible button', async () => {
    const onFile = vi.fn();
    render(<Uploader onFile={onFile} pending={false} maxMb={10} />);
    await userEvent.upload(screen.getByLabelText('Bill image'), png());
    expect(onFile).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: 'Choose an image' }),
    ).toBeEnabled();
  });

  it('shows a message and does not upload invalid files', async () => {
    const onFile = vi.fn();
    render(<Uploader onFile={onFile} pending={false} maxMb={10} />);
    await userEvent.upload(
      screen.getByLabelText('Bill image'),
      png(10, 'image/gif', 'x.gif'),
      { applyAccept: false },
    );
    expect(onFile).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Only PNG or JPEG images are accepted.',
    );
  });

  it('disables uploading while a bill is being read', async () => {
    const onFile = vi.fn();
    render(<Uploader onFile={onFile} pending maxMb={10} />);
    expect(screen.getByRole('button', { name: 'Reading…' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Reading the bill…');
    await userEvent.upload(screen.getByLabelText('Bill image'), png());
    expect(onFile).not.toHaveBeenCalled();
  });

  it('shows server errors with an action', () => {
    render(
      <Uploader
        onFile={vi.fn()}
        pending={false}
        maxMb={10}
        error={{
          title: 'The AI service is not configured.',
          action: 'Add your key to source/.env.',
        }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The AI service is not configured.Add your key to source/.env.',
    );
  });
});
