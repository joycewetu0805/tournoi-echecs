/** Petites illustrations au trait (SVG) pour « Comment ça marche ». */
export function StepIcon({ kind }: { kind: 'signup' | 'play' | 'results' }) {
  const common = { width: 56, height: 56, viewBox: '0 0 56 56', fill: 'none', stroke: '#C9A96A', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (kind === 'signup')
    return (
      <svg {...common}>
        <rect x="8" y="10" width="32" height="38" rx="4" />
        <circle cx="24" cy="24" r="6" />
        <path d="M14 40c2-5 6-7 10-7s8 2 10 7" />
        <path d="M44 18v10M39 23h10" />
      </svg>
    );
  if (kind === 'play')
    return (
      <svg {...common}>
        <rect x="8" y="8" width="40" height="40" rx="3" />
        <path d="M8 18h40M8 28h40M8 38h40M18 8v40M28 8v40M38 8v40" strokeOpacity="0.35" />
        <path d="M24 44v-5c0-3 1-5 3-7l-4-2 2-6c4 0 9 3 9 10v10z" fill="#C9A96A" fillOpacity="0.15" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M8 46h40" />
      <rect x="12" y="30" width="7" height="16" rx="1.5" />
      <rect x="24.5" y="22" width="7" height="24" rx="1.5" />
      <rect x="37" y="14" width="7" height="32" rx="1.5" fill="#C9A96A" fillOpacity="0.15" />
      <path d="M12 22l12-8 7 5 13-10" />
    </svg>
  );
}
