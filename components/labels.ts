import type { MatchRow, TournamentRow } from '@/lib/db';

export const PLATFORM_LABEL: Record<TournamentRow['platform'], string> = {
  lichess: 'Lichess',
  chesscom: 'chess.com'
};

export const FORMAT_LABEL: Record<TournamentRow['format'], string> = {
  swiss: 'Systeme suisse',
  round_robin: 'Toutes rondes'
};

export const STATUS_LABEL: Record<TournamentRow['status'], string> = {
  registration: 'Inscriptions ouvertes',
  running: 'En cours',
  finished: 'Termine'
};

export function resultLabel(match: MatchRow) {
  if (!match.player2_id) return 'Bye';
  if (match.status === 'scheduled') return 'A jouer';
  if (match.status === 'draw' || (match.status === 'completed' && !match.winner_id)) return '½-½';
  const score = match.winner_id === match.player1_id ? '1-0' : '0-1';
  return match.status === 'forfeit' ? `${score} (forfait)` : score;
}
