// Fonctions pures de classement (sans base de données, testables).

export type PlayerRecord = {
  id: string;
  display_name: string;
  country: string | null;
  chesscom_username: string | null;
  chesscom_rapid: number | null;
  chesscom_blitz: number | null;
  chesscom_bullet: number | null;
  elo: number;
  wins: number;
  draws: number;
  losses: number;
};

export type RankedRecord = PlayerRecord & { played: number; points: number; winRate: number };

/** Classement aux victoires : victoires, puis points (V + ½N), puis moins de défaites, puis Elo chess.com rapide. */
export function rankByWins(records: PlayerRecord[]): RankedRecord[] {
  return records
    .map((r) => {
      const played = r.wins + r.draws + r.losses;
      return { ...r, played, points: r.wins + r.draws / 2, winRate: played ? Math.round((r.wins / played) * 100) : 0 };
    })
    .sort(
      (a, b) =>
        b.wins - a.wins ||
        b.points - a.points ||
        a.losses - b.losses ||
        (b.chesscom_rapid ?? 0) - (a.chesscom_rapid ?? 0) ||
        a.display_name.localeCompare(b.display_name)
    );
}

/** Classement à l'Elo chess.com rapide (sans Elo en bas), puis Elo du site. */
export function rankByRating(records: PlayerRecord[]): PlayerRecord[] {
  return [...records].sort(
    (a, b) =>
      (a.chesscom_rapid === null ? 1 : 0) - (b.chesscom_rapid === null ? 1 : 0) ||
      (b.chesscom_rapid ?? 0) - (a.chesscom_rapid ?? 0) ||
      b.elo - a.elo
  );
}
