import { useState } from 'react';
import { MinusIcon, PlusIcon } from '../../components/icons';
import { Button, Card } from '../../components/ui';

const STEPS = [1, 1.5, 2, 3];

/** Bill image with zoom; the scroll container gives panning with mouse, touch or keyboard. */
export function BillViewer({ src, alt }: { src: string; alt: string }) {
  const [step, setStep] = useState(0);
  const zoom = STEPS[step];
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <span className="text-xs font-medium uppercase tracking-wider text-muted">
          Your bill
        </span>
        <div className="flex items-center gap-1" role="group" aria-label="Zoom">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Zoom out"
            disabled={step === 0}
            onClick={() => setStep(step - 1)}
          >
            <MinusIcon />
          </Button>
          <span
            className="tabular w-12 text-center text-xs text-muted"
            aria-live="polite"
          >
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Zoom in"
            disabled={step === STEPS.length - 1}
            onClick={() => setStep(step + 1)}
          >
            <PlusIcon />
          </Button>
        </div>
      </div>
      <div
        tabIndex={0}
        aria-label="Bill image, scroll to pan"
        className="max-h-[72vh] overflow-auto bg-sunken"
      >
        <img
          src={src}
          alt={alt}
          style={{ width: `${zoom * 100}%`, maxWidth: 'none' }}
          className="block h-auto"
        />
      </div>
    </Card>
  );
}
