'use client';

import { useEffect, useState } from 'react';

function parts(target: number) {
  const diff = Math.max(0, target - Date.now());
  return {
    done: diff === 0,
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff % 86_400_000) / 3_600_000),
    minutes: Math.floor((diff % 3_600_000) / 60_000)
  };
}

/** Compte a rebours jours / heures / minutes jusqu'a une date ISO (heure du navigateur). */
export function Countdown({ iso, size = 'md' }: { iso: string; size?: 'md' | 'lg' }) {
  const target = new Date(iso).getTime();
  const [value, setValue] = useState<ReturnType<typeof parts> | null>(null);

  useEffect(() => {
    setValue(parts(target));
    const timer = setInterval(() => setValue(parts(target)), 20_000);
    return () => clearInterval(timer);
  }, [target]);

  if (value?.done) return <span className="text-base font-semibold text-accent-400">C&apos;est l&apos;heure !</span>;

  const unit = (n: number | undefined, label: string) => (
    <span className="flex flex-col items-center">
      <span
        className={`min-w-[2.6ch] rounded-lg border border-gold/30 bg-base-900/70 px-2 text-center font-semibold tabular-nums text-steel-100 ${
          size === 'lg' ? 'py-2 text-3xl md:text-4xl' : 'py-1.5 text-2xl'
        }`}
      >
        {n === undefined ? '–' : String(n).padStart(2, '0')}
      </span>
      <span className="mt-1.5 text-[13px] text-steel-500">{label}</span>
    </span>
  );

  return (
    <span className="inline-flex items-start gap-2" aria-live="off">
      {unit(value?.days, 'jours')}
      {unit(value?.hours, 'heures')}
      {unit(value?.minutes, 'min')}
    </span>
  );
}
