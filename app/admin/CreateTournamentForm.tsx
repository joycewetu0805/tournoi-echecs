'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DEFAULT_TIME_CONTROL, TIME_CONTROL_GROUPS } from '@/lib/timeControls';

const inputClass = 'input';

/**
 * Un seul format, simple : phase de classement en suisse aller-retour, puis playoffs
 * (quarts / demies / finale) avec les mieux classés. Toujours sur chess.com.
 */
export function CreateTournamentForm() {
  const router = useRouter();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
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
          platform: 'chesscom',
          format: 'swiss',
          playoffs: true,
          rounds: Number(form.get('rounds') ?? 3),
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
      <div className="rounded-xl border border-gold/25 bg-base-900/50 p-4 text-[13px] leading-relaxed text-steel-300 md:col-span-2">
        <p className="font-semibold text-accent-400">Comment se déroule le tournoi</p>
        <ol className="mt-2 list-inside list-decimal space-y-1">
          <li>Inscriptions jusqu&apos;au lancement, puis plus aucune entrée.</li>
          <li>
            <strong>Phase de classement</strong> : à chaque ronde, chacun affronte un adversaire de son niveau en aller-retour
            (2 parties). Victoire 3 pts, nulle 1, défaite 0.
          </li>
          <li>
            <strong>Playoffs</strong> : les 8 meilleurs (4 s&apos;il y a moins de 8 joueurs) jouent quarts, demies et finale, niveau par
            niveau : 1er contre 2e, 3e contre 4e…
          </li>
        </ol>
      </div>
      <label className="grid min-w-0 gap-1.5 text-sm text-steel-300 md:col-span-2">
        Nom
        <input name="name" required minLength={3} maxLength={60} className={inputClass} placeholder="Open international des amis" />
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm text-steel-300">
        Rondes de la phase de classement
        <input name="rounds" type="number" min={1} max={15} defaultValue={3} className={inputClass} />
        <span className="text-xs text-steel-500">
          Chaque ronde = 2 parties par joueur. Avec un nombre impair d&apos;inscrits, tout le monde se rencontre (chacun a 1 ronde de
          repos) pour que tous jouent le même nombre de parties.
        </span>
      </label>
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
