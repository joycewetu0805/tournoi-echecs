// Liaison avec chess.com et Lichess.
//  - chess.com : API publique en lecture seule (verification du pseudo, recuperation des parties).
//    Elle ne permet PAS de creer une partie : les joueurs se defient eux-memes sur chess.com.
//  - Lichess : API ouverte. On cree un "defi ouvert" reserve aux deux joueurs,
//    puis on lit le resultat de la partie automatiquement.

export type Platform = 'chesscom' | 'lichess';

export type GameOutcome = {
  /** pseudo du gagnant (en minuscules), null si nulle */
  winner: string | null;
  url: string;
  externalId: string;
};

const USER_AGENT = 'tournoi-echecs/1.0 (self-hosted friends tournament)';
const TIMEOUT_MS = 10_000;

async function fetchJson(url: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store'
  });
  return response;
}

export function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

export const USERNAME_PATTERN = /^[A-Za-z0-9_-]{2,30}$/;

/** Verifie que le pseudo existe sur la plateforme. Renvoie le pseudo avec sa casse officielle. */
export async function verifyUsername(platform: Platform, username: string): Promise<string | null> {
  if (!USERNAME_PATTERN.test(username)) return null;
  if (platform === 'chesscom') {
    const res = await fetchJson(`https://api.chess.com/pub/player/${encodeURIComponent(normalizeUsername(username))}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`chess.com indisponible (${res.status})`);
    const data = (await res.json()) as { url?: string; username?: string };
    // l'URL du profil contient la casse officielle
    return data.url?.split('/').pop() ?? data.username ?? username;
  }
  const res = await fetchJson(`https://lichess.org/api/user/${encodeURIComponent(username)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Lichess indisponible (${res.status})`);
  const data = (await res.json()) as { username?: string; disabled?: boolean; closed?: boolean };
  if (data.disabled || data.closed) return null;
  return data.username ?? username;
}

export type ChesscomRatings = { rapid: number | null; blitz: number | null; bullet: number | null };

type ChesscomStats = Record<string, { last?: { rating?: number } } | undefined>;

/** Extrait l'Elo actuel rapide / blitz / bullet de la reponse /pub/player/{u}/stats. */
export function parseChesscomStats(stats: ChesscomStats): ChesscomRatings {
  const rating = (key: string) => {
    const value = stats[key]?.last?.rating;
    return typeof value === 'number' ? value : null;
  };
  return { rapid: rating('chess_rapid'), blitz: rating('chess_blitz'), bullet: rating('chess_bullet') };
}

/** Elo chess.com du joueur (null si chess.com ne répond pas). */
export async function fetchChesscomRatings(username: string): Promise<ChesscomRatings | null> {
  const res = await fetchJson(`https://api.chess.com/pub/player/${encodeURIComponent(normalizeUsername(username))}/stats`);
  if (!res.ok) return null;
  return parseChesscomStats((await res.json()) as ChesscomStats);
}

/** Categorie chess.com d'une cadence (temps estime = base + 40 x increment). */
export function timeControlCategory(timeControl: string): 'bullet' | 'blitz' | 'rapid' {
  const { limitSeconds, incrementSeconds } = parseTimeControl(timeControl);
  const estimated = limitSeconds + 40 * incrementSeconds;
  if (estimated < 180) return 'bullet';
  if (estimated < 600) return 'blitz';
  return 'rapid';
}

export function parseTimeControl(timeControl: string) {
  const match = /^(\d{1,3})\+(\d{1,2})$/.exec(timeControl.trim());
  if (!match) return { limitSeconds: 600, incrementSeconds: 5 };
  return { limitSeconds: Number(match[1]) * 60, incrementSeconds: Number(match[2]) };
}

/** Lien pour lancer la partie depuis la page du tournoi. */
export function challengeLink(platform: Platform, opponentUsername: string) {
  if (platform === 'chesscom') return `https://www.chess.com/member/${encodeURIComponent(opponentUsername)}`;
  return `https://lichess.org/?user=${encodeURIComponent(opponentUsername)}#friend`;
}

export function profileLink(platform: Platform, username: string) {
  if (platform === 'chesscom') return `https://www.chess.com/member/${encodeURIComponent(username)}`;
  return `https://lichess.org/@/${encodeURIComponent(username)}`;
}

/**
 * Lichess : cree un defi ouvert que seuls ces deux joueurs peuvent rejoindre.
 * Fonctionne sans compte ; LICHESS_TOKEN (optionnel) augmente les limites de l'API.
 */
export async function createLichessGame(params: {
  white: string;
  black: string;
  timeControl: string;
  name: string;
}): Promise<{ id: string; url: string } | null> {
  const { limitSeconds, incrementSeconds } = parseTimeControl(params.timeControl);
  const body = new URLSearchParams({
    'clock.limit': String(limitSeconds),
    'clock.increment': String(incrementSeconds),
    rated: 'false',
    variant: 'standard',
    users: `${params.white},${params.black}`,
    name: params.name.slice(0, 30)
  });
  const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
  if (process.env.LICHESS_TOKEN) headers.Authorization = `Bearer ${process.env.LICHESS_TOKEN}`;

  const res = await fetchJson('https://lichess.org/api/challenge/open', { method: 'POST', body, headers });
  if (!res.ok) {
    console.warn('Lichess: creation de partie impossible', res.status, await res.text().catch(() => ''));
    return null;
  }
  const data = (await res.json()) as { id?: string; url?: string; challenge?: { id: string; url: string } };
  const id = data.id ?? data.challenge?.id;
  const url = data.url ?? data.challenge?.url;
  return id && url ? { id, url } : null;
}

// ---------- Lecture des resultats ----------

type LichessGame = {
  id: string;
  status: string;
  winner?: 'white' | 'black';
  createdAt?: number;
  players: {
    white: { user?: { id: string; name: string } };
    black: { user?: { id: string; name: string } };
  };
};

const LICHESS_UNFINISHED = new Set(['created', 'started']);
const LICHESS_VOID = new Set(['aborted', 'noStart']);

/** Interprete une partie Lichess ; null si elle n'est pas terminee ou ne concerne pas ces joueurs. */
export function lichessOutcome(game: LichessGame, a: string, b: string): GameOutcome | null {
  if (LICHESS_UNFINISHED.has(game.status) || LICHESS_VOID.has(game.status)) return null;
  const white = game.players.white.user?.id?.toLowerCase();
  const black = game.players.black.user?.id?.toLowerCase();
  const pair = new Set([normalizeUsername(a), normalizeUsername(b)]);
  if (!white || !black || !pair.has(white) || !pair.has(black) || white === black) return null;
  const winner = game.winner === 'white' ? white : game.winner === 'black' ? black : null;
  return { winner, url: `https://lichess.org/${game.id}`, externalId: game.id };
}

export async function findLichessResult(params: {
  gameId: string | null;
  player1: string;
  player2: string;
  sinceMs: number;
}): Promise<GameOutcome | null> {
  if (params.gameId) {
    const res = await fetchJson(`https://lichess.org/game/export/${encodeURIComponent(params.gameId)}`);
    if (res.ok) {
      const outcome = lichessOutcome((await res.json()) as LichessGame, params.player1, params.player2);
      if (outcome) return outcome;
    }
  }
  // Repli : partie jouee directement entre eux sur Lichess
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(params.player1)}?vs=${encodeURIComponent(
    params.player2
  )}&since=${params.sinceMs}&max=10&moves=false`;
  const res = await fetchJson(url, { headers: { Accept: 'application/x-ndjson' } });
  if (!res.ok) return null;
  const games = (await res.text())
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as LichessGame)
    .sort((x, y) => (x.createdAt ?? 0) - (y.createdAt ?? 0));
  for (const game of games) {
    const outcome = lichessOutcome(game, params.player1, params.player2);
    if (outcome) return outcome;
  }
  return null;
}

type ChessComGame = {
  url: string;
  end_time: number;
  rules: string;
  white: { username: string; result: string };
  black: { username: string; result: string };
};

/** Interprete une partie chess.com archivee (donc terminee). */
export function chesscomOutcome(game: ChessComGame, a: string, b: string, sinceMs: number): GameOutcome | null {
  if (game.rules !== 'chess' || game.end_time * 1000 < sinceMs) return null;
  const white = normalizeUsername(game.white.username);
  const black = normalizeUsername(game.black.username);
  const pair = new Set([normalizeUsername(a), normalizeUsername(b)]);
  if (!pair.has(white) || !pair.has(black) || white === black) return null;
  const winner = game.white.result === 'win' ? white : game.black.result === 'win' ? black : null;
  return { winner, url: game.url, externalId: game.url.split('/').pop() ?? game.url };
}

function monthsBetween(sinceMs: number, until = new Date()) {
  const months: { year: number; month: string }[] = [];
  const cursor = new Date(Date.UTC(new Date(sinceMs).getUTCFullYear(), new Date(sinceMs).getUTCMonth(), 1));
  while (cursor <= until) {
    months.push({ year: cursor.getUTCFullYear(), month: String(cursor.getUTCMonth() + 1).padStart(2, '0') });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

export async function findChesscomResult(params: {
  player1: string;
  player2: string;
  sinceMs: number;
  /** parties deja attribuees a un autre match (aller / retour / belle) */
  excludeIds?: Set<string>;
}): Promise<GameOutcome | null> {
  const user = encodeURIComponent(normalizeUsername(params.player1));
  for (const { year, month } of monthsBetween(params.sinceMs)) {
    const res = await fetchJson(`https://api.chess.com/pub/player/${user}/games/${year}/${month}`);
    if (!res.ok) continue;
    const data = (await res.json()) as { games?: ChessComGame[] };
    const games = [...(data.games ?? [])].sort((x, y) => x.end_time - y.end_time);
    for (const game of games) {
      const outcome = chesscomOutcome(game, params.player1, params.player2, params.sinceMs);
      if (outcome && !params.excludeIds?.has(outcome.externalId)) return outcome;
    }
  }
  return null;
}
