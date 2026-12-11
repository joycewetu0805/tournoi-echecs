// Classement d'un tournoi calcule a partir des matchs (pas de table a synchroniser).
// Bareme championnat : victoire 3, nulle 1, defaite 0.

import { DRAW_POINTS, WIN_POINTS } from './scoring.ts';

export type StandingMatch = {
  player1_id: string;
  player2_id: string | null;
  status: 'scheduled' | 'completed' | 'draw' | 'forfeit';
  winner_id: string | null;
};

export type Standing = {
  player_id: string;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  played: number;
  buchholz: number;
  opponents: string[];
  hadBye: boolean;
};

export type StandingOptions = {
  /** Suisse : l'exempt marque une victoire. Championnat : simple journee de repos (0 point). */
  byeCountsAsWin?: boolean;
};

export function computeStandings(playerIds: string[], matches: StandingMatch[], options: StandingOptions = {}): Standing[] {
  const byeCountsAsWin = options.byeCountsAsWin ?? true;
  const table = new Map<string, Standing>();
  for (const id of playerIds) {
    table.set(id, { player_id: id, points: 0, wins: 0, draws: 0, losses: 0, played: 0, buchholz: 0, opponents: [], hadBye: false });
  }

  for (const match of matches) {
    const p1 = table.get(match.player1_id);
    if (!p1) continue;

    if (!match.player2_id) {
      p1.hadBye = true;
      if (byeCountsAsWin && match.status !== 'scheduled') {
        p1.points += WIN_POINTS;
        p1.wins += 1;
      }
      continue;
    }

    const p2 = table.get(match.player2_id);
    if (!p2) continue;
    p1.opponents.push(p2.player_id);
    p2.opponents.push(p1.player_id);
    if (match.status === 'scheduled') continue;

    p1.played += 1;
    p2.played += 1;
    if (match.status === 'draw' || (match.status === 'completed' && !match.winner_id)) {
      p1.points += DRAW_POINTS;
      p2.points += DRAW_POINTS;
      p1.draws += 1;
      p2.draws += 1;
    } else if (match.winner_id === p1.player_id) {
      p1.points += WIN_POINTS;
      p1.wins += 1;
      p2.losses += 1;
    } else if (match.winner_id === p2.player_id) {
      p2.points += WIN_POINTS;
      p2.wins += 1;
      p1.losses += 1;
    }
  }

  // Buchholz : somme des points des adversaires (departage classique en suisse)
  for (const standing of table.values()) {
    standing.buchholz = standing.opponents.reduce((sum, id) => sum + (table.get(id)?.points ?? 0), 0);
  }

  // Departage : points, puis nombre de victoires, puis Buchholz.
  return [...table.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || b.buchholz - a.buchholz);
}
