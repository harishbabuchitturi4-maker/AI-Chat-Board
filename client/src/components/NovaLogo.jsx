import { Sparkles } from 'lucide-react';

export default function NovaLogo({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#10A37F] via-[#0EA5A0] to-[#06B6D4] text-white shadow-sm shadow-[#10A37F]/25">
        <Sparkles className="h-4 w-4" />
      </div>
      {!compact && (
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-bold tracking-tight text-classic-light-text dark:text-white">
            NOVA AI
          </span>
          <span className="rounded-md bg-[#10A37F]/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#10A37F]">
            Studio
          </span>
        </div>
      )}
    </div>
  );
}
