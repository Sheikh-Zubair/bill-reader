import { useEffect, useRef, useState, type DragEvent } from 'react';
import { UploadIcon } from '../../components/icons';
import { Button, cn } from '../../components/ui';

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg'];

/** Client-side check that mirrors the server rules; the server still validates. */
export function checkFile(file: File, maxMb: number): string | null {
  if (!ACCEPTED_TYPES.includes(file.type))
    return 'Only PNG or JPEG images are accepted.';
  if (file.size === 0) return 'The file is empty.';
  if (file.size > maxMb * 1024 * 1024)
    return `The file is larger than ${maxMb} MB.`;
  return null;
}

const STAGES = [
  'Reading the bill…',
  'Checking that the numbers add up…',
  'Organising charges and history…',
];

export function Uploader({
  onFile,
  pending,
  maxMb,
  error,
}: {
  onFile: (file: File) => void;
  pending: boolean;
  maxMb: number;
  error?: { title: string; action: string | null } | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (!pending) return setStage(0);
    const timer = setInterval(
      () => setStage((s) => Math.min(s + 1, STAGES.length - 1)),
      6000,
    );
    return () => clearInterval(timer);
  }, [pending]);

  const take = (file: File | undefined) => {
    if (!file || pending) return;
    const problem = checkFile(file, maxMb);
    setLocalError(problem);
    if (!problem) onFile(file);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    take(e.dataTransfer.files[0]);
  };

  const message = localError ?? error?.title;
  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!pending) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-8 py-14 text-center transition',
          dragging ? 'border-accent bg-accent-soft' : 'border-line bg-surface',
        )}
      >
        <span className="grid size-12 place-items-center rounded-full bg-sunken text-accent">
          <UploadIcon width={22} height={22} />
        </span>
        <div>
          <p className="text-base font-medium">Drop a bill image here</p>
          <p className="text-sm text-muted">
            PNG or JPEG, up to {maxMb} MB. Photos and scans both work.
          </p>
        </div>
        <Button
          onClick={() => input.current?.click()}
          disabled={pending}
          aria-describedby="upload-status"
        >
          {pending ? 'Reading…' : 'Choose an image'}
        </Button>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          className="sr-only"
          aria-label="Bill image"
          tabIndex={-1}
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <p
          id="upload-status"
          role="status"
          aria-live="polite"
          className="min-h-5 text-sm text-muted"
        >
          {pending ? STAGES[stage] : ''}
        </p>
      </div>
      {message && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-line bg-bad-soft px-4 py-3 text-sm text-bad"
        >
          <p className="font-medium">{message}</p>
          {!localError && error?.action && (
            <p className="mt-0.5 opacity-90">{error.action}</p>
          )}
        </div>
      )}
    </div>
  );
}
