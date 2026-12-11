'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

type Values = { display_name: string; country: string; chesscom_username: string; lichess_username: string };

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
      setMessage({ text: 'Profil enregistré.', error: false });
      router.refresh();
    } catch {
      setMessage({ text: 'Connexion impossible.', error: true });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <label className="grid gap-1.5 text-sm text-steel-300">
        Pseudo chess.com
        <input
          maxLength={30}
          className="input"
          placeholder="ex. MagnusCarlsen"
          value={values.chesscom_username}
          onChange={set('chesscom_username')}
          autoCapitalize="none"
          spellCheck={false}
        />
        <span className="text-[13px] text-steel-500">Celui que tu utilises sur chess.com.</span>
      </label>
      <label className="grid gap-1.5 text-sm text-steel-300">
        Nom affiché
        <input required minLength={2} maxLength={40} className="input" value={values.display_name} onChange={set('display_name')} />
      </label>
      <label className="grid gap-1.5 text-sm text-steel-300">
        Pays <span className="text-[13px] text-steel-500">(optionnel)</span>
        <input maxLength={40} className="input" placeholder="Canada, États-Unis, Chine, RDC…" value={values.country} onChange={set('country')} />
      </label>
      <details className="rounded-xl border border-gold/15 px-4 py-3 text-sm text-steel-500" open={Boolean(initial.lichess_username)}>
        <summary className="cursor-pointer select-none hover:text-accent-400">Lichess (optionnel)</summary>
        <input
          maxLength={30}
          className="input mt-3 w-full"
          placeholder="Pseudo Lichess"
          value={values.lichess_username}
          onChange={set('lichess_username')}
          autoCapitalize="none"
          spellCheck={false}
        />
        <p className="mt-2 text-[13px]">Seulement si l&apos;organisateur crée un tournoi sur Lichess.</p>
      </details>
      <Button type="submit" disabled={loading} className="py-3">
        {loading ? 'Vérification…' : 'Enregistrer'}
      </Button>
      {message && <p className={message.error ? 'text-sm text-loss' : 'text-sm text-accent-400'}>{message.text}</p>}
    </form>
  );
}
