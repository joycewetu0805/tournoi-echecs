import { NextResponse } from 'next/server';
import { HttpError, requireUser } from '@/lib/auth';
import { handle, rateLimit } from '@/lib/api';
import { getDb, type MatchRow } from '@/lib/db';
import { syncMatch } from '@/lib/tournament';

type Ctx = { params: Promise<{ id: string }> };

/** Un joueur demande la verification de son resultat sur chess.com / Lichess. */
export const POST = handle(async (_request: Request, { params }: Ctx) => {
  const user = await requireUser();
  await rateLimit('match-sync', 6, 60);
  const { id } = await params;
  const match = getDb().prepare('select * from matches where id = ?').get(id) as MatchRow | undefined;
  if (!match) throw new HttpError(404, 'Match introuvable.');
  if (user.role !== 'admin' && ![match.player1_id, match.player2_id].includes(user.id)) {
    throw new HttpError(403, 'Ce match ne te concerne pas.');
  }
  const { updated } = await syncMatch(id);
  return NextResponse.json({ ok: true, updated });
});
