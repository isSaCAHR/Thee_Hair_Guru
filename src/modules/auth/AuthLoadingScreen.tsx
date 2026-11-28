import React from 'react';
import { Loader2 } from 'lucide-react';

export function AuthLoadingScreen() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-center p-6">
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg px-8 py-7 flex flex-col items-center text-center max-w-sm w-full">
        <p className="font-display text-sm font-bold tracking-[0.1em] text-[#0A0A0A] dark:text-[#FAFAFA]">
          THEE HAIR GURU
        </p>
        <div className="mt-2 h-[2px] w-10 bg-[#C9A227] dark:bg-[#D4AF37]" />
        <div className="mt-5 flex items-center gap-2.5 text-sm text-neutral-600 dark:text-neutral-300">
          <Loader2 className="w-4 h-4 animate-spin text-[#8A690E] dark:text-[#D4AF37] shrink-0" />
          <span>Verifying Google session &amp; permissions…</span>
        </div>
      </div>
    </div>
  );
}
