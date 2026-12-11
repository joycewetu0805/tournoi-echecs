import { NextResponse } from 'next/server';
import { z } from 'zod';
import { HttpError, requireAdmin } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { getDb, logAdminAction } from '@/lib/db';
import { advanceTournament, requireTournament, startTournament, syncMatch, getMatches } from '@/lib/tournament';

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({ action: z.enum(['start', 'next', 'sync']) });

export const POST = handle(async (request: Request, { params }: Ctx) => {
  const admin = await requireAdmin();
  const { id } = await params;
  const { action } = schema.parse(await readJson(request));

  if (action === 'start') {
    await startTournament(id, admin.id);
    return NextResponse.json({ ok: true });
  }
  if (action === 'next') {
    return NextResponse.json({ ok: true, ...(await advanceTournament(id, admin.id)) });
  }
  requireTournament(id);
  let updated = 0;
  for (const match of getMatches(id).filter((m) => m.status === 'scheduled')) {
    if ((await syncMatch(match.id).catch(() => ({ updated: false }))).updated) updated += 1;
  }
  return NextResponse.json({ ok: true, updated });
});

export const DELETE = handle(async (_request: Request, { params }: Ctx) => {
  const admin = await requireAdmin();
  const tournament = requireTournament((await params).id);
  if (tournament.status === 'running') throw new HttpError(400, 'Termine le tournoi avant de le supprimer.');
  const db = getDb();
  db.transaction(() => {
    db.prepare('update elo_history set match_id = null where tournament_id = ?').run(tournament.id);
    db.prepare('delete from tournaments where id = ?').run(tournament.id);
  })();
  logAdminAction(admin.id, 'delete_tournament', tournament.id, { name: tournament.name });
  return NextResponse.json({ ok: true });
});
