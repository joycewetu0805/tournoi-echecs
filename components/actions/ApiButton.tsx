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
  /**
   * Message affiche apres succes (props serialisables : ce composant est appele depuis des pages serveur).
   * - chaine : les {champ} sont remplaces par les valeurs de la reponse JSON
   * - objet : message selon qu'un champ de la reponse est vrai ou faux
   */
  successMessage?: string | { field: string; truthy: string; falsy: string };
};

/** Bouton qui appelle une route API en JSON puis rafraîchit la page. */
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
        const text =
          typeof successMessage === 'string'
            ? successMessage.replace(/\{(\w+)\}/g, (_, key) => String(data?.[key] ?? 0))
            : successMessage
              ? data?.[successMessage.field]
                ? successMessage.truthy
                : successMessage.falsy
              : null;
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
        {loading ? pendingLabel ?? '…' : label}
      </Button>
      {message && <span className={message.error ? 'text-[13px] text-loss' : 'text-[13px] text-accent-400'}>{message.text}</span>}
    </span>
  );
}
