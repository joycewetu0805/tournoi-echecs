import { getDb } from '@/lib/db';
import type { PodiumPlayer } from './Podium';

/** Top N par Elo chess.com rapide (joueurs sans Elo exclus). */
export function topRapidPlayers(limit = 3): PodiumPlayer[] {
  return (
    getDb()
      .prepare(
        `select id, display_name as name, chesscom_username as username, chesscom_rapid as rating
         from users where chesscom_rapid is not null order by chesscom_rapid desc limit ?`
      )
      .all(limit) as PodiumPlayer[]
  );
}
