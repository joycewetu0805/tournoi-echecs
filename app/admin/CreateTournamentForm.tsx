'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DEFAULT_TIME_CONTROL, TIME_CONTROL_GROUPS } from '@/lib/timeControls';

const inputClass = 'input';

export function CreateTournamentForm() {
  const router = useRouter();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  // « league2 » = championnat aller-retour (format round_robin, 2 phases)
  const [format, setFormat] = useState<'swiss' | 'league' | 'league2'>('league2');
  const [timeControl, setTimeControl] = useState<string>(DEFAULT_TIME_CONTROL);
  const custom = timeControl === 'custom';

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
          format: format === 'swiss' ? 'swiss' : 'round_robin',
          legs: format === 'league2' ? 2 : 1,
          rounds: Number(form.get('rounds') ?? 5),
          time_control: custom ? form.get('time_control_custom') : timeControl,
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
      setTimeControl(DEFAULT_TIME_CONTROL);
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
        <select className={inputClass} value={format} onChange={(event) => setFormat(event.target.value as 'swiss' | 'league' | 'league2')}>
          <option value="league2">Championnat aller-retour</option>
          <option value="league">Championnat (aller simple)</option>
          <option value="swiss">Système suisse</option>
        </select>
        <span className="text-xs text-steel-500">
          {format === 'league2'
            ? 'Chacun affronte chaque adversaire 2 fois (aller puis retour, couleurs inversées). 4 joueurs → 6 journées.'
            : format === 'league'
              ? 'Chacun affronte chaque adversaire 1 fois. 4 joueurs → 3 journées.'
              : 'Les joueurs à égalité de points s’affrontent, sans revanche. Tu choisis le nombre de rondes.'}
        </span>
      </label>
      {format === 'swiss' && (
        <label className="grid min-w-0 gap-1.5 text-sm text-steel-300">
          Nombre de rondes
          <input name="rounds" type="number" min={1} max={15} defaultValue={5} className={inputClass} />
          <span className="text-xs text-steel-500">Conseil : 4 à 8 joueurs → 3 ou 4 rondes, 9 à 16 joueurs → 4 ou 5 rondes.</span>
        </label>
      )}
      <label className="grid min-w-0 gap-1.5 text-sm text-steel-300">
        Cadence chess.com
        <select className={inputClass} value={timeControl} onChange={(event) => setTimeControl(event.target.value)}>
          {TIME_CONTROL_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
          <option value="custom">Personnalisée…</option>
        </select>
        <span className="text-xs text-steel-500">« 10 | 5 » = 10 minutes chacun, + 5 secondes à chaque coup joué.</span>
      </label>
      {custom && (
        <label className="grid min-w-0 gap-1.5 text-sm text-steel-300">
          Cadence personnalisée (minutes+secondes, ex. 25+10)
          <input name="time_control_custom" required pattern="\d{1,3}\+\d{1,2}" placeholder="25+10" className={inputClass} />
        </label>
      )}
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
