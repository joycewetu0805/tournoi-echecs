'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

const OPTIONS = [
  { value: '', label: 'Saisir un resultat...' },
  { value: '1-0', label: '1-0 (blancs gagnent)' },
  { value: '0-1', label: '0-1 (noirs gagnent)' },
  { value: 'draw', label: '½-½ (nulle)' },
  { value: 'forfeit1', label: 'Forfait des noirs' },
  { value: 'forfeit2', label: 'Forfait des blancs' },
  { value: 'reset', label: 'Remettre a jouer' }
];

export function ResultSelect({ matchId, player1Id, player2Id }: { matchId: string; player1Id: string; player2Id: string }) {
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
      body: JSON.stringify({ action: 'result', result, player1_id: player1Id, player2_id: player2Id })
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
        className="rounded-xl border border-white/10 bg-base-800 px-3 py-2 text-xs"
      >
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </span>
  );
}
