'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

type Props = {
  url: string;
  method?: 'POST' | 'DELETE';
  body?: unknown;
  label: string;
  pendingLabel?: string;
  confirm?: string;
  variant?: 'primary' | 'ghost';
  className?: string;
  successMessage?: (data: any) => string | null;
};

/** Bouton qui appelle une route API en JSON puis rafraichit la page. */
export function ApiButton({ url, method = 'POST', body, label, pendingLabel, confirm, variant = 'primary', className, successMessage }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function onClick() {
    if (confirm && !window.confirm(confirm)) return;
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? {})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage({ text: data.error ?? 'Erreur inconnue.', error: true });
      } else {
        const text = successMessage?.(data);
        if (text) setMessage({ text, error: false });
        router.refresh();
      }
    } catch {
      setMessage({ text: 'Connexion impossible.', error: true });
    } finally {
      setLoading(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <Button type="button" variant={variant} className={className} disabled={loading} onClick={onClick}>
        {loading ? pendingLabel ?? '...' : label}
      </Button>
      {message && <span className={message.error ? 'text-xs text-red-400' : 'text-xs text-accent-400'}>{message.text}</span>}
    </span>
  );
}
