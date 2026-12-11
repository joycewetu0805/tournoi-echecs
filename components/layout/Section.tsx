import type { HTMLAttributes } from 'react';
import { clsx } from 'clsx';

export function Section({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <section className={clsx('mx-auto w-full max-w-6xl px-5 py-10 md:px-10', className)} {...props} />;
}
