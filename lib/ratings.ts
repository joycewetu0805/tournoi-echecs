import { getDb, nowIso } from './db';
import { fetchChesscomRatings } from './chess';

/** Met a jour l'Elo chess.com d'un joueur. Renvoie false si chess.com n'a pas repondu. */
export async function refreshChesscomRatings(userId: string) {
  const db = getDb();
  const user = db.prepare('select chesscom_username from users where id = ?').get(userId) as
    | { chesscom_username: string | null }
    | undefined;
  if (!user?.chesscom_username) return false;
  const ratings = await fetchChesscomRatings(user.chesscom_username).catch(() => null);
  if (!ratings) return false;
  db.prepare(
    'update users set chesscom_rapid = ?, chesscom_blitz = ?, chesscom_bullet = ?, chesscom_updated_at = ? where id = ?'
  ).run(ratings.rapid, ratings.blitz, ratings.bullet, nowIso(), userId);
  return true;
}

/** Rafraichit les joueurs dont l'Elo chess.com date de plus de `maxAgeMinutes` (appele par le cron). */
export async function refreshStaleRatings(maxAgeMinutes = 30) {
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60 * 1000).toISOString();
  const stale = getDb()
    .prepare(
      `select id from users where chesscom_username is not null
       and (chesscom_updated_at is null or chesscom_updated_at < ?)
       order by chesscom_updated_at limit 50`
    )
    .all(cutoff) as { id: string }[];
  let refreshed = 0;
  for (const { id } of stale) {
    if (await refreshChesscomRatings(id)) refreshed += 1;
  }
  return refreshed;
}
