import { getDb, newId, nowIso, logAdminAction, type MatchRow, type PublicUser, type TournamentRow } from './db';
import { HttpError } from './auth';
import { computeEloDelta } from './elo';
import { computeStandings } from './standings';
import { leaguePairings, leagueRoundCount, roundRobinRoundCount, swissPairings, type Pairing } from './pairing';
import { groupRoundCount, pairNeighbours, qualifierCount, resolveTie, stageLabel, usesFullSchedule, type TieOutcome } from './playoffs';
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
    .prepare('select * from matches where tournament_id = ? order by round_no, board, leg')
    .all(tournamentId) as MatchRow[];
}

/** Classement de la phase de classement (les playoffs n'y comptent pas). */
export function getStandings(tournamentId: string) {
  const participants = getParticipants(tournamentId);
  const tournament = getTournament(tournamentId);
  return computeStandings(
    participants.map((p) => p.id),
    getMatches(tournamentId).filter((m) => m.stage !== 'playoffs'),
    // championnat et suisse+playoffs : l'exempt a une ronde de repos (0 point), pour que tout le monde
    // soit compte sur le meme nombre de parties
    { byeCountsAsWin: tournament?.format !== 'round_robin' && !tournament?.playoffs }
  );
}

/** Rang de chaque joueur (1 = premier) a l'issue de la phase de classement. */
function seedRanks(tournamentId: string) {
  return new Map(getStandings(tournamentId).map((s, index) => [s.player_id, index + 1]));
}

export type PlayoffTie = {
  board: number;
  /** a = le mieux classe (tete de serie), b = l'autre */
  a: string;
  b: string;
  seedA: number;
  seedB: number;
  games: MatchRow[];
  outcome: TieOutcome;
};

export type PlayoffRound = { round: number; label: string; ties: PlayoffTie[] };

/** Tableau des playoffs, tour par tour. */
export function getPlayoffBracket(tournamentId: string): PlayoffRound[] {
  const matches = getMatches(tournamentId).filter((m) => m.stage === 'playoffs');
  if (!matches.length) return [];
  const seeds = seedRanks(tournamentId);
  const seedOf = (id: string) => seeds.get(id) ?? 99;
  const rounds = [...new Set(matches.map((m) => m.round_no))].sort((x, y) => x - y);
  return rounds.map((round) => {
    const games = matches.filter((m) => m.round_no === round);
    const boards = [...new Set(games.map((m) => m.board))].sort((x, y) => x - y);
    const ties = boards.map((board) => {
      const tieGames = games.filter((m) => m.board === board);
      const first = tieGames[0];
      const [a, b] = [first.player1_id, first.player2_id as string].sort((x, y) => seedOf(x) - seedOf(y));
      return { board, a, b, seedA: seedOf(a), seedB: seedOf(b), games: tieGames, outcome: resolveTie(a, b, tieGames) };
    });
    return { round, label: stageLabel(ties.length), ties };
  });
}

export function platformUsername(user: Pick<PublicUser, 'chesscom_username' | 'lichess_username'>, platform: TournamentRow['platform']) {
  return platform === 'chesscom' ? user.chesscom_username : user.lichess_username;
}

// ---------- Rondes ----------

function buildPairings(tournament: TournamentRow, roundNo: number): Pairing[] {
  const participants = getParticipants(tournament.id);
  const fullSchedule = tournament.playoffs ? usesFullSchedule(participants.length, tournament.rounds) : false;
  if (tournament.format === 'round_robin' || fullSchedule) {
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

type GameToCreate = { board: number; leg: number; white: string; black: string | null };

/** Enregistre les parties d'une ronde (ou des belles ajoutees a la ronde en cours). */
async function insertGames(
  tournament: TournamentRow,
  roundNo: number,
  stage: 'groups' | 'playoffs',
  games: GameToCreate[],
  extra: { phase?: 'groups' | 'playoffs' } = {}
) {
  const db = getDb();
  const insert = db.prepare(
    `insert into matches (id, tournament_id, round_no, board, leg, stage, player1_id, player2_id, status, winner_id, result_source)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const created: { id: string; white: string; black: string }[] = [];
  db.transaction(() => {
    for (const game of games) {
      const id = newId();
      if (game.black === null) {
        insert.run(id, tournament.id, roundNo, game.board, game.leg, stage, game.white, null, 'completed', game.white, 'bye');
      } else {
        insert.run(id, tournament.id, roundNo, game.board, game.leg, stage, game.white, game.black, 'scheduled', null, null);
        created.push({ id, white: game.white, black: game.black });
      }
    }
    db.prepare('update tournaments set current_round = ?, status = ?, phase = coalesce(?, phase) where id = ?').run(
      roundNo,
      'running',
      extra.phase ?? null,
      tournament.id
    );
  })();
  if (tournament.platform === 'lichess') await createLichessGamesFor(tournament, created);
}

/** Aller-retour : chaque appariement donne 2 parties, couleurs inversees. */
function homeAndAway(pairings: Pairing[]): GameToCreate[] {
  return pairings.flatMap((p, index): GameToCreate[] =>
    p.black === null
      ? [{ board: index + 1, leg: 1, white: p.white, black: null }]
      : [
          { board: index + 1, leg: 1, white: p.white, black: p.black },
          { board: index + 1, leg: 2, white: p.black, black: p.white }
        ]
  );
}

async function createRound(tournament: TournamentRow, roundNo: number) {
  const pairings = buildPairings(tournament, roundNo);
  const games = tournament.playoffs
    ? homeAndAway(pairings)
    : pairings.map((p, index) => ({ board: index + 1, leg: 1, white: p.white, black: p.black }));
  await insertGames(tournament, roundNo, 'groups', games);
  notifyRound(
    tournament,
    roundNo,
    pairings.map((p) => ({ player1_id: p.white, player2_id: p.black }))
  );
}

/** Fin de la phase de classement : les meilleurs se qualifient, tableau niveau par niveau (1-2, 3-4…). */
async function startPlayoffs(tournament: TournamentRow, adminId: string) {
  const standings = getStandings(tournament.id);
  const qualified = standings.slice(0, qualifierCount(standings.length)).map((s) => s.player_id);
  const ties = pairNeighbours(qualified);
  const roundNo = tournament.current_round + 1;
  await insertGames(tournament, roundNo, 'playoffs', homeAndAway(ties.map(([a, b]) => ({ white: a, black: b }))), {
    phase: 'playoffs'
  });
  notifyRound(tournament, roundNo, ties.map(([a, b]) => ({ player1_id: a, player2_id: b })), { stage: stageLabel(ties.length) });
  logAdminAction(adminId, 'start_playoffs', tournament.id, { qualified });
  return { playoffs: true as const, round: roundNo, stage: stageLabel(ties.length) };
}

async function advancePlayoffs(tournament: TournamentRow, adminId: string) {
  const bracket = getPlayoffBracket(tournament.id);
  const current = bracket.find((r) => r.round === tournament.current_round);
  if (!current) throw new HttpError(400, 'Tour de playoffs introuvable.');

  // Egalite apres l'aller-retour : on ajoute une belle (les blancs au moins bien classe).
  const deciders = current.ties.filter((t) => t.outcome.state === 'needs_decider');
  if (deciders.length) {
    await insertGames(
      tournament,
      current.round,
      'playoffs',
      deciders.map((t) => ({ board: t.board, leg: 3, white: t.b, black: t.a }))
    );
    notifyRound(tournament, current.round, deciders.map((t) => ({ player1_id: t.b, player2_id: t.a })), {
      stage: `${current.label} (belle)`,
      single: true
    });
    logAdminAction(adminId, 'playoff_deciders', tournament.id, { round: current.round, count: deciders.length });
    return { deciders: deciders.length };
  }

  const winners = current.ties.map((t) => (t.outcome.state === 'decided' ? t.outcome.winner : null));
  if (winners.some((w) => !w)) throw new HttpError(400, 'Toutes les confrontations ne sont pas terminées.');

  if (winners.length === 1) {
    getDb().prepare("update tournaments set status = 'finished' where id = ?").run(tournament.id);
    logAdminAction(adminId, 'finish_tournament', tournament.id, { champion: winners[0] });
    notifyFinished(tournament, finalRanking(tournament.id));
    return { finished: true as const, champion: winners[0] };
  }

  const seeds = seedRanks(tournament.id);
  const ties = pairNeighbours(winners as string[]).map(([x, y]) =>
    (seeds.get(x) ?? 99) <= (seeds.get(y) ?? 99) ? ([x, y] as const) : ([y, x] as const)
  );
  const roundNo = tournament.current_round + 1;
  await insertGames(tournament, roundNo, 'playoffs', homeAndAway(ties.map(([a, b]) => ({ white: a, black: b }))));
  notifyRound(tournament, roundNo, ties.map(([a, b]) => ({ player1_id: a, player2_id: b })), { stage: stageLabel(ties.length) });
  logAdminAction(adminId, 'next_playoff_round', tournament.id, { round: roundNo });
  return { finished: false as const, round: roundNo, stage: stageLabel(ties.length) };
}

/**
 * Classement final : en playoffs, le champion puis le finaliste, puis les eliminés par tour
 * (les plus loin d'abord), puis les non-qualifies ; a chaque niveau, l'ordre de la phase de classement.
 */
export function finalRanking(tournamentId: string) {
  const standings = getStandings(tournamentId);
  const bracket = getPlayoffBracket(tournamentId);
  if (!bracket.length) return standings;
  const reached = new Map<string, number>();
  bracket.forEach((round, depth) => {
    for (const tie of round.ties) {
      reached.set(tie.a, depth + 1);
      reached.set(tie.b, depth + 1);
      if (tie.outcome.state === 'decided' && depth === bracket.length - 1 && round.ties.length === 1) {
        reached.set(tie.outcome.winner, depth + 2); // champion
      }
    }
  });
  return [...standings].sort((x, y) => (reached.get(y.player_id) ?? 0) - (reached.get(x.player_id) ?? 0));
}

const ELIMINATED_AT: Record<string, string> = {
  Finale: 'Finaliste',
  'Demi-finales': 'Demi-finale',
  'Quarts de finale': 'Quart de finale'
};

/**
 * Classement d'un tournoi pour la page Classement : ordre final (playoffs compris) et, en mode
 * playoffs, le parcours de chacun (Champion, Finaliste, Demi-finale, Quart de finale, En lice, Non qualifié).
 */
export function tournamentRanking(tournamentId: string) {
  const ranking = finalRanking(tournamentId);
  const bracket = getPlayoffBracket(tournamentId);
  const path = new Map<string, string>();
  for (const round of bracket) {
    for (const tie of round.ties) {
      for (const player of [tie.a, tie.b]) {
        if (tie.outcome.state !== 'decided') path.set(player, 'En lice');
        else if (tie.outcome.winner === player) path.set(player, round.ties.length === 1 ? 'Champion' : 'En lice');
        else path.set(player, ELIMINATED_AT[round.label] ?? round.label);
      }
    }
  }
  return ranking.map((row) => ({ ...row, path: bracket.length ? path.get(row.player_id) ?? 'Non qualifié' : null }));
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

  if (tournament.playoffs) {
    // meme nombre de parties pour tous (voir groupRoundCount)
    tournament.rounds = groupRoundCount(participants.length, tournament.rounds);
    getDb().prepare('update tournaments set rounds = ? where id = ?').run(tournament.rounds, tournamentId);
  } else if (tournament.format === 'round_robin') {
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

  if (tournament.playoffs) {
    if (tournament.phase === 'playoffs') return advancePlayoffs(tournament, adminId);
    if (tournament.current_round >= tournament.rounds) return startPlayoffs(tournament, adminId);
  }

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
  // aller, retour et belle opposent les memes joueurs : une partie chess.com ne compte qu'une fois
  const used = new Set(
    (
      db
        .prepare(
          `select external_game_id from matches where tournament_id = ? and id != ? and external_game_id is not null
           and ((player1_id = ? and player2_id = ?) or (player1_id = ? and player2_id = ?))`
        )
        .all(match.tournament_id, match.id, match.player1_id, match.player2_id, match.player2_id, match.player1_id) as {
        external_game_id: string;
      }[]
    ).map((r) => r.external_game_id)
  );
  const outcome =
    tournament.platform === 'lichess'
      ? await findLichessResult({ gameId: match.external_game_id, player1: u1, player2: u2, sinceMs })
      : await findChesscomResult({ player1: u1, player2: u2, sinceMs, excludeIds: used });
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
       where t.status = 'running' and m.status = 'scheduled' and m.player2_id is not null
       order by m.round_no, m.board, m.leg`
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
