// Classement d'un tournoi calcule a partir des matchs (pas de table a synchroniser).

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

export function computeStandings(playerIds: string[], matches: StandingMatch[]): Standing[] {
  const table = new Map<string, Standing>();
  for (const id of playerIds) {
    table.set(id, { player_id: id, points: 0, wins: 0, draws: 0, losses: 0, played: 0, buchholz: 0, opponents: [], hadBye: false });
  }

  for (const match of matches) {
    const p1 = table.get(match.player1_id);
    if (!p1) continue;

    if (!match.player2_id) {
      // bye = 1 point
      p1.hadBye = true;
      if (match.status !== 'scheduled') {
        p1.points += 1;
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
      p1.points += 0.5;
      p2.points += 0.5;
      p1.draws += 1;
      p2.draws += 1;
    } else if (match.winner_id === p1.player_id) {
      p1.points += 1;
      p1.wins += 1;
      p2.losses += 1;
    } else if (match.winner_id === p2.player_id) {
      p2.points += 1;
      p2.wins += 1;
      p1.losses += 1;
    }
  }

  // Buchholz : somme des points des adversaires (departage classique en suisse)
  for (const standing of table.values()) {
    standing.buchholz = standing.opponents.reduce((sum, id) => sum + (table.get(id)?.points ?? 0), 0);
  }

  return [...table.values()].sort((a, b) => b.points - a.points || b.buchholz - a.buchholz || b.wins - a.wins);
}
