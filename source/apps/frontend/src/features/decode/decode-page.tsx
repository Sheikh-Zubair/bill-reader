import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { BillSessionResponse } from '@bill-reader/contracts';
import { AlertIcon } from '../../components/icons';
import {
  Badge,
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../../components/ui';
import { api } from '../../lib/api';
import { friendlyError } from '../../lib/error-messages';
import { formatMonth } from '../../lib/format';
import { BillDetails } from './bill-details';
import { BillViewer } from './bill-viewer';
import { ChatPanel } from './chat-panel';
import { HistoryPanel } from './history-panel';
import { SummaryCards } from './summary-cards';
import { Uploader } from './uploader';

const PROVIDER_NAMES = {
  KE: 'K-Electric',
  LESCO: 'LESCO',
  IESCO: 'IESCO',
} as const;

function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function DecodePage() {
  const [file, setFile] = useState<File | null>(null);
  const [session, setSession] = useState<BillSessionResponse | null>(null);
  const preview = useObjectUrl(file);
  const health = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    retry: 1,
  });
  const upload = useMutation({
    mutationFn: (f: File) => api.uploadBill(f),
    onSuccess: setSession,
  });

  const onFile = (next: File) => {
    setFile(next);
    setSession(null);
    upload.mutate(next);
  };

  const reset = () => {
    if (session) void api.deleteBill(session.sessionId).catch(() => undefined);
    setSession(null);
    setFile(null);
    upload.reset();
  };

  const maxMb = health.data?.maxUploadMb ?? 10;

  if (!session) {
    return (
      <div className="mx-auto grid max-w-5xl gap-10 py-6 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div className="animate-rise">
          <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-accent">
            K-Electric · LESCO · IESCO
          </p>
          <h1 className="font-serif text-4xl leading-[1.1] tracking-tight sm:text-5xl">
            Understand your electricity bill in plain language.
          </h1>
          <p className="mt-4 max-w-md text-muted">
            Upload a photo or scan. We read the charges, taxes, dates and usage
            history, then answer your questions using only what is printed.
            Names, addresses and account numbers are never extracted.
          </p>
        </div>
        <div className="grid gap-4">
          {preview && upload.isPending && (
            <img
              src={preview}
              alt="Bill being read"
              className="max-h-48 w-full rounded-lg border border-line object-cover object-top opacity-80"
            />
          )}
          <Uploader
            onFile={onFile}
            pending={upload.isPending}
            maxMb={maxMb}
            error={upload.isError ? friendlyError(upload.error) : null}
          />
        </div>
      </div>
    );
  }

  const { facts } = session;
  const l = facts.level1;
  const flagged = facts.validation.flaggedFields.length;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="lg:sticky lg:top-20 lg:self-start">
        {preview && (
          <BillViewer src={preview} alt={`Uploaded ${l.provider ?? ''} bill`} />
        )}
      </div>
      <div className="grid min-w-0 gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-1 flex items-center gap-2">
              {l.provider && (
                <Badge tone="info">{PROVIDER_NAMES[l.provider]}</Badge>
              )}
              {facts.netMetering.isNetMetered && (
                <Badge tone="good">Net metered</Badge>
              )}
            </div>
            <h1 className="font-serif text-3xl tracking-tight">
              Bill for {formatMonth(l.bill_month)}
            </h1>
          </div>
          <Button variant="outline" onClick={reset}>
            Decode another bill
          </Button>
        </div>
        {flagged > 0 && (
          <div
            role="status"
            className="flex gap-2 rounded-lg border border-line bg-warn-soft px-4 py-3 text-sm text-warn"
          >
            <AlertIcon className="mt-0.5 shrink-0" />
            <span>
              {flagged} value{flagged > 1 ? 's' : ''} did not add up after a
              second reading. They are shown as printed and marked “Verify”.
            </span>
          </div>
        )}
        <Tabs defaultValue="summary">
          <TabsList aria-label="Bill details">
            <TabsTrigger value="summary">Summary</TabsTrigger>
            <TabsTrigger value="charges">Charges &amp; taxes</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
          <TabsContent value="summary" className="pt-4">
            <SummaryCards facts={facts} />
          </TabsContent>
          <TabsContent value="charges" className="pt-4">
            <BillDetails facts={facts} />
          </TabsContent>
          <TabsContent value="history" className="pt-4">
            <HistoryPanel facts={facts} />
          </TabsContent>
        </Tabs>
        <ChatPanel key={session.sessionId} sessionId={session.sessionId} />
      </div>
    </div>
  );
}
