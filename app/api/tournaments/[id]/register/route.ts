import { NextResponse } from 'next/server';
import { HttpError, requireUser } from '@/lib/auth';
import { handle, rateLimit } from '@/lib/api';
import { getDb } from '@/lib/db';
import { platformUsername, requireTournament } from '@/lib/tournament';

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (_request: Request, { params }: Ctx) => {
  const user = await requireUser();
  await rateLimit('register', 20, 60);
  const tournament = requireTournament((await params).id);
  if (tournament.status !== 'registration') throw new HttpError(400, 'Les inscriptions sont fermées.');
  if (!platformUsername(user, tournament.platform)) {
    const label = tournament.platform === 'chesscom' ? 'chess.com' : 'Lichess';
    throw new HttpError(400, `Ajoute d'abord ton pseudo ${label} dans ton profil.`);
  }
  getDb().prepare('insert or ignore into registrations (tournament_id, user_id) values (?, ?)').run(tournament.id, user.id);
  return NextResponse.json({ ok: true });
});

export const DELETE = handle(async (_request: Request, { params }: Ctx) => {
  const user = await requireUser();
  const tournament = requireTournament((await params).id);
  if (tournament.status !== 'registration') throw new HttpError(400, 'Le tournoi a déjà commencé.');
  getDb().prepare('delete from registrations where tournament_id = ? and user_id = ?').run(tournament.id, user.id);
  return NextResponse.json({ ok: true });
});
