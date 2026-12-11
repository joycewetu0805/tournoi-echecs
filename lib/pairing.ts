// Appariements : systeme suisse et toutes-rondes (round robin).
// Fonctions pures, sans acces a la base, testees dans tests/.

export type Pairing = { white: string; black: string | null };

export type SwissEntrant = {
  id: string;
  points: number;
  elo: number;
  opponents: string[];
  hadBye: boolean;
};

/**
 * Ronde suisse : on trie par points puis ELO, on donne le bye (si nombre impair)
 * au joueur le moins bien classe qui ne l'a pas encore eu, puis on apparie
 * par backtracking en evitant les revanches. Si c'est impossible, on autorise
 * les revanches plutot que de bloquer le tournoi.
 */
export function swissPairings(entrants: SwissEntrant[]): Pairing[] {
  const sorted = [...entrants].sort((a, b) => b.points - a.points || b.elo - a.elo || a.id.localeCompare(b.id));
  let pool = sorted;
  let bye: string | null = null;

  if (pool.length % 2 === 1) {
    const candidate = [...pool].reverse().find((entrant) => !entrant.hadBye) ?? pool[pool.length - 1];
    bye = candidate.id;
    pool = pool.filter((entrant) => entrant.id !== candidate.id);
  }

  const pairs = pairWithoutRematch(pool, true) ?? pairWithoutRematch(pool, false) ?? [];
  const result: Pairing[] = pairs.map(([a, b]) => ({ white: a.id, black: b.id }));
  if (bye) result.push({ white: bye, black: null });
  return result;
}

function pairWithoutRematch(pool: SwissEntrant[], forbidRematch: boolean): [SwissEntrant, SwissEntrant][] | null {
  if (pool.length === 0) return [];
  const [first, ...rest] = pool;
  for (let i = 0; i < rest.length; i += 1) {
    const opponent = rest[i];
    if (forbidRematch && first.opponents.includes(opponent.id)) continue;
    const remaining = [...rest.slice(0, i), ...rest.slice(i + 1)];
    const tail = pairWithoutRematch(remaining, forbidRematch);
    if (tail) return [[first, opponent], ...tail];
  }
  return null;
}

/** Nombre de rondes d'un toutes-rondes pour n joueurs. */
export function roundRobinRoundCount(playerCount: number) {
  return playerCount % 2 === 0 ? playerCount - 1 : playerCount;
}

/**
 * Methode du cercle (Berger) : appariements de la ronde `round` (1-indexee)
 * pour la liste ordonnee de joueurs. Les couleurs alternent d'une ronde a l'autre.
 */
export function roundRobinPairings(playerIds: string[], round: number): Pairing[] {
  const players: (string | null)[] = [...playerIds];
  if (players.length % 2 === 1) players.push(null);
  const n = players.length;
  const fixed = players[0];
  let rotating = players.slice(1);
  const shift = (round - 1) % (n - 1);
  rotating = [...rotating.slice(rotating.length - shift), ...rotating.slice(0, rotating.length - shift)];
  const lineup = [fixed, ...rotating];

  const pairings: Pairing[] = [];
  for (let i = 0; i < n / 2; i += 1) {
    let a = lineup[i];
    let b = lineup[n - 1 - i];
    if (i === 0 && round % 2 === 0) [a, b] = [b, a];
    if (a === null && b === null) continue;
    if (a === null) pairings.push({ white: b as string, black: null });
    else if (b === null) pairings.push({ white: a, black: null });
    else pairings.push({ white: a, black: b });
  }
  // les byes en dernier
  return pairings.sort((x, y) => Number(x.black === null) - Number(y.black === null));
}

/** Nombre de journees d'un championnat (legs = 1 aller simple, 2 aller-retour). */
export function leagueRoundCount(playerCount: number, legs: number) {
  return roundRobinRoundCount(playerCount) * Math.max(1, legs);
}

/**
 * Journee `round` d'un championnat : la phase aller suit la methode du cercle,
 * la phase retour rejoue les memes affiches dans le meme ordre, couleurs inversees.
 */
export function leaguePairings(playerIds: string[], round: number): Pairing[] {
  const cycle = roundRobinRoundCount(playerIds.length);
  const leg = Math.floor((round - 1) / cycle);
  const pairings = roundRobinPairings(playerIds, ((round - 1) % cycle) + 1);
  if (leg % 2 === 0) return pairings;
  return pairings.map((p) => (p.black === null ? p : { white: p.black, black: p.white }));
}
