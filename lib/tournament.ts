import { getDb, newId, nowIso, logAdminAction, type MatchRow, type PublicUser, type TournamentRow } from './db';
import { HttpError } from './auth';
import { computeEloDelta } from './elo';
import { computeStandings } from './standings';
import { leaguePairings, leagueRoundCount, roundRobinRoundCount, swissPairings, type Pairing } from './pairing';
import { notifyFinished, notifyResult, notifyRound } from './mail';
import { createLichessGame, findChesscomResult, findLichessResult, normalizeUsername } from './chess';

export type Participant = Pick<
  PublicUser,
  'id' | 'display_name' | 'country' | 'elo' | 'chesscom_username' | 'lichess_username'
>;

export function getTournament(id: string) {
  return getDb().prepare('select * from tournaments where id = ?').get(id) as TournamentRow | undefined;
}

export function requireTournament(id: string) {
  const tournament = getTournament(id);
  if (!tournament) throw new HttpError(404, 'Tournoi introuvable.');
  return tournament;
}

export function listTournaments() {
  return getDb()
    .prepare(
      `select t.*, (select count(*) from registrations r where r.tournament_id = t.id) as player_count
       from tournaments t
       order by case t.status when 'running' then 0 when 'registration' then 1 else 2 end, t.start_at desc`
    )
    .all() as (TournamentRow & { player_count: number })[];
}

export function getParticipants(tournamentId: string) {
  return getDb()
    .prepare(
      `select u.id, u.display_name, u.country, u.elo, u.chesscom_username, u.lichess_username
       from registrations r join users u on u.id = r.user_id
       where r.tournament_id = ? order by u.elo desc, r.created_at`
    )
    .all(tournamentId) as Participant[];
}

export function getMatches(tournamentId: string) {
  return getDb()
    .prepare('select * from matches where tournament_id = ? order by round_no, board')
    .all(tournamentId) as MatchRow[];
}

export function getStandings(tournamentId: string) {
  const participants = getParticipants(tournamentId);
  const tournament = getTournament(tournamentId);
  return computeStandings(
    participants.map((p) => p.id),
    getMatches(tournamentId),
    { byeCountsAsWin: tournament?.format !== 'round_robin' }
  );
}

export function platformUsername(user: Pick<PublicUser, 'chesscom_username' | 'lichess_username'>, platform: TournamentRow['platform']) {
  return platform === 'chesscom' ? user.chesscom_username : user.lichess_username;
}

// ---------- Rondes ----------

function buildPairings(tournament: TournamentRow, roundNo: number): Pairing[] {
  const participants = getParticipants(tournament.id);
  if (tournament.format === 'round_robin') {
    // ordre fixe (par date d'inscription) pour que la methode du cercle reste coherente d'une ronde a l'autre
    const ordered = getDb()
      .prepare('select user_id from registrations where tournament_id = ? order by created_at, user_id')
      .all(tournament.id) as { user_id: string }[];
    return leaguePairings(
      ordered.map((r) => r.user_id),
      roundNo
    );
  }
  const standings = getStandings(tournament.id);
  return swissPairings(
    standings.map((s) => ({
      id: s.player_id,
      points: s.points,
      elo: participants.find((p) => p.id === s.player_id)?.elo ?? 1200,
      opponents: s.opponents,
      hadBye: s.hadBye
    }))
  );
}

async function createRound(tournament: TournamentRow, roundNo: number) {
  const db = getDb();
  const pairings = buildPairings(tournament, roundNo);
  const insert = db.prepare(
    `insert into matches (id, tournament_id, round_no, board, player1_id, player2_id, status, winner_id, result_source)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const created: { id: string; white: string; black: string }[] = [];

  db.transaction(() => {
    pairings.forEach((pairing, index) => {
      const id = newId();
      if (pairing.black === null) {
        insert.run(id, tournament.id, roundNo, index + 1, pairing.white, null, 'completed', pairing.white, 'bye');
      } else {
        insert.run(id, tournament.id, roundNo, index + 1, pairing.white, pairing.black, 'scheduled', null, null);
        created.push({ id, white: pairing.white, black: pairing.black });
      }
    });
    db.prepare('update tournaments set current_round = ?, status = ? where id = ?').run(roundNo, 'running', tournament.id);
  })();

  if (tournament.platform === 'lichess') {
    await createLichessGamesFor(tournament, created);
  }
  notifyRound(
    tournament,
    roundNo,
    pairings.map((p) => ({ player1_id: p.white, player2_id: p.black }))
  );
}

async function createLichessGamesFor(tournament: TournamentRow, matches: { id: string; white: string; black: string }[]) {
  const db = getDb();
  const users = new Map(getParticipants(tournament.id).map((p) => [p.id, p]));
  for (const match of matches) {
    const white = users.get(match.white)?.lichess_username;
    const black = users.get(match.black)?.lichess_username;
    if (!white || !black) continue;
    const game = await createLichessGame({ white, black, timeControl: tournament.time_control, name: tournament.name }).catch(
      () => null
    );
    if (game) {
      db.prepare('update matches set game_url = ?, external_game_id = ?, updated_at = ? where id = ?').run(
        game.url,
        game.id,
        nowIso(),
        match.id
      );
    }
  }
}

/** Recree le lien Lichess d'un match (si la creation automatique a echoue ou si le defi a expire). */
export async function recreateLichessGame(matchId: string) {
  const match = getDb().prepare('select * from matches where id = ?').get(matchId) as MatchRow | undefined;
  if (!match || !match.player2_id || match.status !== 'scheduled') throw new HttpError(400, 'Match non jouable.');
  const tournament = requireTournament(match.tournament_id);
  if (tournament.platform !== 'lichess') throw new HttpError(400, 'Disponible uniquement pour Lichess.');
  await createLichessGamesFor(tournament, [{ id: match.id, white: match.player1_id, black: match.player2_id }]);
}

export async function startTournament(tournamentId: string, adminId: string) {
  const tournament = requireTournament(tournamentId);
  if (tournament.status !== 'registration') throw new HttpError(400, 'Le tournoi a déjà commencé.');
  const participants = getParticipants(tournamentId);
  if (participants.length < 2) throw new HttpError(400, 'Il faut au moins 2 joueurs inscrits.');
  const missing = participants.filter((p) => !platformUsername(p, tournament.platform));
  if (missing.length) {
    throw new HttpError(400, `Pseudo manquant pour : ${missing.map((p) => p.display_name).join(', ')}`);
  }

  if (tournament.format === 'round_robin') {
    tournament.rounds = leagueRoundCount(participants.length, tournament.legs);
    getDb().prepare('update tournaments set rounds = ? where id = ?').run(tournament.rounds, tournamentId);
  } else {
    // pas plus de rondes que d'adversaires possibles
    tournament.rounds = Math.min(tournament.rounds, roundRobinRoundCount(participants.length));
    getDb().prepare('update tournaments set rounds = ? where id = ?').run(tournament.rounds, tournamentId);
  }

  await createRound(tournament, 1);
  logAdminAction(adminId, 'start_tournament', tournamentId, { players: participants.length, rounds: tournament.rounds });
}

export async function advanceTournament(tournamentId: string, adminId: string) {
  const tournament = requireTournament(tournamentId);
  if (tournament.status !== 'running') throw new HttpError(400, "Le tournoi n'est pas en cours.");
  const pending = getDb()
    .prepare("select count(*) as n from matches where tournament_id = ? and round_no = ? and status = 'scheduled'")
    .get(tournamentId, tournament.current_round) as { n: number };
  if (pending.n > 0) throw new HttpError(400, `${pending.n} partie(s) de la ronde ${tournament.current_round} sans résultat.`);

  if (tournament.current_round >= tournament.rounds) {
    getDb().prepare("update tournaments set status = 'finished' where id = ?").run(tournamentId);
    logAdminAction(adminId, 'finish_tournament', tournamentId);
    notifyFinished(tournament, getStandings(tournamentId));
    return { finished: true as const };
  }

  await createRound(tournament, tournament.current_round + 1);
  logAdminAction(adminId, 'next_round', tournamentId, { round: tournament.current_round + 1 });
  return { finished: false as const, round: tournament.current_round + 1 };
}

// ---------- Resultats + ELO ----------

export type ResultInput =
  | { kind: 'win'; winnerId: string }
  | { kind: 'draw' }
  | { kind: 'forfeit'; winnerId: string }
  | { kind: 'reset' };

export function setMatchResult(matchId: string, result: ResultInput, source: 'manual' | 'auto', extra: { gameUrl?: string; externalId?: string } = {}) {
  const db = getDb();
  db.transaction(() => {
    const match = db.prepare('select * from matches where id = ?').get(matchId) as MatchRow | undefined;
    if (!match) throw new HttpError(404, 'Match introuvable.');
    if (!match.player2_id) throw new HttpError(400, 'Un bye ne se modifie pas.');
    if ('winnerId' in result && ![match.player1_id, match.player2_id].includes(result.winnerId)) {
      throw new HttpError(400, "Le gagnant doit être l'un des deux joueurs.");
    }

    // 1. Annuler l'ELO deja applique (correction d'un resultat)
    if (match.elo_applied) {
      const history = db.prepare('select user_id, delta from elo_history where match_id = ?').all(matchId) as {
        user_id: string;
        delta: number;
      }[];
      for (const row of history) {
        db.prepare('update users set elo = elo - ?, matches_played = max(matches_played - 1, 0) where id = ?').run(
          row.delta,
          row.user_id
        );
      }
      db.prepare('delete from elo_history where match_id = ?').run(matchId);
    }

    const status = result.kind === 'win' ? 'completed' : result.kind === 'reset' ? 'scheduled' : result.kind;
    const winnerId = 'winnerId' in result ? result.winnerId : null;
    db.prepare(
      `update matches set status = ?, winner_id = ?, result_source = ?, elo_applied = 0,
         game_url = coalesce(?, game_url), external_game_id = coalesce(?, external_game_id), updated_at = ?
       where id = ?`
    ).run(status, winnerId, result.kind === 'reset' ? null : source, extra.gameUrl ?? null, extra.externalId ?? null, nowIso(), matchId);

    // 2. Appliquer l'ELO (pas sur un forfait : aucune partie n'a ete jouee)
    if (result.kind === 'win' || result.kind === 'draw') {
      const players = db.prepare('select id, elo, matches_played from users where id in (?, ?)').all(match.player1_id, match.player2_id) as {
        id: string;
        elo: number;
        matches_played: number;
      }[];
      const p1 = players.find((p) => p.id === match.player1_id)!;
      const p2 = players.find((p) => p.id === match.player2_id)!;
      const score1 = result.kind === 'draw' ? 0.5 : winnerId === p1.id ? 1 : 0;
      const delta1 = computeEloDelta(p1.elo, p2.elo, score1, p1.matches_played < 10 ? 40 : 20);
      const delta2 = computeEloDelta(p2.elo, p1.elo, 1 - score1, p2.matches_played < 10 ? 40 : 20);
      for (const [player, delta] of [
        [p1, delta1],
        [p2, delta2]
      ] as const) {
        db.prepare('update users set elo = elo + ?, matches_played = matches_played + 1 where id = ?').run(delta, player.id);
        db.prepare(
          'insert into elo_history (user_id, tournament_id, match_id, before_elo, after_elo, delta) values (?, ?, ?, ?, ?, ?)'
        ).run(player.id, match.tournament_id, matchId, player.elo, player.elo + delta, delta);
      }
      db.prepare('update matches set elo_applied = 1 where id = ?').run(matchId);
    }
  })();
  if (result.kind !== 'reset') notifyResult(matchId);
}

/** Cherche le resultat d'une partie sur chess.com / Lichess et l'enregistre s'il existe. */
export async function syncMatch(matchId: string) {
  const db = getDb();
  const match = db.prepare('select * from matches where id = ?').get(matchId) as MatchRow | undefined;
  if (!match || !match.player2_id || match.status !== 'scheduled') return { updated: false };
  const tournament = requireTournament(match.tournament_id);
  const players = db
    .prepare('select id, chesscom_username, lichess_username from users where id in (?, ?)')
    .all(match.player1_id, match.player2_id) as Pick<PublicUser, 'id' | 'chesscom_username' | 'lichess_username'>[];
  const p1 = players.find((p) => p.id === match.player1_id);
  const p2 = players.find((p) => p.id === match.player2_id);
  const u1 = p1 && platformUsername(p1, tournament.platform);
  const u2 = p2 && platformUsername(p2, tournament.platform);
  if (!u1 || !u2) return { updated: false };

  // on ne prend que les parties jouees apres la creation du match (moins 5 min de marge)
  const sinceMs = new Date(match.created_at).getTime() - 5 * 60 * 1000;
  const outcome =
    tournament.platform === 'lichess'
      ? await findLichessResult({ gameId: match.external_game_id, player1: u1, player2: u2, sinceMs })
      : await findChesscomResult({ player1: u1, player2: u2, sinceMs });
  if (!outcome) return { updated: false };

  const winnerId =
    outcome.winner === null ? null : outcome.winner === normalizeUsername(u1) ? match.player1_id : match.player2_id;
  setMatchResult(matchId, winnerId ? { kind: 'win', winnerId } : { kind: 'draw' }, 'auto', {
    gameUrl: outcome.url,
    externalId: outcome.externalId
  });
  return { updated: true };
}

export async function syncRunningTournaments() {
  const pending = getDb()
    .prepare(
      `select m.id from matches m join tournaments t on t.id = m.tournament_id
       where t.status = 'running' and m.status = 'scheduled' and m.player2_id is not null`
    )
    .all() as { id: string }[];
  let updated = 0;
  for (const { id } of pending) {
    try {
      if ((await syncMatch(id)).updated) updated += 1;
    } catch (error) {
      console.warn('sync', id, error);
    }
  }
  return { checked: pending.length, updated };
}
