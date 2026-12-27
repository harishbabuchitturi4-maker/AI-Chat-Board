import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function SplashScreen() {
  const { loading: authLoading } = useAuth();
  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const minTimer = setTimeout(() => setMinElapsed(true), 800);
    const maxTimer = setTimeout(() => setMaxElapsed(true), 1800);
    return () => {
      clearTimeout(minTimer);
      clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    const ready = (minElapsed && !authLoading) || maxElapsed;
    if (!ready || fading) return;
    setFading(true);
    const fadeTimer = setTimeout(() => setGone(true), 320);
    return () => clearTimeout(fadeTimer);
  }, [minElapsed, maxElapsed, authLoading, fading]);

  if (gone) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center bg-classic-light-bg dark:bg-[#0D1117] transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle ambient glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="nova-flash-glow absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-tr from-[#10A37F]/25 via-[#06B6D4]/20 to-emerald-400/15 blur-3xl" />
      </div>

      <div className="relative flex flex-col items-center gap-5 px-6 text-center">
        {/* Animated orbital logo */}
        <div className="relative flex h-20 w-20 items-center justify-center">
          <span className="nova-orbit-ring absolute inset-0 rounded-2xl border border-[#10A37F]/35" />
          <span className="nova-orbit-ring-slow absolute -inset-2 rounded-3xl border border-[#06B6D4]/20" />
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#10A37F] via-[#0EA5A0] to-[#06B6D4] text-white shadow-lg shadow-[#10A37F]/30">
            <Sparkles className="h-8 w-8 animate-pulse" />
          </div>
        </div>

        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-[#10A37F] via-[#0EA5A0] to-[#06B6D4] bg-clip-text text-transparent">
            NOVA AI
          </h1>
          <p className="text-xs font-medium tracking-wide text-classic-light-muted dark:text-classic-dark-muted">
            Initializing intelligent workspace...
          </p>
        </div>

        {/* Shimmer progress bar */}
        <div className="h-1 w-44 overflow-hidden rounded-full bg-classic-light-border dark:bg-white/10">
          <div className="nova-shimmer-bar h-full w-1/2 rounded-full bg-gradient-to-r from-[#10A37F] via-[#06B6D4] to-[#10A37F]" />
        </div>
      </div>
    </div>
  );
}
