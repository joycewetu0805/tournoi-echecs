import { profileLink } from '@/lib/chess';

export type PodiumPlayer = { id: string; name: string; username: string | null; rating: number | null; value?: string };

const STEPS = [
  { place: 2, medal: 'medal-silver', height: 'h-24 md:h-28' },
  { place: 1, medal: 'medal-gold', height: 'h-32 md:h-40' },
  { place: 3, medal: 'medal-bronze', height: 'h-16 md:h-20' }
];

/** Podium du top 3 (Elo chess.com rapide, ou `value` si fourni). Ordre visuel : 2e, 1er, 3e. */
export function Podium({ players }: { players: PodiumPlayer[] }) {
  if (players.length === 0) return null;
  return (
    <div className="mx-auto grid w-full max-w-2xl grid-cols-3 items-end gap-2 border-b border-gold/40 sm:gap-4">
      {STEPS.map(({ place, medal, height }) => {
        const player = players[place - 1];
        return (
          <div key={place} className="flex min-w-0 flex-col items-center">
            {player ? (
              <>
                <span className={`medal ${medal}`}>{place}</span>
                <span className="mt-3 max-w-full truncate text-center font-display text-lg font-semibold text-steel-100 sm:text-xl">
                  {player.name}
                </span>
                {player.username && (
                  <a
                    href={profileLink('chesscom', player.username)}
                    target="_blank"
                    rel="noreferrer"
                    className="max-w-full truncate text-[13px] text-steel-500 hover:text-accent-400"
                  >
                    {player.username}
                  </a>
                )}
                <span className="mt-1 text-base font-semibold tabular-nums text-accent-400">{player.value ?? player.rating ?? '—'}</span>
              </>
            ) : (
              <span className="text-[13px] text-steel-700">—</span>
            )}
            <div
              className={`mt-3 flex w-full items-start justify-center rounded-t-lg border border-b-0 border-gold/30 bg-gradient-to-b from-base-700 to-base-850 pt-2 ${height}`}
            >
              <span className="text-2xl font-semibold text-gold/80">{place}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
