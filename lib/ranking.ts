// Fonctions pures de classement (sans base de données, testables).

import { pointsFor } from './scoring.ts';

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

/** Classement général façon championnat : points (V 3, N 1, D 0), puis victoires, puis moins de défaites, puis Elo chess.com rapide. */
export function rankByPoints(records: PlayerRecord[]): RankedRecord[] {
  return records
    .map((r) => {
      const played = r.wins + r.draws + r.losses;
      return { ...r, played, points: pointsFor(r.wins, r.draws), winRate: played ? Math.round((r.wins / played) * 100) : 0 };
    })
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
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
