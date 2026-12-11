import { clsx } from 'clsx';
import type { ButtonHTMLAttributes } from 'react';

export function Button({ className, variant = 'primary', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' }) {
  return (
    <button
      className={clsx(
        'inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2 text-[15px] transition disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary' && 'bg-accent-400 font-semibold text-base-900 hover:bg-accent-500',
        variant === 'ghost' && 'border border-gold/40 text-steel-100 hover:border-accent-400 hover:text-accent-400',
        className
      )}
      {...props}
    />
  );
}
