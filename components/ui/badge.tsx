import { clsx } from 'clsx';
import type { HTMLAttributes } from 'react';

/** Etiquette discrete, en casse normale. */
export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border border-gold/35 bg-base-900/60 px-3 py-1 text-[13px] text-steel-300',
        className
      )}
      {...props}
    />
  );
}
