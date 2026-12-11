import { clsx } from 'clsx';
import type { HTMLAttributes } from 'react';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx('min-w-0 rounded-2xl border border-gold/30 bg-panel shadow-card', className)} {...props} />;
}
