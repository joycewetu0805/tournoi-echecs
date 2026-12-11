import { profileLink } from '@/lib/chess';

/** « Nom (pseudo chess.com · Elo) » : pour savoir contre qui on joue. */
export function PlayerTag({
  name,
  username,
  rating,
  highlight = false
}: {
  name: string;
  username?: string | null;
  rating?: number | null;
  highlight?: boolean;
}) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <span className={highlight ? 'font-semibold text-accent-400' : 'font-medium text-steel-100'}>{name}</span>
      {username && (
        <span className="text-[13px] text-steel-500">
          (
          <a href={profileLink('chesscom', username)} target="_blank" rel="noreferrer" className="hover:text-accent-400">
            {username}
          </a>
          {rating ? ` · ${rating}` : ''})
        </span>
      )}
    </span>
  );
}
