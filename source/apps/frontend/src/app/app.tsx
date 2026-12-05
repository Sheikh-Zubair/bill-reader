import { useEffect, useState } from 'react';
import { NavLink, Route, Routes } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { AlertIcon, LogoMark, MoonIcon, SunIcon } from '../components/icons';
import { Button, cn } from '../components/ui';
import { DecodePage } from '../features/decode/decode-page';
import { BatchPage } from '../features/batch/batch-page';

function useTheme() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    return saved
      ? saved === 'dark'
      : window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
  });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);
  return [dark, setDark] as const;
}

function AiBanner() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    retry: 1,
  });
  if (health.isError) {
    return (
      <Banner>
        Cannot reach the server. Start the backend with the command in the
        README.
      </Banner>
    );
  }
  if (health.data && !health.data.aiConfigured) {
    return (
      <Banner>
        The AI service is not configured. Add your provider and API key to{' '}
        <code>source/.env</code> and restart the backend.
      </Banner>
    );
  }
  return null;
}

function Banner({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="border-b border-line bg-warn-soft text-warn">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-6 py-2.5 text-sm">
        <AlertIcon className="shrink-0" />
        <span>{children}</span>
      </div>
    </div>
  );
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition',
    isActive ? 'bg-sunken text-ink' : 'text-muted hover:text-ink',
  );

export function App() {
  const [dark, setDark] = useTheme();
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:p-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
          <NavLink
            to="/"
            aria-label="Bill Decoder home"
            className="flex items-center gap-2 font-serif text-lg tracking-tight"
          >
            <LogoMark className="text-accent" />
            <span className="hidden sm:inline">Bill Decoder</span>
          </NavLink>
          <nav aria-label="Main" className="flex gap-1">
            <NavLink to="/" end className={navClass}>
              Decode a bill
            </NavLink>
            <NavLink to="/batch" className={navClass}>
              Batch results
            </NavLink>
          </nav>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setDark(!dark)}
          >
            {dark ? <SunIcon /> : <MoonIcon />}
          </Button>
        </div>
      </header>
      <AiBanner />
      <main id="main" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <Routes>
          <Route path="/" element={<DecodePage />} />
          <Route path="/batch" element={<BatchPage />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
