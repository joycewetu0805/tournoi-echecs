import { getDb } from './db';
import type { PlayerRecord } from './ranking';

export { rankByPoints, rankByRating, type PlayerRecord, type RankedRecord } from './ranking';

/**
 * Bilan de chaque joueur sur les parties des tournois du site (les exemptions ne comptent pas,
 * un forfait compte comme une victoire pour celui qui le reçoit).
 */
export function playerRecords(): PlayerRecord[] {
  return getDb()
    .prepare(
      `select u.id, u.display_name, u.country, u.chesscom_username, u.chesscom_rapid, u.chesscom_blitz, u.chesscom_bullet, u.elo,
         coalesce(sum(case when m.status in ('completed','forfeit') and m.winner_id = u.id then 1 else 0 end), 0) as wins,
         coalesce(sum(case when m.id is not null and (m.status = 'draw' or (m.status = 'completed' and m.winner_id is null)) then 1 else 0 end), 0) as draws,
         coalesce(sum(case when m.status in ('completed','forfeit') and m.winner_id is not null and m.winner_id != u.id then 1 else 0 end), 0) as losses
       from users u
       left join matches m on m.player2_id is not null and (m.player1_id = u.id or m.player2_id = u.id)
       group by u.id
       limit 500`
    )
    .all() as PlayerRecord[];
}
