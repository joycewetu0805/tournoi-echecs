'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

const OPTIONS = [
  { value: '', label: 'Saisir un résultat…' },
  { value: '1-0', label: '1-0 (le 1er joueur gagne)' },
  { value: '0-1', label: '0-1 (le 2e joueur gagne)' },
  { value: 'draw', label: '½-½ (nulle)' },
  { value: 'forfeit1', label: 'Forfait du 2e joueur' },
  { value: 'forfeit2', label: 'Forfait du 1er joueur' },
  { value: 'reset', label: 'Remettre à jouer' }
];

export function ResultSelect({ matchId }: { matchId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const result = event.target.value;
    event.target.value = '';
    if (!result) return;
    setLoading(true);
    setError(null);
    const response = await fetch(`/api/admin/matches/${matchId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'result', result })
    }).catch(() => null);
    const data = response ? await response.json().catch(() => ({})) : {};
    setLoading(false);
    if (!response?.ok) {
      setError(data.error ?? 'Erreur.');
      return;
    }
    router.refresh();
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <select
        disabled={loading}
        onChange={onChange}
        defaultValue=""
        className="rounded-xl border border-gold/25 bg-base-900/70 px-3 py-2 text-[13px] text-steel-100"
      >
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && <span className="text-[13px] text-loss">{error}</span>}
    </span>
  );
}
