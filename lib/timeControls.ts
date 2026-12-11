/** Cadences proposées par chess.com (parties en direct), au format minutes+incrément. */
export const TIME_CONTROL_GROUPS = [
  {
    label: 'Bullet (moins de 3 min)',
    options: [
      { value: '1+0', label: '1 min' },
      { value: '1+1', label: '1 | 1' },
      { value: '2+1', label: '2 | 1' }
    ]
  },
  {
    label: 'Blitz (3 à 9 min)',
    options: [
      { value: '3+0', label: '3 min' },
      { value: '3+2', label: '3 | 2' },
      { value: '5+0', label: '5 min' },
      { value: '5+5', label: '5 | 5' }
    ]
  },
  {
    label: 'Rapide (10 min et plus)',
    options: [
      { value: '10+0', label: '10 min' },
      { value: '10+5', label: '10 | 5' },
      { value: '15+10', label: '15 | 10' },
      { value: '20+0', label: '20 min' },
      { value: '30+0', label: '30 min' },
      { value: '60+0', label: '60 min' }
    ]
  }
] as const;

export const DEFAULT_TIME_CONTROL = '10+5';

/** "10+5" -> "10 | 5", "10+0" -> "10 min" (comme sur chess.com). */
export function formatTimeControl(value: string) {
  const match = /^(\d{1,3})\+(\d{1,2})$/.exec(value.trim());
  if (!match) return value;
  return match[2] === '0' ? `${match[1]} min` : `${match[1]} | ${match[2]}`;
}
