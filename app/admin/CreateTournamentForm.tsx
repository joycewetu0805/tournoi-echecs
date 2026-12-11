'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

const inputClass = 'input';

export function CreateTournamentForm() {
  const router = useRouter();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [format, setFormat] = useState<'swiss' | 'round_robin'>('swiss');

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const local = String(form.get('start_at') ?? '');
    if (!local) {
      setMessage({ text: 'Choisis une date de début.', error: true });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch('/api/admin/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.get('name'),
          platform: form.get('platform'),
          format,
          rounds: Number(form.get('rounds') ?? 5),
          time_control: form.get('time_control'),
          // date-heure locale du navigateur -> ISO UTC
          start_at: new Date(local).toISOString()
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage({ text: data.error ?? 'Erreur inconnue.', error: true });
        return;
      }
      formElement.reset();
      setMessage({ text: 'Tournoi créé. Les inscriptions sont ouvertes.', error: false });
      router.refresh();
    } catch {
      setMessage({ text: 'Connexion impossible.', error: true });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
      <label className="grid min-w-0 gap-1.5 text-sm text-steel-300 md:col-span-2">
        Nom
        <input name="name" required minLength={3} maxLength={60} className={inputClass} placeholder="Open international des amis" />
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm text-steel-300">
        Plateforme
        <select name="platform" className={inputClass} defaultValue="chesscom">
          <option value="chesscom">chess.com (les joueurs se défient eux-mêmes)</option>
          <option value="lichess">Lichess (parties créées automatiquement)</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm text-steel-300">
        Format
        <select className={inputClass} value={format} onChange={(event) => setFormat(event.target.value as 'swiss' | 'round_robin')}>
          <option value="swiss">Système suisse</option>
          <option value="round_robin">Toutes rondes (chacun contre chacun)</option>
        </select>
      </label>
      {format === 'swiss' && (
        <label className="grid min-w-0 gap-1.5 text-sm text-steel-300">
          Nombre de rondes
          <input name="rounds" type="number" min={1} max={15} defaultValue={5} className={inputClass} />
        </label>
      )}
      <label className="grid min-w-0 gap-1.5 text-sm text-steel-300">
        Cadence (minutes + incrément, ex. 10+5)
        <input name="time_control" required pattern="\d{1,3}\+\d{1,2}" defaultValue="10+5" className={inputClass} />
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm text-steel-300">
        Début (ton heure locale)
        <input name="start_at" type="datetime-local" required className={inputClass} />
      </label>
      <div className="flex flex-col gap-2 md:col-span-2">
        <Button type="submit" disabled={loading}>
          {loading ? 'Création…' : 'Créer le tournoi'}
        </Button>
        {message && <p className={message.error ? 'text-sm text-loss' : 'text-sm text-accent-400'}>{message.text}</p>}
      </div>
    </form>
  );
}
