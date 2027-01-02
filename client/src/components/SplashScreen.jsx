import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function SplashScreen() {
  const { loading: authLoading } = useAuth();
  const [timedOut, setTimedOut] = useState(false);
  const [gone, setGone] = useState(() => !authLoading);

  useEffect(() => {
    if (!authLoading) {
      setGone(true);
      return undefined;
    }
    const maxTimer = setTimeout(() => {
      setTimedOut(true);
      setGone(true);
    }, 350);
    return () => clearTimeout(maxTimer);
  }, [authLoading]);

  if (gone || timedOut || !authLoading) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-classic-light-bg dark:bg-[#0D1117]"
    >
      <div className="relative flex flex-col items-center gap-4 px-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#10A37F] via-[#0EA5A0] to-[#06B6D4] text-white shadow-lg shadow-[#10A37F]/30">
          <Sparkles className="h-7 w-7 animate-pulse" />
        </div>
        <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-[#10A37F] via-[#0EA5A0] to-[#06B6D4] bg-clip-text text-transparent">
          NOVA AI
        </h1>
      </div>
    </div>
  );
}
