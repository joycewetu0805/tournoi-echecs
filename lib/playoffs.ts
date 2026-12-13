// Phase finale (playoffs) : fonctions pures, sans base de donnees, testees dans tests/playoffs.test.ts.
//
// Deroulement d'un tournoi « suisse aller-retour + playoffs » :
//  1. Phase de classement : chaque ronde, chaque joueur affronte un adversaire en aller-retour (2 parties,
//     couleurs inversees). Bareme 3/1/0. Tout le monde joue le meme nombre de parties.
//  2. Les mieux classes (8, 4 ou 2 selon le nombre d'inscrits) se qualifient pour les playoffs.
//  3. Tableau « niveau par niveau » : 1er-2e, 3e-4e, 5e-6e, 7e-8e (jamais un fort contre un faible).
//     Chaque confrontation se joue en aller-retour ; en cas d'egalite, une belle (3e partie) ;
//     si la belle est nulle, le mieux classe de la phase de classement passe.

import { roundRobinRoundCount } from './pairing.ts';

/** Nombre de qualifies pour les playoffs : quarts (8), demies (4) ou finale directe (2). */
export function qualifierCount(playerCount: number) {
  if (playerCount >= 8) return 8;
  if (playerCount >= 4) return 4;
  return Math.min(2, playerCount);
}

/**
 * Nombre de rondes de la phase de classement.
 * - Nombre impair d'inscrits : il y a forcement un exempt a chaque ronde ; pour que tout le monde
 *   joue le meme nombre de parties, chacun doit etre exempt une seule fois : tout le monde se
 *   rencontre (n rondes, chacun a 1 ronde de repos).
 * - Nombre pair : le nombre demande, au plus n - 1 (sinon il y aurait des revanches).
 */
export function groupRoundCount(playerCount: number, requested: number) {
  if (playerCount < 2) return 0;
  if (playerCount % 2 === 1) return roundRobinRoundCount(playerCount);
  return Math.max(1, Math.min(requested, playerCount - 1));
}

/** Toutes les rencontres possibles sont jouees : on utilise le calendrier fixe (sans blocage possible). */
export function usesFullSchedule(playerCount: number, groupRounds: number) {
  return groupRounds >= roundRobinRoundCount(playerCount);
}

/** Confrontations d'un tour : voisins dans l'ordre donne (1-2, 3-4…). */
export function pairNeighbours<T>(ordered: T[]): [T, T][] {
  const ties: [T, T][] = [];
  for (let i = 0; i + 1 < ordered.length; i += 2) ties.push([ordered[i], ordered[i + 1]]);
  return ties;
}

export function stageLabel(tieCount: number) {
  if (tieCount === 1) return 'Finale';
  if (tieCount === 2) return 'Demi-finales';
  if (tieCount === 4) return 'Quarts de finale';
  return `Tour à ${tieCount * 2}`;
}

export function legLabel(leg: number) {
  return leg === 1 ? 'Aller' : leg === 2 ? 'Retour' : 'Belle';
}

export type TieGame = {
  leg: number;
  status: 'scheduled' | 'completed' | 'draw' | 'forfeit';
  winner_id: string | null;
};

export type TieOutcome =
  | { state: 'pending' }
  | { state: 'needs_decider'; scoreA: number; scoreB: number }
  | { state: 'decided'; winner: string; scoreA: number; scoreB: number; byDecider: boolean; bySeed: boolean };

/**
 * Resultat d'une confrontation entre `a` (mieux classe) et `b`.
 * Score : 1 par victoire, ½ par nulle, sur l'aller et le retour. Egalite -> belle.
 * Belle nulle -> `a` (le mieux classe) passe.
 */
export function resolveTie(a: string, b: string, games: TieGame[]): TieOutcome {
  const main = games.filter((g) => g.leg <= 2);
  const decider = games.find((g) => g.leg === 3);
  if (main.some((g) => g.status === 'scheduled')) return { state: 'pending' };

  const score = (list: TieGame[], player: string) =>
    list.reduce((sum, g) => {
      const draw = g.status === 'draw' || (g.status === 'completed' && !g.winner_id);
      return sum + (draw ? 0.5 : g.winner_id === player ? 1 : 0);
    }, 0);
  const scoreA = score(main, a);
  const scoreB = score(main, b);
  if (scoreA !== scoreB) return { state: 'decided', winner: scoreA > scoreB ? a : b, scoreA, scoreB, byDecider: false, bySeed: false };

  if (!decider) return { state: 'needs_decider', scoreA, scoreB };
  if (decider.status === 'scheduled') return { state: 'pending' };
  const draw = decider.status === 'draw' || (decider.status === 'completed' && !decider.winner_id);
  if (draw) return { state: 'decided', winner: a, scoreA: scoreA + 0.5, scoreB: scoreB + 0.5, byDecider: true, bySeed: true };
  const winner = decider.winner_id === b ? b : a;
  return {
    state: 'decided',
    winner,
    scoreA: scoreA + (winner === a ? 1 : 0),
    scoreB: scoreB + (winner === b ? 1 : 0),
    byDecider: true,
    bySeed: false
  };
}
