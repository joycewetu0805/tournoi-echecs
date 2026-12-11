import type { MatchRow, TournamentRow } from '@/lib/db';

export const PLATFORM_LABEL: Record<TournamentRow['platform'], string> = {
  chesscom: 'chess.com',
  lichess: 'Lichess'
};

export const FORMAT_LABEL: Record<TournamentRow['format'], string> = {
  swiss: 'Système suisse',
  round_robin: 'Toutes rondes'
};

export const STATUS_LABEL: Record<TournamentRow['status'], string> = {
  registration: 'Inscriptions ouvertes',
  running: 'En cours',
  finished: 'Terminé'
};

export type Category = 'rapid' | 'blitz' | 'bullet';

export const CATEGORY_LABEL: Record<Category, string> = {
  rapid: 'Rapide',
  blitz: 'Blitz',
  bullet: 'Bullet'
};

export type ChesscomRatings = {
  chesscom_rapid: number | null;
  chesscom_blitz: number | null;
  chesscom_bullet: number | null;
};

export function ratingFor(player: ChesscomRatings, category: Category) {
  return player[`chesscom_${category}`];
}

export function resultLabel(match: MatchRow) {
  if (!match.player2_id) return 'Exempt (1 pt)';
  if (match.status === 'scheduled') return 'À jouer';
  if (match.status === 'draw' || (match.status === 'completed' && !match.winner_id)) return '½-½';
  const score = match.winner_id === match.player1_id ? '1-0' : '0-1';
  return match.status === 'forfeit' ? `${score} (forfait)` : score;
}

/** « il y a 12 min », « il y a 3 h »… (rendu serveur, suffisant pour un ordre de grandeur) */
export function timeAgo(iso: string | null) {
  if (!iso) return 'jamais';
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `il y a ${hours} h`;
  return `il y a ${Math.round(hours / 24)} j`;
}
