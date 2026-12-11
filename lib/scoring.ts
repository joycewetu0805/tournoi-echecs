// Barème « championnat » (comme en football) : victoire 3, nulle 1, défaite 0.
export const WIN_POINTS = 3;
export const DRAW_POINTS = 1;
export const LOSS_POINTS = 0;

export function pointsFor(wins: number, draws: number) {
  return wins * WIN_POINTS + draws * DRAW_POINTS;
}
