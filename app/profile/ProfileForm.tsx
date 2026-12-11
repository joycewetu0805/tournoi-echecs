'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

type Values = { display_name: string; country: string; chesscom_username: string; lichess_username: string };

const inputClass = 'rounded-xl border border-white/10 bg-base-800 px-4 py-3 text-sm';

export function ProfileForm({ initial }: { initial: Values }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  const set = (key: keyof Values) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage({ text: data.error ?? 'Erreur inconnue.', error: true });
        return;
      }
      setValues((current) => ({
        ...current,
        chesscom_username: data.chesscom_username ?? '',
        lichess_username: data.lichess_username ?? ''
      }));
      setMessage({ text: 'Profil enregistre, pseudos verifies.', error: false });
      router.refresh();
    } catch {
      setMessage({ text: 'Connexion impossible.', error: true });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <label className="grid gap-2 text-sm text-steel-300">
        Nom affiche
        <input required minLength={2} maxLength={40} className={inputClass} value={values.display_name} onChange={set('display_name')} />
      </label>
      <label className="grid gap-2 text-sm text-steel-300">
        Pays (optionnel)
        <input maxLength={40} className={inputClass} placeholder="Canada, Etats-Unis, Chine..." value={values.country} onChange={set('country')} />
      </label>
      <label className="grid gap-2 text-sm text-steel-300">
        Pseudo chess.com
        <input maxLength={30} className={inputClass} placeholder="ex. MagnusCarlsen" value={values.chesscom_username} onChange={set('chesscom_username')} />
      </label>
      <label className="grid gap-2 text-sm text-steel-300">
        Pseudo Lichess
        <input maxLength={30} className={inputClass} placeholder="ex. DrNykterstein" value={values.lichess_username} onChange={set('lichess_username')} />
      </label>
      <Button type="submit" disabled={loading}>
        {loading ? 'Verification...' : 'Enregistrer'}
      </Button>
      {message && <p className={message.error ? 'text-sm text-red-400' : 'text-sm text-accent-400'}>{message.text}</p>}
    </form>
  );
}
